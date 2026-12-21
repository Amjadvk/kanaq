import { Hono, type Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { merchantKey, parseSms } from "../shared/parser";
import { guessCategory } from "../shared/categorize";
import type { Bootstrap, ReviewItem, TransactionDetail } from "../shared/types";
import { hashPasscode, randomToken, safeEqual, sha256, signSession, verifySession, SESSION_COOKIE, SESSION_DAYS } from "./auth";
import { getSettingsMap, listAccounts, listCategories, newId, nowIso, publicSettings, setSettings, txFromRow, type Env, type TxRow } from "./db";
import { ACCOUNT_INKS, ingestSms, splitPasted } from "./ingest";

type AppEnv = { Bindings: Env; Variables: { settings: Record<string, string> } };

const app = new Hono<AppEnv>();

type C = Context<AppEnv>;

const isHttps = (c: C) => new URL(c.req.url).protocol === "https:";

async function issueSession(c: C, map: Record<string, string>) {
  const token = await signSession(map.session_secret, map.session_version ?? "1");
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

async function isAuthed(c: C, map: Record<string, string>) {
  if (!map.session_secret) return false;
  return verifySession(map.session_secret, map.session_version ?? "1", getCookie(c, SESSION_COOKIE));
}

const passcodeOk = (p: unknown): p is string => typeof p === "string" && /^\d{6}$/.test(p);

/* ------------------------------------------------------------- open routes */

app.get("/api/session", async (c) => {
  const map = await getSettingsMap(c.env.DB);
  return c.json({ onboarded: !!map.passcode_hash, authenticated: await isAuthed(c, map) });
});

app.post("/api/setup", async (c) => {
  const map = await getSettingsMap(c.env.DB);
  if (map.passcode_hash) return c.json({ error: "KanaQ is already set up. Sign in with your passcode." }, 409);
  const { passcode } = await c.req.json<{ passcode?: string }>();
  if (!passcodeOk(passcode)) return c.json({ error: "Use six digits." }, 400);
  const { hash, salt } = await hashPasscode(passcode);
  const entries = {
    passcode_hash: hash,
    passcode_salt: salt,
    session_secret: randomToken(32),
    session_version: "1",
    ingest_token: randomToken(24),
  };
  await setSettings(c.env.DB, entries);
  await issueSession(c, entries);
  return c.json({ ok: true });
});

app.post("/api/login", async (c) => {
  const db = c.env.DB;
  const guard = await db.prepare("SELECT failures, locked_until FROM login_guard WHERE id = 1").first<{ failures: number; locked_until: string | null }>();
  if (guard?.locked_until && guard.locked_until > nowIso()) {
    const mins = Math.ceil((Date.parse(guard.locked_until) - Date.now()) / 60_000);
    return c.json({ error: `Too many wrong tries. Try again in ${mins} min.` }, 429);
  }
  const map = await getSettingsMap(db);
  const { passcode } = await c.req.json<{ passcode?: string }>();
  if (!map.passcode_hash || typeof passcode !== "string") return c.json({ error: "Not set up yet." }, 400);
  const { hash } = await hashPasscode(passcode, map.passcode_salt);
  if (!safeEqual(hash, map.passcode_hash)) {
    const failures = (guard?.failures ?? 0) + 1;
    const lock = failures >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null;
    await db.prepare("UPDATE login_guard SET failures = ?, locked_until = ? WHERE id = 1").bind(lock ? 0 : failures, lock).run();
    return c.json({ error: lock ? "Too many wrong tries. Locked for 15 min." : "That passcode isn't right." }, 401);
  }
  await db.prepare("UPDATE login_guard SET failures = 0, locked_until = NULL WHERE id = 1").run();
  await issueSession(c, map);
  return c.json({ ok: true });
});

app.post("/api/logout", (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

/**
 * Called by the iPhone Shortcut. Accepts JSON {text, sender?, receivedAt?} or a plain-text body.
 * Auth: "Authorization: Bearer <token>".
 */
app.post("/api/ingest", async (c) => {
  const map = await getSettingsMap(c.env.DB);
  const auth = c.req.header("authorization") ?? "";
  // Tolerate a key pasted with its own "Bearer " into a shortcut that adds one too.
  const token = auth.replace(/^(?:\s*Bearer\s+)+/i, "").trim();
  if (/^PASTE-YOUR-KANAQ-KEY-HERE$/i.test(token)) return c.json({ status: "error", message: "Paste your KanaQ key into the shortcut's first Text box" }, 401);
  if (!map.ingest_token || !token || !safeEqual(token, map.ingest_token)) return c.json({ status: "error", message: "Invalid token" }, 401);

  let text = "";
  let sender: string | undefined;
  let receivedAt: string | undefined;
  const type = c.req.header("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
    text = String(body.text ?? body.message ?? body.body ?? "");
    sender = body.sender ? String(body.sender) : undefined;
    receivedAt = body.receivedAt ? String(body.receivedAt) : undefined;
  } else if (type.includes("form")) {
    const form = await c.req.parseBody();
    text = String(form.text ?? "");
    sender = form.sender ? String(form.sender) : undefined;
  } else {
    text = await c.req.text();
  }
  if (text.length > 2000) text = text.slice(0, 2000);
  const settings = publicSettings(map);
  const result = await ingestSms(c.env.DB, { body: text, sender, receivedAt, source: "shortcut" }, settings.tzOffsetMin);
  // Remember only the outcome of the last message (never the text of one that was skipped), for the setup page.
  await setSettings(c.env.DB, { last_ping_at: nowIso(), last_ping_result: `${result.status}|${result.message}` });
  return c.json(result);
});

/* ------------------------------------------------------------- session gate */

app.use("/api/*", async (c, next) => {
  const map = await getSettingsMap(c.env.DB);
  if (!(await isAuthed(c, map))) return c.json({ error: "Sign in to continue." }, 401);
  if (c.req.method !== "GET") {
    const origin = c.req.header("origin");
    if (origin && new URL(origin).host !== new URL(c.req.url).host) return c.json({ error: "Cross-site request blocked." }, 403);
  }
  c.set("settings", map);
  await next();
});

const settingsOf = (c: C) => c.get("settings");

app.get("/api/bootstrap", async (c) => {
  const db = c.env.DB;
  const map = settingsOf(c);
  const [accounts, categories, review, first, last] = await Promise.all([
    listAccounts(db),
    listCategories(db),
    db.prepare("SELECT COUNT(*) AS n FROM sms WHERE status = 'review'").first<{ n: number }>(),
    db.prepare("SELECT MIN(occurred_at) AS at FROM transactions").first<{ at: string | null }>(),
    db.prepare("SELECT MAX(created_at) AS at FROM sms WHERE source = 'shortcut'").first<{ at: string | null }>(),
  ]);
  const needsReviewTx = await db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE needs_review = 1").first<{ n: number }>();
  const body: Bootstrap = {
    settings: publicSettings(map),
    accounts,
    categories,
    reviewCount: (review?.n ?? 0) + (needsReviewTx?.n ?? 0),
    firstTransactionAt: first?.at ?? null,
    lastCaptureAt: map.last_ping_at ?? last?.at ?? null,
  };
  return c.json(body);
});

/** True when a ready-to-go shortcut was built for the key that is current right now. */
async function personalShortcutIsCurrent(map: Record<string, string>) {
  return !!map.shortcut_file_key && !!map.ingest_token && map.shortcut_file_key === (await sha256(map.ingest_token));
}

app.get("/api/shortcut", async (c) => {
  const map = settingsOf(c);
  const origin = new URL(c.req.url).origin;
  return c.json({
    endpoint: `${origin}/api/ingest`,
    token: map.ingest_token,
    lastPingAt: map.last_ping_at ?? null,
    lastPingResult: map.last_ping_result ?? null,
    personalFile: await personalShortcutIsCurrent(map),
  });
});

// The shortcut with this owner's key inside: served only to a signed-in session, only while that key is current.
app.get("/api/shortcut/file", async (c) => {
  const map = settingsOf(c);
  if (!(await personalShortcutIsCurrent(map))) return c.json({ error: "No ready-made shortcut for the current key." }, 404);
  const row = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'shortcut_file'").first<{ value: string }>();
  if (!row) return c.json({ error: "No ready-made shortcut for the current key." }, 404);
  const bytes = Uint8Array.from(atob(row.value), (ch) => ch.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": 'attachment; filename="KanaQ.shortcut"',
      "cache-control": "no-store",
    },
  });
});

app.post("/api/shortcut/rotate", async (c) => {
  const token = randomToken(24);
  await setSettings(c.env.DB, { ingest_token: token });
  return c.json({ token });
});

app.patch("/api/settings", async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const entries: Record<string, string | null> = {};
  if (body.periodType === "month" || body.periodType === "week") entries.period_type = body.periodType;
  if (typeof body.cycleStartDay === "number") entries.cycle_start_day = String(Math.min(28, Math.max(1, Math.round(body.cycleStartDay))));
  if (body.weekStart === 0 || body.weekStart === 1) entries.week_start = String(body.weekStart);
  if (body.theme === "light" || body.theme === "dark" || body.theme === "system") entries.theme = body.theme;
  if ("monthlyBudget" in body) entries.monthly_budget = typeof body.monthlyBudget === "number" && body.monthlyBudget > 0 ? String(Math.round(body.monthlyBudget)) : null;
  await setSettings(c.env.DB, entries);
  return c.json({ settings: publicSettings(await getSettingsMap(c.env.DB)) });
});

app.post("/api/passcode", async (c) => {
  const map = settingsOf(c);
  const { current, next } = await c.req.json<{ current?: string; next?: string }>();
  if (typeof current !== "string" || !passcodeOk(next)) return c.json({ error: "Use six digits." }, 400);
  const { hash } = await hashPasscode(current, map.passcode_salt);
  if (!safeEqual(hash, map.passcode_hash)) return c.json({ error: "Current passcode isn't right." }, 401);
  const fresh = await hashPasscode(next);
  const version = String(Number(map.session_version ?? "1") + 1);
  await setSettings(c.env.DB, { passcode_hash: fresh.hash, passcode_salt: fresh.salt, session_version: version });
  await issueSession(c, { ...map, session_version: version });
  return c.json({ ok: true });
});

/* ------------------------------------------------------------- transactions */

app.get("/api/transactions", async (c) => {
  const { from, to, q, account } = c.req.query();
  const db = c.env.DB;
  if (q) {
    const like = `%${q.toLowerCase()}%`;
    const { results } = await db
      .prepare(
        `SELECT * FROM transactions WHERE lower(COALESCE(merchant, '')) LIKE ? OR lower(COALESCE(counterparty, '')) LIKE ? OR lower(COALESCE(note, '')) LIKE ?
           OR CAST(amount / 100 AS TEXT) LIKE ? ORDER BY occurred_at DESC LIMIT 200`,
      )
      .bind(like, like, like, `${q.replace(/[^\d]/g, "") || "~"}%`)
      .all<TxRow>();
    return c.json({ transactions: results.map(txFromRow) });
  }
  if (!from || !to) return c.json({ error: "from and to are required" }, 400);
  const stmt = account
    ? db.prepare("SELECT * FROM transactions WHERE occurred_at >= ? AND occurred_at < ? AND account_id = ? ORDER BY occurred_at DESC").bind(from, to, account)
    : db.prepare("SELECT * FROM transactions WHERE occurred_at >= ? AND occurred_at < ? ORDER BY occurred_at DESC").bind(from, to);
  const { results } = await stmt.all<TxRow>();
  return c.json({ transactions: results.map(txFromRow) });
});

app.get("/api/transactions/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT t.*, s.body AS sms_body, s.sender AS sms_sender FROM transactions t LEFT JOIN sms s ON s.id = t.sms_id WHERE t.id = ?")
    .bind(c.req.param("id"))
    .first<TxRow & { sms_body: string | null; sms_sender: string | null }>();
  if (!row) return c.json({ error: "Not found" }, 404);
  const detail: TransactionDetail = { ...txFromRow(row), smsBody: row.sms_body, smsSender: row.sms_sender };
  return c.json({ transaction: detail });
});

