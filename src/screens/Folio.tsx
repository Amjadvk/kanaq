import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { localDayKey, shiftPeriod } from "../../shared/period";
import type { Account } from "../../shared/types";
import { BahiChart } from "../components/BahiChart";
import { Icon } from "../components/Icon";
import { LedgerLine } from "../components/LedgerList";
import { RollingAmount } from "../components/Money";
import { summarize } from "../lib/aggregate";
import { compact, plural, rupees } from "../lib/format";
import { go } from "../lib/route";
import { useStore } from "../lib/store";

export function Folio() {
  const { tx, prevTx, period, settings, categoryById, accounts, boot } = useStore();
  const [focusCat, setFocusCat] = useState<string | null>(null);
  const tz = settings.tzOffsetMin;

  const sum = useMemo(() => (tx ? summarize(tx, period, tz) : null), [tx, period, tz]);

  const now = Date.now();
  const live = now >= Date.parse(period.start) && now < Date.parse(period.end);
  const comparison = useMemo(() => {
    if (!prevTx || !sum) return null;
    const prev = shiftPeriod(period, -1, settings);
    // Like for like: last period up to the same point in its cycle.
    const cutoff = live ? Date.parse(prev.start) + (now - Date.parse(period.start)) : Date.parse(prev.end);
    const prevSpent = summarize(
      prevTx.filter((t) => Date.parse(t.occurredAt) < cutoff),
      prev,
      tz,
    ).spent;
    return { prevSpent, diff: sum.spent - prevSpent, prevTitle: prev.title.split(" ")[0] };
  }, [prevTx, sum, period, settings, live, now, tz]);

  const banks = accounts.filter((a) => !a.archived && a.kind !== "card");
  const cards = accounts.filter((a) => !a.archived && a.kind === "card");
  const inBank = banks.reduce((s, a) => s + (a.balance ?? 0), 0);
  const knownBank = banks.some((a) => a.balance !== null);

  const budget = settings.periodType === "month" ? settings.monthlyBudget : null;
  const daysLeft = live ? Math.max(1, Math.ceil((Date.parse(period.end) - now) / 86_400_000)) : 0;

  if (!tx || !sum) return <FolioSkeleton />;

  const blank = tx.length === 0;
  const maxCat = sum.byCategory[0]?.amount ?? 1;
  const recent = tx.slice(0, 6);

  const owed = cards.reduce((t, a) => t + (a.outstanding ?? 0), 0);
  const accountsSection = (banks.length > 0 || cards.length > 0) && (
    <section className="section">
      <h2 className="section__title">Accounts</h2>
      {banks.length > 0 && (
        <>
          <ul className="acct-lines">
            {banks.map((a) => (
              <AccountLine key={a.id} a={a} />
            ))}
          </ul>
          <div className="acct-lines__total">
            <span>In the bank</span>
            <span>{knownBank ? rupees(inBank) : <button className="link" onClick={() => go("accounts")}>Set balances</button>}</span>
          </div>
        </>
      )}
      {cards.length > 0 && (
        <>
          <ul className="acct-lines acct-lines--after">
            {cards.map((a) => (
              <AccountLine key={a.id} a={a} />
            ))}
          </ul>
          <div className="acct-lines__total">
            <span>Owed on cards</span>
            <span>{cards.some((c) => c.outstanding !== null) ? rupees(owed) : <button className="link" onClick={() => go("accounts")}>Set card limits</button>}</span>
          </div>
        </>
      )}
    </section>
  );

  return (
    <div className="folio">
      <section className="total" aria-label="Spent this period">
        <span className="total__label">Spent</span>
        <div className="total__figure">
          <RollingAmount value={sum.spent} className="total__amount" />
          <span className="total__rule" aria-hidden="true" />
        </div>
        {comparison && prevTx!.length > 0 && (
          <p className="total__note">
            {comparison.prevSpent === 0
              ? `Nothing was spent in ${comparison.prevTitle} by now.`
              : comparison.diff === 0
                ? `Level with ${comparison.prevTitle} so far.`
                : `${rupees(Math.abs(comparison.diff))} ${comparison.diff < 0 ? "less" : "more"} than ${comparison.prevTitle}${live ? " by this day" : ""}.`}
          </p>
        )}
      </section>

      {/* in, net and left on one ledger line */}
      <dl className="tally">
        <div>
          <dt>Came in</dt>
          <dd>{rupees(sum.income)}</dd>
        </div>
        <div>
          <dt>Net</dt>
          <dd className={sum.net < 0 ? "is-neg" : undefined}>{rupees(sum.net, { sign: true })}</dd>
        </div>
        <div className={budget ? "tally__budget" : undefined}>
          <dt>{budget ? (sum.spent <= budget ? `Left of ${compact(budget)}` : `Over ${compact(budget)} by`) : "In the bank"}</dt>
          <dd className={budget && sum.spent > budget ? "is-neg" : undefined}>
            {budget ? rupees(Math.abs(budget - sum.spent)) : knownBank ? rupees(inBank) : "—"}
          </dd>
          {budget && (
            <span className={`tally__meter${sum.spent > budget ? " is-over" : ""}`} role="img" aria-label={`${Math.round((sum.spent / budget) * 100)}% of the budget spent`}>
              <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, sum.spent / budget) }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
            </span>
          )}
        </div>
      </dl>
      {budget && live && sum.spent < budget && (
        <p className="tally__note">
          About {rupees((budget - sum.spent) / daysLeft)} a day for the {plural(daysLeft, "day")} left
        </p>
      )}

      {boot.reviewCount > 0 && (
        <button className="tocheck" onClick={() => go("review")}>
          <Icon name="flag" size={18} />
          <span>{plural(boot.reviewCount, "entry", "entries")} to check</span>
          <Icon name="right" size={18} />
        </button>
      )}

      {blank ? (
        <>
          <BlankFolio />
          {accountsSection}
        </>
      ) : (
        <>
          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Day by day</h2>
            </div>
            <BahiChart days={sum.days} todayKey={localDayKey(now, tz)} />
          </section>

          {accountsSection}
          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Where it went</h2>
              {sum.refunds > 0 && <span className="section__aside">{rupees(sum.refunds)} refunded</span>}
            </div>
            {sum.byCategory.length === 0 ? (
              <p className="ledger-empty">No spending in this folio.</p>
            ) : (
              <ul className="cats">
                {sum.byCategory.map((c) => {
                  const cat = categoryById.get(c.id);
                  const open = focusCat === c.id;
                  const items = open ? tx.filter((t) => t.categoryId === c.id && t.kind === "expense" && !t.excluded) : [];
                  return (
                    <motion.li layout="position" key={c.id} className={`cat${focusCat && !open ? " is-dim" : ""}${open ? " is-open" : ""}`}>
                      <button className="cat__btn" onClick={() => setFocusCat(open ? null : c.id)} aria-expanded={open}>
                        <span className="cat__name">{cat?.name ?? "Other"}</span>
                        <span className="cat__count">{c.count}</span>
                        <span className="cat__amt">{rupees(c.amount)}</span>
                        <span className="cat__bar" aria-hidden="true">
                          <motion.span initial={{ width: 0 }} animate={{ width: `${(c.amount / maxCat) * 100}%` }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} />
                          {cat?.budget ? <i className="cat__budget" style={{ left: `${Math.min(100, (cat.budget / maxCat) * 100)}%` }} title={`Budget ${compact(cat.budget)}`} /> : null}
                        </span>
                      </button>
                      <AnimatePresence initial={false}>
                        {open && (
                          <motion.ul
                            className="cat__lines"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                          >
                            {items.slice(0, 8).map((t) => (
                              <LedgerLine key={t.id} t={t} />
                            ))}
                            {items.length > 8 && (
                              <li>
                                <button className="link cat__more" onClick={() => go("ledger", { category: c.id })}>
                                  All {items.length} in the ledger
                                </button>
                              </li>
                            )}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="section">
            <div className="section__head">
              <h2 className="section__title">Latest entries</h2>
            </div>
            <ul className="day__lines day__lines--flat">
              {recent.map((t) => (
                <LedgerLine key={t.id} t={t} />
              ))}
            </ul>
            <button className="btn btn--ghost btn--wide" onClick={() => go("ledger")}>
              Open the ledger · {plural(tx.length, "entry", "entries")}
            </button>
          </section>
        </>
      )}
    </div>
  );
}

function AccountLine({ a }: { a: Account }) {
  const value =
    a.kind === "card"
      ? a.outstanding !== null
        ? `${rupees(a.outstanding)} due`
        : a.balance !== null
          ? `${rupees(a.balance)} free`
          : "—"
      : a.balance !== null
        ? rupees(a.balance)
        : "—";
  return (
    <li className="acct-line" data-ink={a.ink}>
      <button onClick={() => go("ledger", { account: a.id })}>
        <span className="acct-line__name">
          {a.name}
          {a.last4 && <span className="acct-tab__digits"> ••{a.last4}</span>}
        </span>
        <span className="acct-line__amt">{value}</span>
      </button>
    </li>
  );
}

function BlankFolio() {
  const { period, setAddOpen, boot } = useStore();
  return (
    <section className="blank">
      <p className="blank__title">Nothing written in {period.title.split(" ")[0]} yet.</p>
      <p className="blank__text">
        {boot.lastCaptureAt
          ? "Your iPhone is connected. New bank SMS will be written here as they arrive."
          : "Connect your iPhone once and every bank SMS writes itself into this book."}
      </p>
      <div className="blank__actions">
        {!boot.lastCaptureAt && (
          <button className="btn btn--primary" onClick={() => go("capture")}>
            <Icon name="phone" size={18} /> Set up iPhone capture
          </button>
        )}
        <button className="btn btn--ghost" onClick={() => go("paste")}>
          <Icon name="paste" size={18} /> Paste old SMS
        </button>
        <button className="btn btn--ghost" onClick={() => setAddOpen(true)}>
          <Icon name="pen" size={18} /> Write an entry
        </button>
      </div>
    </section>
  );
}

function FolioSkeleton() {
  return (
    <div className="folio is-loading" aria-busy="true" aria-label="Loading">
      <div className="skel skel--total" />
      <div className="skel skel--line" />
      <div className="skel skel--line" />
      <div className="skel skel--chart" />
    </div>
  );
}
