import { useState } from "react";
import type { Account } from "../../shared/types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { relativeTime, rupees, toPaise } from "../lib/format";
import { go } from "../lib/route";
import { useStore } from "../lib/store";

const INKS = ["blue", "orange", "teal", "saffron", "rose", "leaf", "violet", "red"];

export function Accounts() {
  const { accounts } = useStore();
  const [editing, setEditing] = useState<Account | null>(null);
  const live = accounts.filter((a) => !a.archived);
  const banks = live.filter((a) => a.kind !== "card");
  const cards = live.filter((a) => a.kind === "card");
  const archived = accounts.filter((a) => a.archived);
  const inBank = banks.reduce((s, a) => s + (a.balance ?? 0), 0);
  const owed = cards.reduce((s, a) => s + (a.outstanding ?? 0), 0);

  return (
    <div className="accounts">
      <dl className="subledger subledger--top">
        <div className="subledger__row">
          <dt>In the bank</dt>
          <dd>{rupees(inBank)}</dd>
        </div>
        <div className="subledger__row">
          <dt>Owed on cards</dt>
          <dd>{cards.some((c) => c.outstanding !== null) ? rupees(owed) : "Set card limits"}</dd>
        </div>
      </dl>

      {live.length === 0 && (
        <p className="ledger-empty">Accounts appear here by themselves the first time an SMS mentions them.</p>
      )}

      {banks.length > 0 && <h2 className="section__title">Savings</h2>}
      <ul className="acct-list">
        {banks.map((a) => (
          <AccountRow key={a.id} a={a} onEdit={() => setEditing(a)} />
        ))}
      </ul>

      {cards.length > 0 && <h2 className="section__title">Credit cards</h2>}
      <ul className="acct-list">
        {cards.map((a) => (
          <AccountRow key={a.id} a={a} onEdit={() => setEditing(a)} />
        ))}
      </ul>

      {archived.length > 0 && (
        <>
          <h2 className="section__title">Closed</h2>
          <ul className="acct-list is-archived">
            {archived.map((a) => (
              <AccountRow key={a.id} a={a} onEdit={() => setEditing(a)} />
            ))}
          </ul>
        </>
      )}

      <AddCash />
      <AccountSheet account={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function sourceNote(a: Account) {
  if (a.balanceSource === "none") return a.kind === "card" ? "No limit seen in SMS yet" : "No balance seen in SMS yet";
  const when = a.balanceAsOf ? relativeTime(a.balanceAsOf) : "";
  if (a.balanceSource === "sms") return `SMS · ${when}`;
  if (a.balanceSource === "manual") return `Set by you · ${when}`;
  return `Worked out · ${when}`;
}

function AccountRow({ a, onEdit }: { a: Account; onEdit: () => void }) {
  const util = a.kind === "card" && a.creditLimit && a.outstanding !== null ? Math.min(1, Math.max(0, a.outstanding / a.creditLimit)) : null;
  return (
    <li className={`acct${util !== null ? " is-card" : ""}`} data-ink={a.ink}>
      <button className="acct__main" onClick={() => go("ledger", { account: a.id })}>
        <span className="acct__name">
          {a.name}
          {a.last4 && <span className="acct-tab__digits"> ••{a.last4}</span>}
        </span>
        <span className="acct__inst">{a.institution}</span>
        <span className="acct__amt">
          {a.kind === "card" ? (
            a.outstanding !== null ? (
              <>
                {rupees(a.outstanding)} <small>due</small>
              </>
            ) : a.balance !== null ? (
              <>
                {rupees(a.balance)} <small>available</small>
              </>
            ) : (
              "—"
            )
          ) : a.balance !== null ? (
            rupees(a.balance)
          ) : (
            "—"
          )}
        </span>
        <span className="acct__note">{sourceNote(a)}</span>
        {util !== null && (
          <span className={`meter meter--thin${util > 0.8 ? " is-over" : util > 0.5 ? " is-near" : ""}`} aria-label={`${Math.round(util * 100)}% of limit used`}>
            <span style={{ width: `${util * 100}%` }} />
          </span>
        )}
      </button>
      <button className="icon-btn" onClick={onEdit} aria-label={`Edit ${a.name}`}>
        <Icon name="pen" size={20} />
      </button>
    </li>
  );
}

function AccountSheet({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const { setBoot, accounts, toast, refresh } = useStore();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [limit, setLimit] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);

  if (account && account.id !== lastId) {
    setLastId(account.id);
    setName(account.name);
    setAmount(account.kind === "card" ? (account.outstanding !== null ? String(account.outstanding / 100) : "") : account.balance !== null ? String(account.balance / 100) : "");
    setLimit(account.creditLimit ? String(account.creditLimit / 100) : "");
  }

  const save = async (patch: Record<string, unknown>, done?: string) => {
    if (!account) return;
    setBusy(true);
    try {
      const r = await api.patch<{ accounts: Account[] }>(`/api/accounts/${account.id}`, patch);
      setBoot((b) => ({ ...b, accounts: r.accounts }));
      if (done) toast(done);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const merge = async (into: string) => {
    if (!account) return;
    try {
      await api.post(`/api/accounts/${account.id}/merge`, { into });
      await refresh();
      toast("Merged. Its entries now sit under the other account.");
      onClose();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const others = accounts.filter((a) => account && a.id !== account.id && !a.archived);

  return (
    <Sheet open={!!account} onClose={onClose} title={account?.name ?? "Account"}>
      {account && (
        <div className="form">
          <label className="field">
            <span className="field__label">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== account.name && save({ name }, "Renamed")} />
          </label>

          <label className="field">
            <span className="field__label">{account.kind === "card" ? "Amount owed today" : "Balance today"}</span>
            <span className="field__money">
              <span>₹</span>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
            </span>
            <span className="field__hint">
              {account.kind === "card"
                ? "KanaQ adds new spends and subtracts payments from here."
                : "Use this when your SMS doesn't carry the balance. A newer balance from an SMS replaces it."}
            </span>
          </label>
          <button
            className="btn btn--primary"
            disabled={busy || toPaise(amount) === null}
            onClick={() => save({ anchorAmount: toPaise(amount) }, account.kind === "card" ? "Outstanding set" : "Balance set")}
          >
            Save {account.kind === "card" ? "amount owed" : "balance"}
          </button>

          {account.kind === "card" && (
            <>
              <label className="field">
                <span className="field__label">Credit limit</span>
                <span className="field__money">
                  <span>₹</span>
                  <input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} onBlur={() => save({ creditLimit: toPaise(limit) ?? null })} placeholder="e.g. 2,00,000" />
                </span>
                <span className="field__hint">With the limit, KanaQ works out what you owe from the available limit in each SMS.</span>
              </label>
            </>
          )}

          <fieldset className="field">
            <legend className="field__label">Ink</legend>
            <div className="ink-pick">
              {INKS.map((ink) => (
                <button
                  key={ink}
                  className={`ink-swatch${account.ink === ink ? " is-on" : ""}`}
                  data-ink={ink}
                  aria-label={ink}
                  aria-pressed={account.ink === ink}
                  onClick={() => save({ ink })}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend className="field__label">Type</legend>
            <div className="segmented">
              {(["bank", "card", "cash"] as const).map((k) => (
                <button key={k} className={account.kind === k ? "is-on" : undefined} onClick={() => save({ kind: k })}>
                  {k === "bank" ? "Savings" : k === "card" ? "Credit card" : "Cash"}
                </button>
              ))}
            </div>
          </fieldset>

          {others.length > 0 && (
            <label className="field">
              <span className="field__label">Same account as…</span>
              <select defaultValue="" onChange={(e) => e.target.value && merge(e.target.value)}>
                <option value="">Choose to merge</option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {o.last4 ? ` ••${o.last4}` : ""}
                  </option>
                ))}
              </select>
              <span className="field__hint">For a debit card that showed up as its own account.</span>
            </label>
          )}

          <div className="sheet__foot">
            <button className="btn btn--ghost" onClick={() => save({ archived: !account.archived }, account.archived ? "Reopened" : "Closed")}>
              {account.archived ? "Reopen account" : "Close account"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function AddCash() {
  const { accounts, setBoot, toast } = useStore();
  if (accounts.some((a) => a.kind === "cash")) return null;
  return (
    <button
      className="btn btn--ghost btn--wide"
      onClick={async () => {
        const r = await api.post<{ accounts: Account[] }>("/api/accounts", { kind: "cash", name: "Cash in hand" });
        setBoot((b) => ({ ...b, accounts: r.accounts }));
        toast("Cash account added");
      }}
    >
      <Icon name="plus" size={18} /> Add a cash account
    </button>
  );
}