const KINDS = ["expense", "income", "transfer", "refund"];
const TX_COLS =
  "id, account_id, direction, kind, amount, occurred_at, merchant, merchant_key, counterparty, category_id, channel, reference, balance_after, available_limit, note, source, sms_id, needs_review, excluded, transfer_group, created_at, updated_at";

app.post("/api/transactions", async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return c.json({ error: "Enter an amount." }, 400);
  const kind = KINDS.includes(String(b.kind)) ? String(b.kind) : "expense";
  const direction = kind === "expense" ? "debit" : kind === "transfer" ? (b.direction === "credit" ? "credit" : "debit") : "credit";
  const merchant = typeof b.merchant === "string" && b.merchant.trim() ? b.merchant.trim().slice(0, 60) : null;
  const occurredAt = typeof b.occurredAt === "string" && !Number.isNaN(Date.parse(b.occurredAt)) ? new Date(b.occurredAt).toISOString() : nowIso();
  const id = newId();
  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO transactions (id, account_id, direction, kind, amount, occurred_at, merchant, merchant_key, category_id, channel, note, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'other', ?, 'manual', ?, ?)`,
  )
    .bind(id, (b.accountId as string) || null, direction, kind, amount, occurredAt, merchant, merchantKey(merchant ?? undefined) ?? null, (b.categoryId as string) || null, (b.note as string) || null, now, now)
    .run();
  const row = await c.env.DB.prepare("SELECT * FROM transactions WHERE id = ?").bind(id).first<TxRow>();
  return c.json({ transaction: txFromRow(row!) });
});

app.patch("/api/transactions/:id", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const b = await c.req.json<Record<string, unknown>>();
  const current = await db.prepare("SELECT * FROM transactions WHERE id = ?").bind(id).first<TxRow>();
  if (!current) return c.json({ error: "Not found" }, 404);

  const sets: string[] = [];
  const vals: unknown[] = [];
  const put = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if (typeof b.categoryId === "string") put("category_id", b.categoryId);
  if (typeof b.kind === "string" && KINDS.includes(b.kind)) put("kind", b.kind);
  if (typeof b.merchant === "string") {
    const m = b.merchant.trim().slice(0, 60) || null;
    put("merchant", m);
  }
  if (typeof b.note === "string") put("note", b.note.trim().slice(0, 500) || null);
  if (typeof b.amount === "number" && b.amount > 0) put("amount", Math.round(b.amount));
  if (typeof b.occurredAt === "string" && !Number.isNaN(Date.parse(b.occurredAt))) put("occurred_at", new Date(b.occurredAt).toISOString());
  if (typeof b.accountId === "string" || b.accountId === null) put("account_id", b.accountId);
  if (typeof b.excluded === "boolean") put("excluded", b.excluded ? 1 : 0);
  if (b.direction === "debit" || b.direction === "credit") put("direction", b.direction);
  put("needs_review", 0);
  put("updated_at", nowIso());
  vals.push(id);
  await db.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ?`).bind(...vals).run();

  // "Always file <merchant> like this": remember it and re-file past entries from the same merchant.
  let applied = 0;
  if (b.applyToMerchant && current.merchant_key && typeof b.categoryId === "string") {
    const rename = typeof b.merchant === "string" && b.merchant.trim() ? b.merchant.trim() : null;
    const kind = typeof b.kind === "string" ? b.kind : null;
    await db
      .prepare(
        "INSERT INTO rules (id, merchant_key, category_id, rename, kind, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(merchant_key) DO UPDATE SET category_id = excluded.category_id, rename = COALESCE(excluded.rename, rules.rename), kind = excluded.kind",
      )
      .bind(newId(), current.merchant_key, b.categoryId, rename, kind, nowIso())
      .run();
    const res = await db
      .prepare(
        `UPDATE transactions SET category_id = ?, merchant = COALESCE(?, merchant), kind = CASE WHEN kind IN ('expense', 'transfer') AND ? IS NOT NULL THEN ? ELSE kind END, updated_at = ?
         WHERE merchant_key = ? AND id != ? AND direction = ?`,
      )
      .bind(b.categoryId, rename, kind, kind, nowIso(), current.merchant_key, id, current.direction)
      .run();
    applied = res.meta.changes ?? 0;
  }
  const row = await db.prepare("SELECT * FROM transactions WHERE id = ?").bind(id).first<TxRow>();
  return c.json({ transaction: txFromRow(row!), applied });
});

