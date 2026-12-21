import { useCallback, useEffect, useState } from "react";
import type { ReviewItem, Transaction } from "../../shared/types";
import { api } from "../api";
import { entryTitle } from "../components/LedgerList";
import { LedgerFigure } from "../components/Money";
import { localDate, relativeTime } from "../lib/format";
import { useStore } from "../lib/store";

type Deleted = Transaction & { deletedAt: string };

export function Trash() {
  const { settings, categoryById, accountById, refresh, toast } = useStore();
  const [data, setData] = useState<{ entries: Deleted[]; dismissed: ReviewItem[] } | null>(null);

  const load = useCallback(() => api.get<{ entries: Deleted[]; dismissed: ReviewItem[] }>("/api/trash").then(setData), []);
  useEffect(() => {
    load().catch(() => setData({ entries: [], dismissed: [] }));
  }, [load]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast(msg);
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  if (!data) return <div className="trash is-loading" aria-busy="true" />;

  return (
    <div className="trash">
      <p className="capture__intro">Entries you strike out wait here until you restore them or delete them for good.</p>

      {data.entries.length === 0 && data.dismissed.length === 0 && <p className="ledger-empty">Nothing deleted.</p>}

      {data.entries.length > 0 && (
        <ul className="trash-list">
          {data.entries.map((t) => {
            const when = localDate(t.occurredAt, settings.tzOffsetMin);
            const acct = t.accountId ? accountById.get(t.accountId) : undefined;
            return (
              <li key={t.id} className="trash-row">
                <div className="trash-row__main">
                  <span className="trash-row__who">{entryTitle(t, t.categoryId ? categoryById.get(t.categoryId)?.name : undefined)}</span>
                  <LedgerFigure amount={t.amount} direction={t.direction} struck />
                  <span className="trash-row__meta">
                    {when.day} {when.month} {when.year}
                    {acct ? ` · ${acct.name}` : ""} · deleted {relativeTime(t.deletedAt)}
                  </span>
                </div>
                <div className="trash-row__actions">
                  <button className="btn btn--small btn--ghost" onClick={() => act(() => api.post(`/api/trash/${t.id}/restore`), "Restored to the ledger")}>
                    Restore
                  </button>
                  <button
                    className="link trash-row__forever"
                    onClick={() => confirm("Delete this entry for good? This can't be undone.") && act(() => api.del(`/api/trash/${t.id}`), "Deleted for good")}
                  >
                    Delete forever
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {data.dismissed.length > 0 && (
        <section className="section">
          <h2 className="section__title">Set aside as not a transaction</h2>
          <ul className="trash-list">
            {data.dismissed.map((m) => (
              <li key={m.id} className="trash-row">
                <p className="trash-row__sms">{m.body}</p>
                <div className="trash-row__actions">
                  <button className="btn btn--small btn--ghost" onClick={() => act(() => api.post(`/api/trash/sms/${m.id}/restore`), "Back in To check")}>
                    Back to To check
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
