import { motion } from "motion/react";
import type { Transaction } from "../../shared/types";
import { groupByDay } from "../lib/aggregate";
import { displayName, figure, localDate } from "../lib/format";
import { useStore } from "../lib/store";
import { LedgerFigure } from "./Money";

export function entryTitle(t: Transaction, categoryName?: string): string {
  if (t.merchant) return displayName(t.merchant);
  if (t.counterparty) return t.counterparty;
  if (t.kind === "income") return "Money received";
  if (t.kind === "refund") return "Refund";
  if (t.kind === "transfer") return "Transfer";
  return categoryName ?? "Payment";
}

export function LedgerLine({ t, dim }: { t: Transaction; dim?: boolean }) {
  const { categoryById, accountById, accounts, settings, openTx, seenAt } = useStore();
  const cat = t.categoryId ? categoryById.get(t.categoryId) : undefined;
  const acct = t.accountId ? accountById.get(t.accountId) : undefined;
  const when = localDate(t.occurredAt, settings.tzOffsetMin);
  const isNew = t.createdAt > seenAt;
  const struck = t.kind === "transfer" || t.excluded;
  const state = [t.needsReview && "is-review", t.kind === "transfer" && "is-transfer", t.excluded && "is-excluded", isNew && "is-new", dim && "is-dim"]
    .filter(Boolean)
    .join(" ");

  return (
    <li className={`line ${state}`}>
      <button className="line__btn" onClick={() => openTx(t.id)}>
        <span className="line__who">{entryTitle(t, cat?.name)}</span>
        <span className="line__amt">
          <LedgerFigure amount={t.amount} direction={t.direction} struck={struck} />
        </span>
        <span className="line__meta">
          {acct && <i className="ink-dot" data-ink={acct.ink} aria-hidden="true" />}
          {t.needsReview && <span className="line__flag">Check this ·</span>}
          <span>
            {t.excluded ? "Left out of totals" : t.kind === "transfer" ? (cat?.name ?? "Transfer") : (cat?.name ?? "Uncategorised")}
            {acct ? ` · ${acct.name}${acct.last4 && accounts.some((a) => a.id !== acct.id && a.name === acct.name) ? ` ••${acct.last4}` : ""}` : " · No account"}
            {` · ${when.time}`}
          </span>
        </span>
        {(t.balanceAfter !== null || t.availableLimit !== null) && (
          <span className="line__bal">{t.balanceAfter !== null ? `Bal ${figure(t.balanceAfter)}` : `Limit ${figure(t.availableLimit!)}`}</span>
        )}
      </button>
    </li>
  );
}

export function LedgerDays({ txs, highlightCategory, emptyText }: { txs: Transaction[]; highlightCategory?: string | null; emptyText?: string }) {
  const { settings } = useStore();
  const groups = groupByDay(txs, settings.tzOffsetMin);
  if (!groups.length) return <p className="ledger-empty">{emptyText ?? "Nothing written here yet."}</p>;

  return (
    <div className="ledger">
      {groups.map((g) => {
        const first = localDate(g.items[0].occurredAt, settings.tzOffsetMin);
        const out = g.items.filter((t) => t.kind === "expense" && !t.excluded).reduce((s, t) => s + t.amount, 0);
        const inn = g.items.filter((t) => (t.kind === "income" || t.kind === "refund") && !t.excluded).reduce((s, t) => s + t.amount, 0);
        return (
          <motion.section className="day" key={g.key} id={`day-${g.key}`} layout="position">
            <div className="day__margin" aria-hidden="true">
              <span className="day__num">{String(first.day).padStart(2, "0")}</span>
              <span className="day__wd">
                {first.weekday} {first.month}
              </span>
            </div>
            <h3 className="sr-only">
              {first.weekday} {first.day} {first.month}
            </h3>
            <ul className="day__lines">
              {g.items.map((t) => (
                <LedgerLine key={t.id} t={t} dim={!!highlightCategory && t.categoryId !== highlightCategory} />
              ))}
            </ul>
            {(out > 0 || inn > 0) && g.items.length > 1 && (
              <div className="day__total">
                <span>Day</span>
                {out > 0 && <LedgerFigure amount={out} direction="debit" />}
                {inn > 0 && <LedgerFigure amount={inn} direction="credit" />}
              </div>
            )}
          </motion.section>
        );
      })}
    </div>
  );
}