app.delete("/api/transactions/:id", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const row = await db.prepare("SELECT transfer_group FROM transactions WHERE id = ?").bind(id).first<{ transfer_group: string | null }>();
  // Deleting one side of a transfer pair restores the other side's own reading.
  if (row?.transfer_group) {
    await db.prepare("UPDATE transactions SET transfer_group = NULL WHERE transfer_group = ? AND id != ?").bind(row.transfer_group, id).run();
  }
  // Move it to the deleted table rather than destroying it, so it can be restored.
  await db.batch([
    db.prepare(`INSERT OR REPLACE INTO deleted_transactions (${TX_COLS}, deleted_at) SELECT ${TX_COLS}, ? FROM transactions WHERE id = ?`).bind(nowIso(), id),
    db.prepare("DELETE FROM transactions WHERE id = ?").bind(id),
  ]);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------- deleted entries */

app.get("/api/trash", async (c) => {
  const db = c.env.DB;
  const { results: entries } = await db
    .prepare("SELECT * FROM deleted_transactions ORDER BY deleted_at DESC LIMIT 300")
    .all<TxRow & { deleted_at: string }>();
  const { results: dismissed } = await db
    .prepare("SELECT id, body, sender, received_at, reason FROM sms WHERE status = 'dismissed' ORDER BY received_at DESC LIMIT 100")
    .all<{ id: string; body: string; sender: string | null; received_at: string; reason: string | null }>();
  return c.json({
    entries: entries.map((r) => ({ ...txFromRow(r), deletedAt: r.deleted_at })),
    dismissed: dismissed.map((d) => ({ id: d.id, body: d.body, sender: d.sender, receivedAt: d.received_at, reason: d.reason })),
  });
});

app.post("/api/trash/:id/restore", async (c) => {
  const db = c.env.DB;
  const id = c.req.param("id");
  const found = await db.prepare("SELECT id FROM deleted_transactions WHERE id = ?").bind(id).first();
  if (!found) return c.json({ error: "That entry is no longer in the deleted list." }, 404);
  await db.batch([
    db.prepare(`INSERT OR REPLACE INTO transactions (${TX_COLS}) SELECT ${TX_COLS} FROM deleted_transactions WHERE id = ?`).bind(id),
    db.prepare("DELETE FROM deleted_transactions WHERE id = ?").bind(id),
    // Its transfer partner was released on delete, so it comes back unpaired.
    db.prepare("UPDATE transactions SET transfer_group = NULL, updated_at = ? WHERE id = ?").bind(nowIso(), id),
  ]);
  return c.json({ ok: true });
});

app.delete("/api/trash/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM deleted_transactions WHERE id = ?").bind(c.req.param("id")).run();
  return c.json({ ok: true });
});

