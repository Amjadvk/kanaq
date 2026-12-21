import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Account, Transaction, TransactionDetail, TxKind } from "../../shared/types";
import { api, type ApiError } from "../api";
import { CategoryPicker } from "../components/CategoryPicker";
import { entryTitle } from "../components/LedgerList";
import { LedgerFigure } from "../components/Money";
import { Sheet } from "../components/Sheet";
import { fromLocalInput, localDate, toLocalInput } from "../lib/format";
import { useStore } from "../lib/store";

const KIND_LABEL: Array<[TxKind, string]> = [
  ["expense", "Spend"],
  ["income", "Income"],
  ["refund", "Refund"],
  ["transfer", "Transfer"],
];

export function TxSheet() {
  const { openTxId, openTx, accounts, settings, patchLocal, removeLocal, refresh, toast } = useStore();
  const [t, setT] = useState<TransactionDetail | null>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const [always, setAlways] = useState(true);
  const [merchant, setMerchant] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!openTxId) return;
    setT(null);
    setSaved("idle");
    api
      .get<{ transaction: TransactionDetail }>(`/api/transactions/${openTxId}`)
      .then((r) => {
        setT(r.transaction);
        setMerchant(r.transaction.merchant ?? "");
        setNote(r.transaction.note ?? "");
        setAlways(!!r.transaction.merchantKey);
      })
      .catch((e) => {
        toast((e as ApiError).status === 404 ? "That entry is no longer in the ledger" : (e as Error).message);
        openTx(null);
        refresh().catch(() => {});
      });
  }, [openTxId, toast, openTx, refresh]);

  const close = () => openTx(null);

  const patch = async (body: Record<string, unknown>, message?: string) => {
    if (!t) return;
    setSaved("saving");
    try {
      const r = await api.patch<{ transaction: Transaction; applied: number }>(`/api/transactions/${t.id}`, body);
      setT((cur) => (cur ? { ...cur, ...r.transaction } : cur));
      patchLocal(r.transaction);
      setSaved("saved");
      if (r.applied > 0) {
        toast(`Also re-filed ${r.applied} earlier ${r.applied === 1 ? "entry" : "entries"} from ${entryTitle(r.transaction)}`);
        refresh().catch(() => {});
      } else if (message) toast(message);
      if (body.kind || body.excluded !== undefined || body.accountId !== undefined || body.amount) refresh().catch(() => {});
    } catch (e) {
      setSaved("idle");
      toast((e as Error).message);
    }
  };

  const remove = async () => {
    if (!t) return;
    await api.del(`/api/transactions/${t.id}`);
    removeLocal(t.id);
    close();
    const id = t.id;
    toast("Entry struck out", {
      label: "Undo",
      run: () => {
        api.post(`/api/trash/${id}/restore`).then(() => refresh()).catch(() => toast("Couldn't restore it; find it under Settings → Deleted entries"));
      },
    });
    refresh().catch(() => {});
  };

  const when = t ? localDate(t.occurredAt, settings.tzOffsetMin) : null;

  return (
    <Sheet
      open={!!openTxId}
      onClose={close}
      title={t ? entryTitle(t) : "Entry"}
      aside={<span className={`save-state is-${saved}`}>{saved === "saving" ? "Saving…" : saved === "saved" ? "Saved" : ""}</span>}
    >
      {!t ? (
        <div className="skel skel--sheet" aria-busy="true" />
      ) : (
        <div className="form">
          <div className="tx-head">
            <LedgerFigure amount={t.amount} direction={t.direction} struck={t.kind === "transfer" || t.excluded} />
            <p className="tx-head__when">
              {when!.weekday} {when!.day} {when!.month} {when!.year}, {when!.time}
              {t.channel && t.channel !== "other" ? ` · ${t.channel.toUpperCase()}` : ""}
            </p>
            {t.needsReview && <p className="tx-head__flag">KanaQ wasn't sure about this one. Check the account and category, then any change marks it right.</p>}
          </div>

          <label className="field">
            <span className="field__label">{t.direction === "debit" ? "Paid to" : "Received from"}</span>
            <input
              value={merchant}
              placeholder={t.counterparty ?? "Name"}
              onChange={(e) => setMerchant(e.target.value)}
              onBlur={() => merchant !== (t.merchant ?? "") && patch({ merchant })}
            />
            {t.counterparty && t.counterparty !== merchant && <span className="field__hint">{t.counterparty}</span>}
          </label>

          <fieldset className="field">
            <legend className="field__label">What it was</legend>
            <div className="segmented segmented--small">
              {KIND_LABEL.filter(([k]) => (t.direction === "debit" ? k !== "income" && k !== "refund" : k !== "expense")).map(([k, label]) => (
                <button key={k} className={t.kind === k ? "is-on" : undefined} onClick={() => t.kind !== k && patch({ kind: k, categoryId: defaultCategory(k) })}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend className="field__label">Filed under</legend>
            <CategoryPicker
              kind={t.kind === "expense" ? "expense" : t.kind === "transfer" ? "transfer" : "income"}
              value={t.categoryId}
              onPick={(id) => patch({ categoryId: id, applyToMerchant: always && !!t.merchantKey, merchant: merchant || undefined })}
            />
            {t.merchantKey && (
              <label className="check">
                <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} />
                <span>
                  Always file <b>{merchant || entryTitle(t)}</b> this way
                </span>
              </label>
            )}
          </fieldset>

          <label className="field">
            <span className="field__label">Account</span>
            <select value={t.accountId ?? ""} onChange={(e) => patch({ accountId: e.target.value || null })}>
              <option value="">No account</option>
              {accounts.map((a: Account) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.last4 ? ` ••${a.last4}` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">When</span>
            <input
              type="datetime-local"
              defaultValue={toLocalInput(t.occurredAt, settings.tzOffsetMin)}
              onBlur={(e) => e.target.value && patch({ occurredAt: fromLocalInput(e.target.value, settings.tzOffsetMin) })}
            />
          </label>

          <label className="field">
            <span className="field__label">Note</span>
            <input value={note} placeholder="Add a note" onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (t.note ?? "") && patch({ note })} />
          </label>

          <label className="check check--row">
            <input type="checkbox" checked={t.excluded} onChange={(e) => patch({ excluded: e.target.checked }, e.target.checked ? "Left out of totals" : "Counted again")} />
            <span>Leave out of totals</span>
          </label>

          {t.smsBody && (
            <figure className="sms-figure">
              <figcaption>Written from this SMS</figcaption>
              <blockquote className="sms-slip">
                <p>{t.smsBody}</p>
                {t.reference && <footer>Ref {t.reference}</footer>}
              </blockquote>
            </figure>
          )}

          <div className="sheet__foot sheet__foot--danger">
            <HoldToStrike onConfirm={remove} />
          </div>
        </div>
      )}
    </Sheet>
  );
}

function defaultCategory(kind: TxKind) {
  return kind === "income" ? "received" : kind === "refund" ? "refund" : kind === "transfer" ? "self" : "other";
}

/** Delete by holding: a line strikes through the label as you hold; letting go early cancels. */
function HoldToStrike({ onConfirm }: { onConfirm: () => void }) {
  const progress = useMotionValue(0);
  const reduce = useReducedMotion();
  const ctl = useRef<ReturnType<typeof animate> | null>(null);
  const [holding, setHolding] = useState(false);

  const start = () => {
    setHolding(true);
    ctl.current?.stop();
    ctl.current = animate(progress, 1, {
      duration: reduce ? 0.6 : 1.1,
      ease: "linear",
      onComplete: () => {
        setHolding(false);
        onConfirm();
      },
    });
  };
  const cancel = () => {
    if (progress.get() >= 1) return;
    setHolding(false);
    ctl.current?.stop();
    ctl.current = animate(progress, 0, { duration: 0.25 });
  };

  return (
    <button
      className={`strike-btn${holding ? " is-holding" : ""}`}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !e.repeat && start()}
      onKeyUp={(e) => (e.key === "Enter" || e.key === " ") && cancel()}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Hold to delete this entry"
    >
      <span className="strike-btn__label">{holding ? "Keep holding…" : "Hold to strike out"}</span>
      <motion.span className="strike-btn__line" style={{ scaleX: progress }} aria-hidden="true" />
    </button>
  );
}
