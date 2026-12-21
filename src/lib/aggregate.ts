import { localDayKey, type Period } from "../../shared/period";
import type { Transaction } from "../../shared/types";

export interface DayTotals {
  key: string;
  out: number;
  in: number;
  count: number;
}

export interface Summary {
  spent: number; // spending net of refunds
  gross: number;
  refunds: number;
  income: number;
  transfers: number;
  net: number; // income − spent
  count: number;
  byCategory: Array<{ id: string; amount: number; count: number }>;
  days: DayTotals[];
}

const counts = (t: Transaction) => !t.excluded;

export function summarize(txs: Transaction[], period: Period, tz: number): Summary {
  let gross = 0;
  let refunds = 0;
  let income = 0;
  let transfers = 0;
  let count = 0;
  const cats = new Map<string, { amount: number; count: number }>();
  const days = new Map<string, DayTotals>();

  // Every local day in the period, so quiet days still take their place on the chart.
  const DAY = 86_400_000;
  for (let t = new Date(period.start).getTime(); t < new Date(period.end).getTime(); t += DAY) {
    const key = localDayKey(t + 60_000, tz);
    days.set(key, { key, out: 0, in: 0, count: 0 });
  }

  for (const t of txs) {
    if (!counts(t)) continue;
    count++;
    const key = localDayKey(t.occurredAt, tz);
    const day = days.get(key);
    if (t.kind === "expense") {
      gross += t.amount;
      const id = t.categoryId ?? "other";
      const c = cats.get(id) ?? { amount: 0, count: 0 };
      c.amount += t.amount;
      c.count++;
      cats.set(id, c);
      if (day) {
        day.out += t.amount;
        day.count++;
      }
    } else if (t.kind === "refund") {
      refunds += t.amount;
      if (day) day.in += t.amount;
    } else if (t.kind === "income") {
      income += t.amount;
      if (day) {
        day.in += t.amount;
        day.count++;
      }
    } else {
      transfers += t.amount;
    }
  }

  const spent = gross - refunds;
  return {
    spent,
    gross,
    refunds,
    income,
    transfers,
    net: income - spent,
    count,
    byCategory: [...cats.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.amount - a.amount),
    days: [...days.values()],
  };
}

export function groupByDay(txs: Transaction[], tz: number): Array<{ key: string; items: Transaction[] }> {
  const out: Array<{ key: string; items: Transaction[] }> = [];
  for (const t of txs) {
    const key = localDayKey(t.occurredAt, tz);
    const last = out[out.length - 1];
    if (last && last.key === key) last.items.push(t);
    else out.push({ key, items: [t] });
  }
  return out;
}
