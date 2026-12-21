import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { relativeTime } from "../lib/format";
import { useStore } from "../lib/store";

interface ShortcutInfo {
  endpoint: string;
  token: string;
  lastPingAt: string | null;
  /** "status|message" of the last message the phone sent. */
  lastPingResult: string | null;
  /** A shortcut with this key already inside is ready to download. */
  personalFile: boolean;
}

const KEYWORDS = ["debited", "credited", "spent"];

export function Capture() {
  const { toast, refresh } = useStore();
  const [info, setInfo] = useState<ShortcutInfo | null>(null);
  const [reveal, setReveal] = useState(false);
  const firstPing = useRef<string | null | undefined>(undefined);
  const [justArrived, setJustArrived] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await api.get<ShortcutInfo>("/api/shortcut");
        if (!alive) return;
        if (firstPing.current === undefined) firstPing.current = r.lastPingAt;
        else if (r.lastPingAt && r.lastPingAt !== firstPing.current) {
          setJustArrived(true);
          firstPing.current = r.lastPingAt;
          refresh().catch(() => {});
        }
        setInfo(r);
      } catch {
        /* the next poll retries */
      }
    };
    load();
    // Watch for the first message from the phone while this page is open.
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [refresh]);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied`);
    } catch {
      toast("Couldn't copy. Press and hold to select it instead.");
    }
  };

  const rotate = async () => {
    if (!confirm("Issue a new key? Your existing Shortcut automations stop working until you paste the new one into each.")) return;
    const r = await api.post<{ token: string }>("/api/shortcut/rotate");
    setInfo((i) => (i ? { ...i, token: r.token } : i));
    toast("New key issued");
  };

  if (!info) return <div className="capture is-loading" aria-busy="true" />;

  const bearer = `Bearer ${info.token}`;
  const masked = `Bearer ${info.token.slice(0, 4)}${"•".repeat(16)}${info.token.slice(-3)}`;

  return (
    <div className="capture">
      <div className={`status-slip${info.lastPingAt ? " is-live" : ""}${justArrived ? " is-fresh" : ""}`} role="status" aria-live="polite">
        <Icon name={info.lastPingAt ? "check" : "phone"} size={20} />
        <div>
          <p className="status-slip__title">{justArrived ? "Your phone just wrote an entry" : info.lastPingAt ? "Your iPhone is connected" : "Waiting for your iPhone"}</p>
          <p className="status-slip__note">
            {info.lastPingAt ? `Last message ${relativeTime(info.lastPingAt)}` : "Follow the steps below. This page updates as soon as the first SMS arrives."}
            {info.lastPingResult && ` · ${describeResult(info.lastPingResult)}`}
          </p>
        </div>
      </div>

      <p className="capture__intro">
        iOS doesn't let any app read your SMS, so a small shortcut on your iPhone hands each bank message to KanaQ. Two parts, once.
      </p>

      <ol className="steps">
        <li>
          <h3>Add the KanaQ shortcut</h3>
          {info.personalFile ? (
            <>
              <p>
                Tap the button on your iPhone, open the download and tap <b>Add Shortcut</b>. Your key and address are already inside; there is nothing to fill in.
              </p>
              <div className="row-actions">
                <a className="btn btn--primary" href="/api/shortcut/file" download="KanaQ.shortcut">
                  <Icon name="download" size={18} /> Add to Shortcuts
                </a>
              </div>
            </>
          ) : (
            <>
              <p>
                Tap the button on your iPhone, open the download and tap <b>Add Shortcut</b>. Then open the shortcut and replace <Kbd>PASTE-YOUR-KANAQ-KEY-HERE</Kbd> in the first
                Text box with your key. It is copied as you tap.
              </p>
              <div className="row-actions">
                <a className="btn btn--primary" href="/KanaQ.shortcut" download="KanaQ.shortcut" onClick={() => copy(info.token, "Key")}>
                  <Icon name="download" size={18} /> Add to Shortcuts
                </a>
              </div>
            </>
          )}
          <p className="field__hint">Already have a working KanaQ shortcut? Skip to the next step; you don't need it twice.</p>
        </li>
        <li>
          <h3>Make it run on every bank SMS</h3>
          <p>
            Open the <b>KanaQ</b> shortcut, pull up the <b>Search</b> panel at the bottom and add the trigger <b>When I receive a message</b>. Tap <b>Sender</b> and change it to{" "}
            <b>Message</b>, set <b>is</b> to <b>contains</b>, and type <Kbd>debited</Kbd>. Tap the arrow next to <b>where</b>: keep <b>Automation</b> on and turn{" "}
            <b>Confirm Before Run</b> off. Add one trigger like this for each word (filters inside one trigger must all match, so use separate triggers):
          </p>
          <div className="kw">
            {KEYWORDS.map((k) => (
              <button key={k} className="chip" onClick={() => copy(k, `“${k}”`)}>
                {k} <Icon name="copy" size={14} />
              </button>
            ))}
          </div>
          <p className="field__hint">
            On iOS 26 or earlier: <b>Automation</b> tab → <b>+</b> → <b>Message</b> → Message Contains <Kbd>debited</Kbd> → <b>Run Immediately</b> → <b>Next</b> → pick <b>KanaQ</b>,
            once per word.
          </p>
          <p className="field__hint">
            If a bank's SMS never shows up, add a trigger for a word it always uses (some banks write <b>DEBITED</b> in capitals). Personal messages that happen to contain these words are
            read and thrown away; KanaQ only keeps bank transactions and never stores OTPs.
          </p>
        </li>
        <li>
          <h3>Test the connection</h3>
          <p>
            Open the <b>KanaQ</b> shortcut and tap <b>▶</b>. Nothing is sent but a check-in, and this page turns green. After that, every bank SMS with your words is written in by
            itself. The shortcut never reads your clipboard or any other message.
          </p>
        </li>
      </ol>

      <details className="manual">
        <summary>Set it up by hand instead</summary>
        <ol className="steps">
          <li>
            <h3>Start an automation</h3>
            <p>
              Open <b>Shortcuts</b> → <b>Automation</b> → <b>+</b> → <b>Message</b>. Tap <b>Message Contains</b>, type <Kbd>debited</Kbd>, choose <b>Run Immediately</b>, then{" "}
              <b>Next</b> → <b>New Blank Automation</b>.
            </p>
          </li>
          <li>
            <h3>Send it to KanaQ</h3>
            <p>
              Add the action <b>Get Contents of URL</b> and paste this address:
            </p>
            <CopyField value={info.endpoint} onCopy={() => copy(info.endpoint, "Address")} />
          </li>
          <li>
            <h3>Add your key</h3>
            <p>
              Tap <b>›</b> to show more. Set <b>Method</b> to <b>POST</b>. Under <b>Headers</b>, add <Kbd>Authorization</Kbd> with this value:
            </p>
            <CopyField
              value={reveal ? bearer : masked}
              onCopy={() => copy(bearer, "Key")}
              extra={
                <button className="icon-btn icon-btn--small" onClick={() => setReveal((r) => !r)} aria-label={reveal ? "Hide key" : "Show key"}>
                  <Icon name="eye" size={18} />
                </button>
              }
            />
          </li>
          <li>
            <h3>Attach the message</h3>
            <p>
              Set <b>Request Body</b> to <b>JSON</b>. Add a <b>Text</b> field named <Kbd>text</Kbd> and choose <b>Shortcut Input</b> as its value. Tap <b>Done</b>, and repeat for each
              word above.
            </p>
          </li>
        </ol>
      </details>

      <button className="btn btn--ghost btn--wide" onClick={rotate}>
        <Icon name="refresh" size={18} /> Issue a new key
      </button>
    </div>
  );
}

function describeResult(raw: string): string {
  const [status, message] = raw.split("|");
  if (status === "saved") return `written in: ${message}`;
  if (status === "duplicate") return "already in the ledger";
  if (status === "review") return "saved to To check";
  if (message === "Empty message") return "it arrived empty (a check-in, or the trigger didn't pass the SMS)";
  return `skipped: ${message?.toLowerCase() ?? "not a transaction"}`;
}

function Kbd({ children }: { children: string }) {
  return <code className="kbd">{children}</code>;
}

function CopyField({ value, onCopy, extra }: { value: string; onCopy: () => void; extra?: React.ReactNode }) {
  return (
    <div className="copyfield">
      <code>{value}</code>
      {extra}
      <button className="icon-btn icon-btn--small" onClick={onCopy} aria-label="Copy">
        <Icon name="copy" size={18} />
      </button>
    </div>
  );
}
