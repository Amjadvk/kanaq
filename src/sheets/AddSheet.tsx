import { useState } from "react";
import { api } from "../api";
import { CategoryPicker } from "../components/CategoryPicker";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { fromLocalInput, toLocalInput, toPaise } from "../lib/format";
import { go } from "../lib/route";
import { useStore } from "../lib/store";

export function AddSheet() {
  const { addOpen, setAddOpen, categories, accounts, settings, refresh, toast } = useStore();
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [categoryId, setCategoryId] = useState("food");
  const [accountId, setAccountId] = useState("");
  const [when, setWhen] = useState(() => toLocalInput(new Date().toISOString(), settings.tzOffsetMin));
  const [busy, setBusy] = useState(false);

  const close = () => setAddOpen(false);
  const paise = toPaise(amount);
  const cats = categories.filter((c) => (kind === "expense" ? c.kind === "expense" : c.kind === "income"));

  const save = async () => {
    if (!paise) return;
    setBusy(true);
    try {
      await api.post("/api/transactions", {
        kind,
        amount: paise,
        merchant,
        categoryId: cats.some((c) => c.id === categoryId) ? categoryId : cats[0]?.id,
        accountId: accountId || null,
        occurredAt: fromLocalInput(when, settings.tzOffsetMin),
      });
      toast("Entry written");
      setAmount("");
      setMerchant("");
      close();
      await refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={addOpen} onClose={close} title="Write an entry">
      <div className="form">
        <div className="segmented">
          <button className={kind === "expense" ? "is-on" : undefined} onClick={() => setKind("expense")}>
            Money out
          </button>
          <button className={kind === "income" ? "is-on" : undefined} onClick={() => setKind("income")}>
            Money in
          </button>
        </div>

        <label className="field field--hero">
          <span className="field__label">Amount</span>
          <span className="field__money field__money--hero">
            <span>₹</span>
            <input inputMode="decimal" autoFocus placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </span>
        </label>

        <label className="field">
          <span className="field__label">{kind === "expense" ? "Paid to" : "Received from"}</span>
          <input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder={kind === "expense" ? "e.g. Milk, auto fare" : "e.g. Rent share"} />
        </label>

        <fieldset className="field">
          <legend className="field__label">Filed under</legend>
          <CategoryPicker kind={kind === "expense" ? "expense" : "income"} value={categoryId} onPick={setCategoryId} />
        </fieldset>

        <div className="field-pair">
          <label className="field">
            <span className="field__label">Account</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">None (cash)</option>
              {accounts
                .filter((a) => !a.archived)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.last4 ? ` ••${a.last4}` : ""}
                  </option>
                ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">When</span>
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
        </div>

        <button className="btn btn--primary btn--wide" disabled={!paise || busy} onClick={save}>
          Write it in
        </button>
        <button
          className="btn btn--ghost btn--wide"
          onClick={() => {
            close();
            go("paste");
          }}
        >
          <Icon name="paste" size={18} /> Paste SMS instead
        </button>
      </div>
    </Sheet>
  );
}
