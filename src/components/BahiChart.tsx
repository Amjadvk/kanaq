import { motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DayTotals } from "../lib/aggregate";
import { compact, plural, rupees } from "../lib/format";

const UP = 54; // room above the spine for credits
const DOWN = 104; // room below for debits
const TOP_PAD = 18;
const AXIS = 20; // 18 + 54 + 104 + 20 = 196, seven ruled lines

/** Credits rise above the date spine, debits fall below; one scale for both sides. */
export function BahiChart({ days, todayKey, onPick }: { days: DayTotals[]; todayKey: string; onPick?: (key: string) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState<number | null>(null);
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => setActive(null), [days]);

  const geo = useMemo(() => {
    const n = days.length || 1;
    const slot = width / n;
    const bar = Math.max(3, Math.min(14, slot - 2));
    const maxOut = Math.max(0, ...days.map((d) => d.out));
    const maxIn = Math.max(0, ...days.map((d) => d.in));
    const k = maxOut > 0 ? DOWN / maxOut : maxIn > 0 ? UP / maxIn : 0;
    const spine = TOP_PAD + UP;
    const peak = days.reduce((best, d, i) => (d.out > (days[best]?.out ?? 0) ? i : best), 0);
    const todayIdx = days.findIndex((d) => d.key === todayKey);
    return { n, slot, bar, k, spine, peak, maxOut, todayIdx };
  }, [days, width, todayKey]);

  const height = TOP_PAD + UP + DOWN + AXIS;
  const radius = geo.bar >= 8 ? 4 : 2;

  const colPath = (x: number, h: number, up: boolean) => {
    if (h <= 0) return "";
    const r = Math.min(radius, h, geo.bar / 2);
    const y0 = geo.spine + (up ? -1 : 1);
    const dir = up ? -1 : 1;
    const end = y0 + dir * h;
    // Square at the spine, rounded at the data end.
    return `M${x},${y0} V${end - dir * r} Q${x},${end} ${x + r},${end} H${x + geo.bar - r} Q${x + geo.bar},${end} ${x + geo.bar},${end - dir * r} V${y0} Z`;
  };

  const tip = active !== null ? days[active] : null;
  const tipLeft = active !== null ? Math.min(Math.max(active * geo.slot + geo.slot / 2, 84), width - 84) : 0;
  const [, , dd] = (tip?.key ?? "--").split("-");

  const label = `Day by day: largest spend ${rupees(days[geo.peak]?.out ?? 0)}.`;

  return (
    <div className="bahi" ref={wrap}>
      <div className="bahi__legend" aria-hidden="true">
        <span className="bahi__key bahi__key--in">In</span>
        <span className="bahi__key bahi__key--out">Out</span>
      </div>
      <svg
        width={width}
        height={height}
        className="bahi__svg"
        role="img"
        aria-label={label}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      >
        {/* spine: solid for days lived, faint for days still ahead */}
        <line x1={0} x2={geo.todayIdx >= 0 ? (geo.todayIdx + 1) * geo.slot : width} y1={geo.spine} y2={geo.spine} className="bahi__spine" />
        {geo.todayIdx >= 0 && <line x1={(geo.todayIdx + 1) * geo.slot} x2={width} y1={geo.spine} y2={geo.spine} className="bahi__spine bahi__spine--ahead" />}

        {days.map((d, i) => {
          const x = i * geo.slot + (geo.slot - geo.bar) / 2;
          const hIn = d.in * geo.k;
          const clipped = hIn > UP;
          const dim = active !== null && active !== i;
          return (
            <g key={d.key} className={dim ? "is-dim" : undefined}>
              {d.in > 0 && (
                <motion.path
                  d={colPath(x, Math.min(hIn, UP), true)}
                  className="bahi__in"
                  initial={reduce ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  style={{ transformOrigin: `0px ${geo.spine}px` }}
                  transition={{ delay: reduce ? 0 : i * 0.012, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              {clipped && (
                <>
                  <path d={`M${x - 1},${TOP_PAD + 9} l${geo.bar + 2},-4 M${x - 1},${TOP_PAD + 13} l${geo.bar + 2},-4`} className="bahi__break" />
                  <text x={x + geo.bar / 2} y={TOP_PAD - 5} className="bahi__label" textAnchor={i > geo.n - 4 ? "end" : i < 3 ? "start" : "middle"}>
                    {compact(d.in)}
                  </text>
                </>
              )}
              {d.out > 0 && (
                <motion.path
                  d={colPath(x, d.out * geo.k, false)}
                  className="bahi__out"
                  initial={reduce ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  style={{ transformOrigin: `0px ${geo.spine}px` }}
                  transition={{ delay: reduce ? 0 : i * 0.012, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              {i === geo.peak && d.out > 0 && active === null && (
                <text
                  x={i > geo.n * 0.75 ? x - 5 : x + geo.bar + 5}
                  y={geo.spine + d.out * geo.k - 1}
                  className="bahi__label"
                  textAnchor={i > geo.n * 0.75 ? "end" : "start"}
                >
                  {compact(d.out)}
                </text>
              )}
              <rect
                x={i * geo.slot}
                y={0}
                width={geo.slot}
                height={height - AXIS}
                fill="transparent"
                onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                onClick={() => {
                  setActive((a) => (a === i ? null : i));
                  onPick?.(d.key);
                }}
              />
            </g>
          );
        })}

        {days.map((d, i) => {
          const day = Number(d.key.slice(8));
          const mid = Math.floor(days.length / 2);
          const nearToday = (j: number) => geo.todayIdx >= 0 && j !== geo.todayIdx && Math.abs(j - geo.todayIdx) * geo.slot < 46;
          const show = (i === 0 || i === days.length - 1 || i === geo.todayIdx || (days.length > 10 && i === mid)) && !nearToday(i);
          if (!show) return null;
          const isToday = i === geo.todayIdx;
          return (
            <text
              key={`l${d.key}`}
              x={i * geo.slot + geo.slot / 2}
              y={height - 6}
              className={`bahi__tick${isToday ? " is-today" : ""}`}
              textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"}
            >
              {isToday ? `Today ${day}` : day}
            </text>
          );
        })}
      </svg>

      {tip && (
        <div className="bahi__tip" style={{ left: tipLeft }} role="status">
          <strong>{Number(dd)}</strong>
          <span>
            Out <b>{rupees(tip.out)}</b>
          </span>
          <span>
            In <b>{rupees(tip.in)}</b>
          </span>
          <em>{tip.count ? plural(tip.count, "entry", "entries") : "No entries"}</em>
        </div>
      )}

      <table className="sr-only">
        <caption>Money in and out by day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Out</th>
            <th>In</th>
          </tr>
        </thead>
        <tbody>
          {days
            .filter((d) => d.in || d.out)
            .map((d) => (
              <tr key={d.key}>
                <td>{d.key}</td>
                <td>{rupees(d.out)}</td>
                <td>{rupees(d.in)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
