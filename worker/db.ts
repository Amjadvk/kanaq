import type { Account, Category, Settings, Transaction } from "../shared/types";

export type Env = { DB: D1Database; ASSETS: Fetcher };

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

/* ---------------------------------------------------------------- settings */

export async function getSettingsMap(db: D1Database): Promise<Record<string, string>> {
  // The stored shortcut file is large; it is read only by the route that serves it.
  const { results } = await db.prepare("SELECT key, value FROM settings WHERE key != 'shortcut_file'").all<{ key: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}

export function publicSettings(map: Record<string, string>): Settings {
  return {
    periodType: map.period_type === "week" ? "week" : "month",
    cycleStartDay: Number(map.cycle_start_day ?? 1) || 1,
    weekStart: map.week_start === "0" ? 0 : 1,
    tzOffsetMin: Number(map.tz_offset_min ?? 330),
    theme: (["light", "dark", "system"].includes(map.theme) ? map.theme : "system") as Settings["theme"],
    monthlyBudget: map.monthly_budget ? Number(map.monthly_budget) : null,
  };
}

export async function setSettings(db: D1Database, entries: Record<string, string | null>) {
  const stmts = Object.entries(entries).map(([k, v]) =>
    v === null
      ? db.prepare("DELETE FROM settings WHERE key = ?").bind(k)
      : db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, v),
  );
  if (stmts.length) await db.batch(stmts);
}

/* ---------------------------------------------------------------- rows */

export interface TxRow {
  id: string;
  account_id: string | null;
  direction: "debit" | "credit";
  kind: Transaction["kind"];
  amount: number;
  occurred_at: string;
  merchant: string | null;
  merchant_key: string | null;
  counterparty: string | null;
  category_id: string | null;
  channel: string | null;
  reference: string | null;
  balance_after: number | null;
  available_limit: number | null;
  note: string | null;
  source: Transaction["source"];
  sms_id: string | null;
  needs_review: number;
  excluded: number;
  transfer_group: string | null;
  created_at: string;
}

export function txFromRow(r: TxRow): Transaction {
  return {
    id: r.id,
    accountId: r.account_id,
    direction: r.direction,
    kind: r.kind,
    amount: r.amount,
    occurredAt: r.occurred_at,
    merchant: r.merchant,
    merchantKey: r.merchant_key,
    counterparty: r.counterparty,
    categoryId: r.category_id,
    channel: r.channel,
    reference: r.reference,
    balanceAfter: r.balance_after,
    availableLimit: r.available_limit,
    note: r.note,
    source: r.source,
    smsId: r.sms_id,
    needsReview: !!r.needs_review,
    excluded: !!r.excluded,
    transferGroup: r.transfer_group,
    createdAt: r.created_at,
  };
}

interface AccountRow {
  id: string;
  kind: Account["kind"];
  institution: string;
  last4: string | null;
  aliases: string;
  name: string;
  ink: string;
  credit_limit: number | null;
  anchor_amount: number | null;
  anchor_at: string | null;
  archived: number;
  created_at: string;
}

export async function listCategories(db: D1Database): Promise<Category[]> {
  const { results } = await db
    .prepare("SELECT id, name, kind, ink, sort, budget FROM categories WHERE archived = 0 ORDER BY sort, name")
    .all<Category>();
  return results;
}

export async function listAccountRows(db: D1Database): Promise<AccountRow[]> {
  const { results } = await db.prepare("SELECT * FROM accounts ORDER BY archived, kind, created_at").all<AccountRow>();
  return results;
}

/* ---------------------------------------------------------------- balances */

/**
 * Banks: the newest "Avl Bal" from an SMS or the owner's manual balance, whichever is
 * later, moved forward by every transaction after it.
 * Cards: the newest available limit, moved forward the same way; outstanding comes
 * from the credit limit when the owner has set it.
 */
export async function listAccounts(db: D1Database): Promise<Account[]> {
  const rows = await listAccountRows(db);
  if (!rows.length) return [];

  const snapshots = await db.batch(
    rows.map((a) =>
      db
        .prepare(
          a.kind === "card"
            ? "SELECT occurred_at AS at, available_limit AS value FROM transactions WHERE account_id = ? AND available_limit IS NOT NULL ORDER BY occurred_at DESC, created_at DESC LIMIT 1"
            : "SELECT occurred_at AS at, balance_after AS value FROM transactions WHERE account_id = ? AND balance_after IS NOT NULL ORDER BY occurred_at DESC, created_at DESC LIMIT 1",
        )
        .bind(a.id),
    ),
  );

  const anchors = rows.map((a, i) => {
    const snap = (snapshots[i].results[0] as { at: string; value: number } | undefined) ?? null;
    const manual = a.anchor_at && a.anchor_amount !== null ? { at: a.anchor_at, value: a.anchor_amount } : null;
    if (a.kind === "card") return { snap, manual };
    const pick = snap && (!manual || snap.at >= manual.at) ? { ...snap, source: "sms" as const } : manual ? { ...manual, source: "manual" as const } : null;
    return { pick };
  });

  const deltas = await db.batch(
    rows.flatMap((a, i) => {
      const anc = anchors[i] as { pick?: { at: string } | null; snap?: { at: string } | null; manual?: { at: string } | null };
      const times = a.kind === "card" ? [anc.snap?.at ?? null, anc.manual?.at ?? null] : [anc.pick?.at ?? null, null];
      return times.map((t) =>
        db
          .prepare(
            "SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END), 0) AS delta, MAX(occurred_at) AS last FROM transactions WHERE account_id = ? AND occurred_at > ?",
          )
          .bind(a.id, t ?? "9999"),
      );
    }),
  );

  return rows.map((a, i) => {
    const base = {
      id: a.id,
      kind: a.kind,
      institution: a.institution,
      last4: a.last4,
      aliases: JSON.parse(a.aliases || "[]") as string[],
      name: a.name,
      ink: a.ink,
      creditLimit: a.credit_limit,
      anchorAmount: a.anchor_amount,
      anchorAt: a.anchor_at,
      archived: !!a.archived,
    };
    const d1 = deltas[i * 2].results[0] as { delta: number; last: string | null };
    const d2 = deltas[i * 2 + 1].results[0] as { delta: number; last: string | null };

    if (a.kind === "card") {
      const { snap, manual } = anchors[i] as { snap: { at: string; value: number } | null; manual: { at: string; value: number } | null };
      const available = snap ? snap.value + d1.delta : null;
      let outstanding: number | null = null;
      if (a.credit_limit !== null && available !== null && (!manual || snap!.at >= manual.at)) outstanding = a.credit_limit - available;
      else if (manual) outstanding = manual.value - d2.delta;
      else if (a.credit_limit !== null && available !== null) outstanding = a.credit_limit - available;
      return {
        ...base,
        balance: available,
        outstanding,
        balanceSource: snap ? "sms" : manual ? "manual" : "none",
        balanceAsOf: d1.last ?? snap?.at ?? manual?.at ?? null,
      } satisfies Account;
    }

    const { pick } = anchors[i] as { pick: { at: string; value: number; source: "sms" | "manual" } | null };
    return {
      ...base,
      balance: pick ? pick.value + d1.delta : null,
      outstanding: null,
      balanceSource: pick ? (d1.delta !== 0 ? "computed" : pick.source) : "none",
      balanceAsOf: d1.last ?? pick?.at ?? null,
    } satisfies Account;
  });
}