app.post("/api/trash/sms/:id/restore", async (c) => {
  await c.env.DB.prepare("UPDATE sms SET status = 'review' WHERE id = ? AND status = 'dismissed'").bind(c.req.param("id")).run();
  return c.json({ ok: true });
});

/* ------------------------------------------------------------- SMS: paste, preview, review */

app.post("/api/sms/preview", async (c) => {
  const { text } = await c.req.json<{ text?: string }>();
  const messages = splitPasted(String(text ?? "")).slice(0, 50);
  return c.json({
    results: messages.map((m) => {
      const p = parseSms(m);
      const guess = p.class === "transaction" ? guessCategory(p, p.merchant, m) : null;
      return { text: m, parsed: p, guess };
    }),
  });
});

app.post("/api/sms/paste", async (c) => {
  const { text } = await c.req.json<{ text?: string }>();
  const map = settingsOf(c);
  const messages = splitPasted(String(text ?? "")).slice(0, 200);
  const results = [];
  for (const m of messages) results.push(await ingestSms(c.env.DB, { body: m, source: "paste" }, publicSettings(map).tzOffsetMin));
  return c.json({ results });
});

app.get("/api/review", async (c) => {
  const db = c.env.DB;
  const { results: sms } = await db
    .prepare("SELECT id, body, sender, received_at, reason FROM sms WHERE status = 'review' ORDER BY received_at DESC")
    .all<{ id: string; body: string; sender: string | null; received_at: string; reason: string | null }>();
  const { results: tx } = await db.prepare("SELECT * FROM transactions WHERE needs_review = 1 ORDER BY occurred_at DESC").all<TxRow>();
  const items: ReviewItem[] = sms.map((s) => ({ id: s.id, body: s.body, sender: s.sender, receivedAt: s.received_at, reason: s.reason }));
  return c.json({ unread: items, uncertain: tx.map(txFromRow) });
});

