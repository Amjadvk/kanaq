import { motion, useAnimationControls } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "./Icon";

interface Props {
  onComplete: (code: string) => Promise<string | null>; // returns an error message or null
  label: string;
  busy?: boolean;
}

/** Six ruled boxes, like the amount boxes on a cheque, with a keypad. */
export function Passcode({ onComplete, label }: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const shake = useAnimationControls();

  const submit = useCallback(
    async (value: string) => {
      setWorking(true);
      const err = await onComplete(value);
      setWorking(false);
      setCode("");
      if (err) {
        setError(err);
        shake.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.42 } });
      }
    },
    [onComplete, shake],
  );

  useEffect(() => {
    if (code.length === 6 && !working) void submit(code);
  }, [code, submit, working]);

  const press = useCallback(
    (d: string) => {
      if (working) return;
      setError(null);
      setCode((c) => (c.length >= 6 ? c : c + d));
    },
    [working],
  );

  const back = useCallback(() => !working && setCode((c) => c.slice(0, -1)), [working]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back]);

  return (
    <div className="passcode">
      <p className="passcode__label" id="passcode-label">
        {label}
      </p>
      <motion.div className="passcode__boxes" animate={shake} role="status" aria-labelledby="passcode-label" aria-live="polite">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`passcode__box${i < code.length ? " is-filled" : ""}${i === code.length ? " is-next" : ""}`}>
            {i < code.length && <motion.span className="passcode__dot" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} />}
          </span>
        ))}
      </motion.div>
      <p className="passcode__error" role="alert">
        {error ?? (working ? "Checking…" : " ")}
      </p>
      <div className="keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} className="keypad__key" onClick={() => press(d)} disabled={working}>
            {d}
          </button>
        ))}
        <span />
        <button className="keypad__key" onClick={() => press("0")} disabled={working}>
          0
        </button>
        <button className="keypad__key keypad__key--quiet" onClick={back} aria-label="Delete last digit" disabled={working || !code}>
          <Icon name="left" />
        </button>
      </div>
    </div>
  );
}
