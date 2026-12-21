export type PeriodType = "month" | "week";

export interface PeriodSettings {
  periodType: PeriodType;
  cycleStartDay: number; // 1-28, monthly cycles
  weekStart: 0 | 1; // 0 = Sunday, 1 = Monday
  tzOffsetMin: number; // minutes east of UTC; 330 for IST
}

export interface Period {
  start: string; // UTC ISO, inclusive
  end: string; // UTC ISO, exclusive
  title: string; // "October 2026"
  range: string; // "1 Oct – 31 Oct"
  days: number;
  custom?: boolean;
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY = 86_400_000;

/** Local calendar parts of an instant, in the owner's timezone. */
export function localParts(iso: string | number | Date, tzOffsetMin: number) {
  const t = new Date(iso).getTime() + tzOffsetMin * 60_000;
  const d = new Date(t);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
}

/** UTC instant for a local wall-clock time. Month may overflow (13 → next January). */
export function fromLocal(y: number, m: number, d: number, tzOffsetMin: number, hh = 0, mm = 0, ss = 0): Date {
  return new Date(Date.UTC(y, m - 1, d, hh, mm, ss) - tzOffsetMin * 60_000);
}

export function localDayKey(iso: string | number | Date, tzOffsetMin: number): string {
  const p = localParts(iso, tzOffsetMin);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

function fmtDay(date: Date, tz: number): string {
  const p = localParts(date, tz);
  return `${p.d} ${MONTH[p.m - 1]}`;
}

function build(start: Date, end: Date, s: PeriodSettings, title: string): Period {
  const lastDay = new Date(end.getTime() - 1);
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    title,
    range: `${fmtDay(start, s.tzOffsetMin)} – ${fmtDay(lastDay, s.tzOffsetMin)}`,
    days: Math.round((end.getTime() - start.getTime()) / DAY),
  };
}

export function periodContaining(instant: string | number | Date, s: PeriodSettings): Period {
  const tz = s.tzOffsetMin;
  const p = localParts(instant, tz);
  if (s.periodType === "week") {
    const back = (p.wd - s.weekStart + 7) % 7;
    const start = fromLocal(p.y, p.m, p.d - back, tz);
    const end = fromLocal(p.y, p.m, p.d - back + 7, tz);
    return build(start, end, s, `Week of ${fmtDay(start, tz)}`);
  }
  const day = Math.min(Math.max(Math.round(s.cycleStartDay) || 1, 1), 28);
  let y = p.y;
  let m = p.m;
  if (p.d < day) {
    m -= 1;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
  }
  const start = fromLocal(y, m, day, tz);
  const end = fromLocal(y, m + 1, day, tz);
  // A cycle is named for the month holding most of its days.
  const mid = localParts(new Date((start.getTime() + end.getTime()) / 2), tz);
  return build(start, end, s, `${MONTH_LONG[mid.m - 1]} ${mid.y}`);
}

export function shiftPeriod(period: Period, delta: number, s: PeriodSettings): Period {
  if (period.custom) {
    const len = new Date(period.end).getTime() - new Date(period.start).getTime();
    const start = new Date(new Date(period.start).getTime() + delta * len);
    return customPeriod(start, new Date(start.getTime() + len), s);
  }
  if (delta === 0) return period;
  const anchor = delta > 0 ? new Date(new Date(period.end).getTime() + DAY / 2) : new Date(new Date(period.start).getTime() - DAY / 2);
  const next = periodContaining(anchor, s);
  return shiftPeriod(next, delta > 0 ? delta - 1 : delta + 1, s);
}

/** A custom range covering whole local days, `to` inclusive. */
export function customPeriod(from: Date, toExclusive: Date, s: PeriodSettings): Period {
  const p = build(from, toExclusive, s, "");
  return { ...p, title: p.range, custom: true };
}

export function customFromDayKeys(fromKey: string, toKey: string, s: PeriodSettings): Period {
  const [fy, fm, fd] = fromKey.split("-").map(Number);
  const [ty, tm, td] = toKey.split("-").map(Number);
  return customPeriod(fromLocal(fy, fm, fd, s.tzOffsetMin), fromLocal(ty, tm, td + 1, s.tzOffsetMin), s);
}

export function previousComparable(period: Period, s: PeriodSettings): Period {
  return shiftPeriod(period, -1, s);
}
