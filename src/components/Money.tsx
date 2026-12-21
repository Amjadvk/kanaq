import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { figure, rupees } from "../lib/format";

/** A total that rolls to its new value instead of jumping. */
export function RollingAmount({ value, className }: { value: number; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setShown(Math.round(v)),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce]);

  return (
    <span className={className} aria-label={rupees(value)}>
      <span className="rupee">₹</span>
      {rupees(shown).replace(/^[−+]?₹/, "")}
    </span>
  );
}

/** A ledger column figure: 1,250.00 Dr */
export function LedgerFigure({ amount, direction, struck }: { amount: number; direction: "debit" | "credit"; struck?: boolean }) {
  return (
    <span className={`ledger-figure${struck ? " is-struck" : ""}`}>
      <span className="ledger-figure__num">{figure(amount)}</span>
      <span className="ledger-figure__side" aria-label={direction === "debit" ? "debit" : "credit"}>
        {direction === "debit" ? "Dr" : "Cr"}
      </span>
    </span>
  );
}
