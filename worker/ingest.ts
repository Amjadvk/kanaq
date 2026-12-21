import { parseSms, merchantKey, type ParsedSms } from "../shared/parser";
import { guessCategory } from "../shared/categorize";
import { fromLocal, localParts } from "../shared/period";
import type { IngestResult } from "../shared/types";
import { sha256 } from "./auth";
import { newId, nowIso, txFromRow, type TxRow } from "./db";

export const ACCOUNT_INKS = ["blue", "orange", "teal", "saffron", "rose", "leaf", "violet", "red"];

const SHORT_NAMES: Record<string, string> = {
  "Federal Bank": "Federal",
  "Canara Bank": "Canara",
  "HDFC Bank": "HDFC",
  "ICICI Bank": "ICICI",
  "Yes Bank": "Yes Bank",
  "Axis Bank": "Axis",
  "IDFC First Bank": "IDFC First",
};

export function shortInstitution(name: string) {
  return SHORT_NAMES[name] ?? name;
}

interface IngestInput {
  body: string;
  sender?: string;
  receivedAt?: string;
  source: "shortcut" | "paste";
}

const DAY = 86_400_000;

/** Turn the SMS's own date into an instant, falling back to when it arrived. */
function resolveOccurredAt(p: ParsedSms, received: Date, tz: number, source: IngestInput["source"]): string {
  const d = p.date;
  if (!d) return received.toISOString();
  const recv = localParts(received, tz);
  const year = d.y || recv.y;
  const sameDay = year === recv.y && d.m === recv.m && d.d === recv.d;
  let when: Date;
  if (d.hh !== undefined) when = fromLocal(year, d.m, d.d, tz, d.hh, d.mm ?? 0, d.ss ?? 0);
  else if (sameDay) return received.toISOString();
  else when = fromLocal(year, d.m, d.d, tz, 12, 0, 0);
  // A year-less date in the future belongs to last year.
  if (!d.y && when.getTime() > received.getTime() + DAY) when = fromLocal(year - 1, d.m, d.d, tz, d.hh ?? 12, d.mm ?? 0, d.ss ?? 0);
  // Never trust a date in the future; for live captures, distrust anything far from arrival.
  if (when.getTime() > received.getTime() + DAY) return received.toISOString();
  if (source === "shortcut" && Math.abs(when.getTime() - received.getTime()) > 7 * DAY) return received.toISOString();
  return when.toISOString();
}

