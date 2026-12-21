import { useCallback, useEffect, useState } from "react";
import type { ReviewItem, Transaction } from "../../shared/types";
import { api } from "../api";
import { LedgerLine } from "../components/LedgerList";
import { localDate, toPaise } from "../lib/format";
import { useStore } from "../lib/store";

export function Review() {
  const { refresh, toast } = useStore();
  const [data, setData] = useState<{ unread: ReviewItem[]; uncertain: Transaction[] } | null>(null);

  const load = useCallback(() => api.get<{ unread: ReviewItem[]; uncertain: Transaction[] }>("/api/review").then(setData), []);
  useEffect(() => {
    load().catch(() => setData({ unread: [], uncertain: [] }));
  }, [load]);

  const after = async (msg: string) => {
    toast(msg);
    await Promise.all([load(), refresh()]);
  };

  if (!data) return <div className="review is-loading" aria-busy="true" />;
  const empty = !data.unread.length && !data.uncertain.length;

  return (
    <div className="review">
      {empty && <p className="ledger-empty">Nothing to check. Every entry was read cleanly.</p>}

      {data.unread.length > 0 && (
        <section className="section">
          <h2 className="section__title">Couldn't read</h2>
          <p className="field__hint">These looked like transactions but KanaQ couldn't tell the amount or direction. Fill in what it missed.</p>
          {data.unread.map((item) => (
            <UnreadCard key={item.id} item={item} onDone={after} />
          ))}
        </section>
      )}

      {data.uncertain.length > 0 && (
        <section className="section">
          <h2 className="section__title">Read with doubts</h2>
          <p className="field__hint">Usually the account wasn't clear. Open each one to confirm, or mark it right.</p>
          <div>
            {data.uncertain.map((t) => (
              <div key={t.id} className="review-row">
                <ul className="day__lines day__lines--flat">
                  <LedgerLine t={t} />
                </ul>
                <button
                  className="btn btn--small btn--ghost"
                  onClick={async () => {
                    await api.patch(`/api/transactions/${t.id}`, {});
                    await after("Marked right");
                  }}
                >
                  Looks right
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function UnreadCard({ item, onDone }: { item: ReviewItem; onDone: (msg: string) => Promise<void> }) {
  const { accounts, categories, settings, toast } = useStore();
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"debit" | "credit">("debit");
  const [merchant, setMerchant] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("other");
  const when = localDate(item.receivedAt, settings.tzOffsetMin);

  const write = async () => {
    const paise = toPaise(amount);
    if (!paise) return toast("Enter the amount first");
    await api.post(`/api/review/${item.id}/resolve`, { amount: paise, direction, merchant, accountId: accountId || null, categoryId: direction === "debit" ? categoryId : "received" });
    await onDone("Written into the ledger");
  };

  return (
    <article className="unread">
      <blockquote className="sms-slip">
        <p>{item.body}</p>
        <footer>
          {item.sender ? `${item.sender} · ` : ""}
          {when.day} {when.month}, {when.time}
          {item.reason ? ` · ${item.reason}` : ""}
        </footer>
      </blockquote>
      <div className="unread__form">
        <div className="segmented segmented--small">
          <button className={direction === "debit" ? "is-on" : undefined} onClick={() => setDirection("debit")}>
            Money out
          </button>
          <button className={direction === "credit" ? "is-on" : undefined} onClick={() => setDirection("credit")}>
            Money in
          </button>
        </div>
        <span className="field__money">
          <span>₹</span>
          <input inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
        </span>
        <input className="input" placeholder="Paid to / received from" value={merchant} onChange={(e) => setMerchant(e.target.value)} aria-label="Merchant" />
        <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label="Account">
          <option value="">Which account?</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.last4 ? ` ••${a.last4}` : ""}
            </option>
          ))}
        </select>
        {direction === "debit" && (
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Category">
            {categories
              .filter((c) => c.kind !== "income")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        )}
        <div className="row-actions">
          <button className="btn btn--primary" onClick={write}>
            Write it in
          </button>
          <button
            className="btn btn--ghost"
            onClick={async () => {
              await api.post(`/api/review/${item.id}/resolve`, { dismiss: true });
              await onDone("Set aside");
            }}
          >
            Not a transaction
          </button>
        </div>
      </div>
    </article>
  );
}
