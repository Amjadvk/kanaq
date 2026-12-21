import { useState } from "react";
import type { ParsedSms } from "../../shared/parser";
import type { IngestResult } from "../../shared/types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { plural, rupees } from "../lib/format";
import { go } from "../lib/route";
import { useStore } from "../lib/store";

interface Preview {
  text: string;
  parsed: ParsedSms;
  guess: { kind: string; categoryId: string } | null;
}

export function Paste() {
  const { categoryById, refresh, toast } = useStore();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<IngestResult[] | null>(null);

  const read = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ results: Preview[] }>("/api/sms/preview", { text });
      setPreview(r.results);
      setDone(null);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ results: IngestResult[] }>("/api/sms/paste", { text });
      setDone(r.results);
      setPreview(null);
      setText("");
      await refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const txCount = preview?.filter((p) => p.parsed.class === "transaction").length ?? 0;

  return (
    <div className="paste">
      <p className="capture__intro">
        Copy bank SMS from Messages and paste them here, one after another. Leave a blank line between messages. KanaQ shows what it read before anything is saved.
      </p>
      <label className="field">
        <span className="field__label">Messages</span>
        <textarea
          className="input textarea"
          rows={8}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPreview(null);
          }}
          placeholder={"Rs 250.00 debited via UPI on 01-10-2026 to VPA swiggy@axb … - Federal Bank\n\nSpent Rs.1,299 On HDFC Bank Card 9087 At AMAZON …"}
        />
      </label>
      <div className="row-actions">
        <button className="btn btn--primary" disabled={!text.trim() || busy} onClick={read}>
          Read them
        </button>
        {preview && txCount > 0 && (
          <button className="btn btn--primary" disabled={busy} onClick={save}>
            Save {plural(txCount, "entry", "entries")}
          </button>
        )}
      </div>

      {preview && (
        <ol className="readout">
          {preview.map((p, i) => (
            <li key={i} className={`readout__item is-${p.parsed.class}${p.parsed.issues.length ? " is-doubt" : ""}`}>
              <p className="readout__sms">{p.text}</p>
              {p.parsed.class === "transaction" ? (
                <dl className="readout__fields">
                  <div>
                    <dt>Amount</dt>
                    <dd>
                      {p.parsed.amount ? rupees(p.parsed.amount, { decimals: true }) : "—"} {p.parsed.direction === "credit" ? "Cr" : p.parsed.direction === "debit" ? "Dr" : "?"}
                    </dd>
                  </div>
                  <div>
                    <dt>Account</dt>
                    <dd>
                      {p.parsed.institution ?? "Unknown bank"}
                      {p.parsed.last4 ? ` ••${p.parsed.last4}` : ""} {p.parsed.accountKind === "card" ? "card" : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>To / from</dt>
                    <dd>{p.parsed.merchant ?? p.parsed.counterparty ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Filed under</dt>
                    <dd>{p.guess ? (categoryById.get(p.guess.categoryId)?.name ?? p.guess.categoryId) : "—"}</dd>
                  </div>
                  {p.parsed.balance !== undefined && (
                    <div>
                      <dt>Balance</dt>
                      <dd>{rupees(p.parsed.balance)}</dd>
                    </div>
                  )}
                  {p.parsed.issues.length > 0 && <p className="readout__issue">{p.parsed.issues.join(" · ")}</p>}
                </dl>
              ) : (
                <p className="readout__skip">Skipped: {p.parsed.reason ?? "not a transaction"}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {done && (
        <div className="status-slip is-live" role="status">
          <Icon name="check" size={20} />
          <div>
            <p className="status-slip__title">
              {plural(done.filter((d) => d.status === "saved").length, "entry", "entries")} written in
            </p>
            <p className="status-slip__note">
              {[
                done.filter((d) => d.status === "duplicate").length && `${done.filter((d) => d.status === "duplicate").length} already there`,
                done.filter((d) => d.status === "review").length && `${done.filter((d) => d.status === "review").length} to check`,
                done.filter((d) => d.status === "ignored").length && `${done.filter((d) => d.status === "ignored").length} skipped`,
              ]
                .filter(Boolean)
                .join(" · ") || "All read cleanly."}
            </p>
            <button className="link" onClick={() => go("ledger")}>
              Open the ledger
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
