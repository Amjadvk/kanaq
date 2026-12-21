const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,04,322 — Indian grouping. `paise` may be negative. */
export function rupees(paise: number, opts: { decimals?: boolean; sign?: boolean } = {}): string {
  const neg = paise < 0;
  const abs = Math.abs(paise) / 100;
  const body = opts.decimals ? inr2.format(abs) : inr0.format(Math.round(abs));
  const sign = neg ? "−" : opts.sign && paise > 0 ? "+" : "";
  return `${sign}₹${body}`;
}

/** Ledger figure without the currency sign: 1,04,322.50 */
export function figure(paise: number): string {
  return inr2.format(Math.abs(paise) / 100);
}

/** ₹52K · ₹1.04L · ₹2.1Cr */
export function compact(paise: number): string {
  const r = Math.abs(paise) / 100;
  const sign = paise < 0 ? "−" : "";
  if (r >= 1e7) return `${sign}₹${trim(r / 1e7)}Cr`;
  if (r >= 1e5) return `${sign}₹${trim(r / 1e5)}L`;
  if (r >= 1e3) return `${sign}₹${trim(r / 1e3)}K`;
  return `${sign}₹${Math.round(r)}`;
}

function trim(n: number): string {
  return n >= 100 ? String(Math.round(n)) : n >= 10 ? n.toFixed(1).replace(/\.0$/, "") : n.toFixed(2).replace(/\.?0+$/, "");
}

/** Parse "1,250.50" / "1250" into paise. */
export function toPaise(input: string): number | null {
  const clean = input.replace(/[₹,\s]/g, "");
  if (!clean || !/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function localDate(iso: string, tz: number) {
  const d = new Date(new Date(iso).getTime() + tz * 60_000);
  return {
    day: d.getUTCDate(),
    weekday: WD[d.getUTCDay()],
    month: MON[d.getUTCMonth()],
    year: d.getUTCFullYear(),
    time: `${String(d.getUTCHours() % 12 || 12)}:${String(d.getUTCMinutes()).padStart(2, "0")} ${d.getUTCHours() < 12 ? "am" : "pm"}`,
  };
}

export function relativeTime(iso: string | null): string {
  if (!iso) return "never";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86_400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** Local "YYYY-MM-DDTHH:mm" for <input type="datetime-local">. */
export function toLocalInput(iso: string, tz: number): string {
  return new Date(new Date(iso).getTime() + tz * 60_000).toISOString().slice(0, 16);
}

export function fromLocalInput(value: string, tz: number): string {
  return new Date(new Date(`${value}:00Z`).getTime() - tz * 60_000).toISOString();
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

const KEEP_CAPS = new Set(["KSEB", "HPCL", "BPCL", "IOCL", "IRCTC", "IKEA", "PVR", "KFC", "UPI", "ATM", "LIC", "ICICI", "HDFC", "SBI", "BSNL", "KSRTC", "KMRL", "IDFC", "AU", "BBPS", "DTH", "EMI", "NEFT", "IMPS", "RTGS", "MRF", "ACT", "HP", "BP", "TV", "DMART", "AJIO", "CRED", "UK", "USA", "II", "III"]);

/** "AMAZON PAY INDIA" → "Amazon Pay India"; keeps known acronyms and anything already mixed-case. */
export function displayName(name: string): string {
  if (/[a-z]/.test(name) || !/[A-Z]{3,}/.test(name)) return name;
  return name
    .split(/(\s+|[-/&.])/)
    .map((w) => (KEEP_CAPS.has(w) || !/^[A-Z']+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join("");
}