async function resolveAccount(db: D1Database, p: ParsedSms): Promise<string | null> {
  const institution = p.institution;
  if (!institution) return null;
  const kind = p.accountKind ?? "bank";
  const { results } = await db
    .prepare("SELECT id, kind, last4, aliases FROM accounts WHERE institution = ? AND archived = 0")
    .bind(institution)
    .all<{ id: string; kind: string; last4: string | null; aliases: string }>();

  const matchesDigits = (a: { last4: string | null; aliases: string }, digits: string) =>
    (a.last4 && (a.last4.endsWith(digits) || digits.endsWith(a.last4))) || (JSON.parse(a.aliases || "[]") as string[]).includes(digits);

  if (p.last4) {
    const exact = results.find((a) => matchesDigits(a, p.last4!));
    if (exact) return exact.id;
    // An account first seen in SMS that carried no number learns its number now.
    const unnumbered = results.filter((a) => a.kind === kind && !a.last4);
    if (unnumbered.length === 1) {
      await db.prepare("UPDATE accounts SET last4 = ? WHERE id = ?").bind(p.last4, unnumbered[0].id).run();
      return unnumbered[0].id;
    }
    // A debit card spend belongs to the bank account behind it.
    const sameKind = results.filter((a) => a.kind === kind);
    if (p.cardType === "debit" && sameKind.length === 1) {
      const a = sameKind[0];
      const aliases = JSON.parse(a.aliases || "[]") as string[];
      aliases.push(p.last4);
      await db.prepare("UPDATE accounts SET aliases = ? WHERE id = ?").bind(JSON.stringify(aliases), a.id).run();
      return a.id;
    }
  } else {
    const sameKind = results.filter((a) => a.kind === kind);
    if (sameKind.length === 1) return sameKind[0].id;
    if (sameKind.length > 1) return null; // ambiguous: let the owner choose
  }

  const { results: used } = await db.prepare("SELECT ink FROM accounts").all<{ ink: string }>();
  const usedInks = new Set(used.map((u) => u.ink));
  const ink = ACCOUNT_INKS.find((i) => !usedInks.has(i)) ?? ACCOUNT_INKS[used.length % ACCOUNT_INKS.length];
  const id = newId();
  const name = `${shortInstitution(institution)} ${kind === "card" ? "Card" : "A/c"}`;
  await db
    .prepare("INSERT INTO accounts (id, kind, institution, last4, name, ink, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, kind, institution, p.last4 ?? null, name, ink, nowIso())
    .run();
  return id;
}

/** Link the two halves of money moving between the owner's own accounts. */
async function pairTransfers(db: D1Database, txId: string) {
  const tx = await db.prepare("SELECT t.*, a.kind AS account_kind FROM transactions t LEFT JOIN accounts a ON a.id = t.account_id WHERE t.id = ?").bind(txId).first<TxRow & { account_kind: string | null }>();
  if (!tx || tx.transfer_group || !tx.account_id) return;

  const opposite = tx.direction === "debit" ? "credit" : "debit";
  const isCardBill = tx.category_id === "card-payment";
  const window = isCardBill ? 4 * DAY : 45 * 60_000;
  const t = new Date(tx.occurred_at).getTime();
  const from = new Date(t - window).toISOString();
  const to = new Date(t + window).toISOString();

  const match = await db
    .prepare(
      `SELECT t.id, t.category_id, a.kind AS account_kind FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE t.id != ? AND t.account_id != ? AND t.direction = ? AND t.amount = ? AND t.transfer_group IS NULL
         AND t.occurred_at BETWEEN ? AND ? AND t.source != 'manual'
         ${isCardBill ? "" : "AND t.kind IN ('expense', 'income')"}
       ORDER BY ABS(julianday(t.occurred_at) - julianday(?)) LIMIT 1`,
    )
    .bind(tx.id, tx.account_id, opposite, tx.amount, from, to, tx.occurred_at)
    .first<{ id: string; category_id: string | null; account_kind: string }>();
  if (!match) return;

  const involvesCard = tx.account_kind === "card" || match.account_kind === "card";
  const category = involvesCard ? "card-payment" : "self";
  const group = newId();
  await db
    .prepare("UPDATE transactions SET kind = 'transfer', category_id = ?, transfer_group = ?, updated_at = ? WHERE id IN (?, ?)")
    .bind(category, group, nowIso(), tx.id, match.id)
    .run();
}

export function describe(amount: number, direction: string, merchant: string | null, accountName: string | null): string {
  const rupees = (amount / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const verb = direction === "debit" ? "out" : "in";
  return `₹${rupees} ${verb}${merchant ? ` · ${merchant}` : ""}${accountName ? ` · ${accountName}` : ""}`;
}

export async function ingestSms(db: D1Database, input: IngestInput, tzOffsetMin: number): Promise<IngestResult> {
  const body = input.body.replace(/\s+/g, " ").trim();
  if (!body) return { status: "ignored", message: "Empty message" };

  const parsed = parseSms(body, input.sender);
  if (parsed.class !== "transaction") {
    // OTPs, promotions and reminders are never stored.
    return { status: "ignored", message: parsed.reason ?? "Not a transaction" };
  }

  const hash = await sha256(body.toLowerCase());
  const existing = await db.prepare("SELECT id FROM sms WHERE hash = ?").bind(hash).first();
  if (existing) return { status: "duplicate", message: "Already recorded" };

  const received = input.receivedAt && !Number.isNaN(Date.parse(input.receivedAt)) ? new Date(input.receivedAt) : new Date();
  const smsId = newId();
  const now = nowIso();

  if (!parsed.direction || !parsed.amount) {
    await db
      .prepare("INSERT INTO sms (id, body, sender, received_at, hash, status, reason, source, created_at) VALUES (?, ?, ?, ?, ?, 'review', ?, ?, ?)")
      .bind(smsId, body, input.sender ?? null, received.toISOString(), hash, parsed.issues.join("; ") || "Could not read", input.source, now)
      .run();
    return { status: "review", message: "Saved for review — KanaQ couldn't read it fully", smsId };
  }

  const occurredAt = resolveOccurredAt(parsed, received, tzOffsetMin, input.source);
  const accountId = await resolveAccount(db, parsed);

  if (parsed.reference) {
    const dup = await db
      .prepare("SELECT id FROM transactions WHERE reference = ? AND amount = ? AND direction = ? LIMIT 1")
      .bind(parsed.reference, parsed.amount, parsed.direction)
      .first();
    if (dup) return { status: "duplicate", message: "Same transaction already recorded" };
  } else if (accountId) {
    const t = new Date(occurredAt).getTime();
    const dup = await db
      .prepare("SELECT id FROM transactions WHERE account_id = ? AND amount = ? AND direction = ? AND occurred_at BETWEEN ? AND ? AND source != 'manual' LIMIT 1")
      .bind(accountId, parsed.amount, parsed.direction, new Date(t - 90_000).toISOString(), new Date(t + 90_000).toISOString())
      .first();
    if (dup) return { status: "duplicate", message: "Same transaction already recorded" };
  }

  const key = merchantKey(parsed.merchant, parsed.counterparty) ?? null;
  const rule = key
    ? await db.prepare("SELECT category_id, rename, kind FROM rules WHERE merchant_key = ?").bind(key).first<{ category_id: string | null; rename: string | null; kind: string | null }>()
    : null;
  const guess = guessCategory(parsed, parsed.merchant, body);
  const merchant = rule?.rename ?? parsed.merchant ?? null;
  let kind = guess.kind;
  let categoryId = guess.categoryId;
  // A learned rule only re-files spending; it never turns a credit into a debit.
  if (rule && guess.kind === "expense") {
    if (rule.category_id) categoryId = rule.category_id;
    if (rule.kind && rule.kind !== "income" && rule.kind !== "refund") kind = rule.kind as typeof kind;
  }

  const issues = [...parsed.issues];
  if (!accountId) issues.push("Account not identified");
  const needsReview = issues.length > 0 ? 1 : 0;

  const txId = newId();
  await db.batch([
    db
      .prepare("INSERT INTO sms (id, body, sender, received_at, hash, status, reason, source, created_at) VALUES (?, ?, ?, ?, ?, 'parsed', ?, ?, ?)")
      .bind(smsId, body, input.sender ?? null, received.toISOString(), hash, issues.join("; ") || null, input.source, now),
    db
      .prepare(
        `INSERT INTO transactions (id, account_id, direction, kind, amount, occurred_at, merchant, merchant_key, counterparty, category_id, channel,
          reference, balance_after, available_limit, source, sms_id, needs_review, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        txId,
        accountId,
        parsed.direction,
        kind,
        parsed.amount,
        occurredAt,
        merchant,
        key,
        parsed.counterparty ?? null,
        categoryId,
        parsed.channel ?? null,
        parsed.reference ?? null,
        parsed.balance ?? null,
        parsed.availableLimit ?? null,
        input.source === "paste" ? "paste" : "sms",
        smsId,
        needsReview,
        now,
        now,
      ),
  ]);

  await pairTransfers(db, txId);

  const row = await db.prepare("SELECT * FROM transactions WHERE id = ?").bind(txId).first<TxRow>();
  const account = accountId ? await db.prepare("SELECT name FROM accounts WHERE id = ?").bind(accountId).first<{ name: string }>() : null;
  return {
    status: "saved",
    transaction: txFromRow(row!),
    message: describe(parsed.amount, parsed.direction, merchant, account?.name ?? null),
    needsReview: !!needsReview,
  };
}

/** Split pasted text into individual messages: blank lines, or one message per line when every line looks complete. */
export function splitPasted(text: string): string[] {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length > 1) return blocks;
  const lines = text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const looksLikeOnePerLine = lines.length > 1 && lines.every((l) => /(rs\.?|inr|₹)\s*[\d,]/i.test(l) || /\b(otp|debited|credited|spent)\b/i.test(l));
  return looksLikeOnePerLine ? lines : blocks;
}