app.post("/api/review/:id/resolve", async (c) => {
  const db = c.env.DB;
  const smsId = c.req.param("id");
  const b = await c.req.json<Record<string, unknown>>();
  const sms = await db.prepare("SELECT * FROM sms WHERE id = ? AND status = 'review'").bind(smsId).first<{ id: string; received_at: string }>();
  if (!sms) return c.json({ error: "Not found" }, 404);
  if (b.dismiss) {
    await db.prepare("UPDATE sms SET status = 'dismissed' WHERE id = ?").bind(smsId).run();
    return c.json({ ok: true });
  }
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return c.json({ error: "Enter an amount." }, 400);
  const direction = b.direction === "credit" ? "credit" : "debit";
  const kind = KINDS.includes(String(b.kind)) ? String(b.kind) : direction === "debit" ? "expense" : "income";
  const merchant = typeof b.merchant === "string" && b.merchant.trim() ? b.merchant.trim() : null;
  const now = nowIso();
  await db.batch([
    db
      .prepare(
        `INSERT INTO transactions (id, account_id, direction, kind, amount, occurred_at, merchant, merchant_key, category_id, source, sms_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sms', ?, ?, ?)`,
      )
      .bind(newId(), (b.accountId as string) || null, direction, kind, amount, (b.occurredAt as string) || sms.received_at, merchant, merchantKey(merchant ?? undefined) ?? null, (b.categoryId as string) || "other", smsId, now, now),
    db.prepare("UPDATE sms SET status = 'parsed' WHERE id = ?").bind(smsId),
  ]);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------- accounts */

app.post("/api/accounts", async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const kind = b.kind === "card" ? "card" : b.kind === "cash" ? "cash" : "bank";
  const name = typeof b.name === "string" && b.name.trim() ? b.name.trim().slice(0, 40) : kind === "cash" ? "Cash" : "Account";
  const { results: used } = await c.env.DB.prepare("SELECT ink FROM accounts").all<{ ink: string }>();
  const usedInks = new Set(used.map((u) => u.ink));
  const ink = ACCOUNT_INKS.find((i) => !usedInks.has(i)) ?? "slate";
  const id = newId();
  await c.env.DB.prepare("INSERT INTO accounts (id, kind, institution, last4, name, ink, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, kind, typeof b.institution === "string" ? b.institution : name, typeof b.last4 === "string" ? b.last4 : null, name, ink, nowIso())
    .run();
  return c.json({ accounts: await listAccounts(c.env.DB) });
});

app.patch("/api/accounts/:id", async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const sets: string[] = [];
  const vals: unknown[] = [];
  const put = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if (typeof b.name === "string" && b.name.trim()) put("name", b.name.trim().slice(0, 40));
  if (b.kind === "bank" || b.kind === "card" || b.kind === "cash") put("kind", b.kind);
  if (typeof b.ink === "string" && ACCOUNT_INKS.includes(b.ink)) put("ink", b.ink);
  if ("creditLimit" in b) put("credit_limit", typeof b.creditLimit === "number" && b.creditLimit > 0 ? Math.round(b.creditLimit) : null);
  if ("anchorAmount" in b) {
    const v = typeof b.anchorAmount === "number" ? Math.round(b.anchorAmount) : null;
    put("anchor_amount", v);
    put("anchor_at", v === null ? null : nowIso());
  }
  if (typeof b.archived === "boolean") put("archived", b.archived ? 1 : 0);
  if (!sets.length) return c.json({ accounts: await listAccounts(c.env.DB) });
  vals.push(c.req.param("id"));
  await c.env.DB.prepare(`UPDATE accounts SET ${sets.join(", ")} WHERE id = ?`).bind(...vals).run();
  return c.json({ accounts: await listAccounts(c.env.DB) });
});

app.post("/api/accounts/:id/merge", async (c) => {
  const db = c.env.DB;
  const from = c.req.param("id");
  const { into } = await c.req.json<{ into?: string }>();
  const src = await db.prepare("SELECT last4, aliases FROM accounts WHERE id = ?").bind(from).first<{ last4: string | null; aliases: string }>();
  const dst = await db.prepare("SELECT aliases FROM accounts WHERE id = ?").bind(into ?? "").first<{ aliases: string }>();
  if (!src || !dst || from === into) return c.json({ error: "Pick another account." }, 400);
  const aliases = new Set<string>([...JSON.parse(dst.aliases || "[]"), ...JSON.parse(src.aliases || "[]"), ...(src.last4 ? [src.last4] : [])]);
  await db.batch([
    db.prepare("UPDATE transactions SET account_id = ? WHERE account_id = ?").bind(into, from),
    db.prepare("UPDATE accounts SET aliases = ? WHERE id = ?").bind(JSON.stringify([...aliases]), into),
    db.prepare("DELETE FROM accounts WHERE id = ?").bind(from),
  ]);
  return c.json({ accounts: await listAccounts(db) });
});

/* ------------------------------------------------------------- categories */

app.post("/api/categories", async (c) => {
  const db = c.env.DB;
  const b = await c.req.json<{ name?: unknown; kind?: unknown }>();
  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ").slice(0, 30) : "";
  const kind = b.kind === "income" || b.kind === "transfer" ? b.kind : "expense";
  if (!name) return c.json({ error: "Give the category a name." }, 400);
  // Same name, same kind: reuse it rather than making a twin.
  const existing = await db
    .prepare("SELECT id, archived FROM categories WHERE lower(name) = lower(?) AND kind = ?")
    .bind(name, kind)
    .first<{ id: string; archived: number }>();
  let id = existing?.id;
  if (existing?.archived) await db.prepare("UPDATE categories SET archived = 0 WHERE id = ?").bind(existing.id).run();
  if (!id) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "category";
    id = `${slug}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    const max = await db.prepare("SELECT COALESCE(MAX(sort), 0) AS s FROM categories WHERE kind = ?").bind(kind).first<{ s: number }>();
    await db.prepare("INSERT INTO categories (id, name, kind, ink, sort) VALUES (?, ?, ?, 'slate', ?)").bind(id, name, kind, (max?.s ?? 0) + 1).run();
  }
  return c.json({ id, categories: await listCategories(db) });
});

app.patch("/api/categories/:id", async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  if ("budget" in b) {
    const v = typeof b.budget === "number" && b.budget > 0 ? Math.round(b.budget) : null;
    await c.env.DB.prepare("UPDATE categories SET budget = ? WHERE id = ?").bind(v, c.req.param("id")).run();
  }
  if (typeof b.name === "string" && b.name.trim()) {
    await c.env.DB.prepare("UPDATE categories SET name = ? WHERE id = ?").bind(b.name.trim().slice(0, 30), c.req.param("id")).run();
  }
  return c.json({ categories: await listCategories(c.env.DB) });
});

/* ------------------------------------------------------------- export */

app.get("/api/export.csv", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT t.occurred_at, a.name AS account, t.direction, t.kind, t.amount, t.merchant, cat.name AS category, t.channel, t.reference, t.note, t.source
     FROM transactions t LEFT JOIN accounts a ON a.id = t.account_id LEFT JOIN categories cat ON cat.id = t.category_id ORDER BY t.occurred_at`,
  ).all<Record<string, string | number | null>>();
  const head = ["date", "account", "direction", "kind", "amount_inr", "merchant", "category", "channel", "reference", "note", "source"];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = results.map((r) =>
    [r.occurred_at, r.account, r.direction, r.kind, (Number(r.amount) / 100).toFixed(2), r.merchant, r.category, r.channel, r.reference, r.note, r.source].map(esc).join(","),
  );
  return new Response([head.join(","), ...lines].join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="kanaq-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
});

app.notFound((c) => (c.req.path.startsWith("/api/") ? c.json({ error: "Not found" }, 404) : c.env.ASSETS.fetch(c.req.raw)));

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Something went wrong on the server." }, 500);
});

export default app;
