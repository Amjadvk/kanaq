import { useEffect, useMemo, useState } from "react";
import type { Transaction } from "../../shared/types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { LedgerDays } from "../components/LedgerList";
import { LedgerFigure } from "../components/Money";
import { go } from "../lib/route";
import { useStore } from "../lib/store";

type Filter = "all" | "out" | "in" | "transfer" | "check";

const FILTERS: Array<[Filter, string]> = [
  ["all", "All"],
  ["out", "Out"],
  ["in", "In"],
  ["transfer", "Transfers"],
  ["check", "To check"],
];

export function Ledger({ query }: { query: URLSearchParams }) {
  const { tx, accountById, categoryById, period } = useStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Transaction[] | null>(null);
  const accountId = query.get("account");
  const categoryId = query.get("category");
  const account = accountId ? accountById.get(accountId) : undefined;
  const category = categoryId ? categoryById.get(categoryId) : undefined;

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setFound(null);
      return;
    }
    const id = setTimeout(() => {
      api
        .get<{ transactions: Transaction[] }>(`/api/transactions?q=${encodeURIComponent(term)}`)
        .then((r) => setFound(r.transactions))
        .catch(() => setFound([]));
    }, 220);
    return () => clearTimeout(id);
  }, [q]);

  const list = useMemo(() => {
    let items = found ?? tx ?? [];
    if (accountId) items = items.filter((t) => t.accountId === accountId);
    if (categoryId) items = items.filter((t) => t.categoryId === categoryId);
    switch (filter) {
      case "out":
        return items.filter((t) => t.direction === "debit" && t.kind !== "transfer");
      case "in":
        return items.filter((t) => t.direction === "credit" && t.kind !== "transfer");
      case "transfer":
        return items.filter((t) => t.kind === "transfer");
      case "check":
        return items.filter((t) => t.needsReview);
      default:
        return items;
    }
  }, [found, tx, accountId, categoryId, filter]);

  const totals = useMemo(() => {
    let out = 0;
    let inn = 0;
    for (const t of list) {
      if (t.excluded || t.kind === "transfer") continue;
      if (t.direction === "debit") out += t.amount;
      else inn += t.amount;
    }
    return { out, inn };
  }, [list]);

  return (
    <div className="ledger-screen">
      <div className="ledger-tools">
        <label className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Search all entries"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            enterKeyHint="search"
          />
        </label>
        <div className="chips" role="tablist" aria-label="Show">
          {FILTERS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} className={`chip${filter === id ? " is-on" : ""}`} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {(account || category) && (
          <div className="scope">
            {account && <i className="ink-dot" data-ink={account.ink} aria-hidden="true" />}
            <span>
              {account ? `${account.name}${account.last4 ? ` ••${account.last4}` : ""}` : category?.name}
              {found ? " · all time" : ` · ${period.title}`}
            </span>
            <button className="icon-btn icon-btn--small" onClick={() => go("ledger")} aria-label="Show every account">
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        {found && <p className="ledger-tools__note">Searching every folio for “{q.trim()}”.</p>}
      </div>

      <LedgerDays
        txs={list}
        emptyText={found ? "No entry matches that." : filter === "check" ? "Nothing to check. Every entry was read cleanly." : "Nothing written in this folio yet."}
      />

      {list.length > 0 && (
        <div className="carried">
          <span>{found ? "Found" : "Carried forward"}</span>
          <LedgerFigure amount={totals.out} direction="debit" />
          <LedgerFigure amount={totals.inn} direction="credit" />
        </div>
      )}
    </div>
  );
}
