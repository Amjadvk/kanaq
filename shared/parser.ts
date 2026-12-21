/**
 * Parses Indian bank / credit-card transaction SMS into a structured record.
 *
 * The parser is deliberately rule-based and transparent: every result carries the
 * reasons it is unsure about, so the app can put doubtful messages in the review
 * queue instead of guessing silently.
 */

export type SmsClass = "transaction" | "otp" | "promo" | "info";
export type Direction = "debit" | "credit";
export type AccountKind = "bank" | "card";
export type Channel = "upi" | "card" | "atm" | "neft" | "imps" | "rtgs" | "netbanking" | "mandate" | "cheque" | "other";

export interface LocalDateTime {
  y: number;
  m: number; // 1-12
  d: number;
  hh?: number;
  mm?: number;
  ss?: number;
}

export interface ParsedSms {
  class: SmsClass;
  /** Why a non-transaction was classified the way it was. */
  reason?: string;
  direction?: Direction;
  amount?: number; // paise
  institution?: string;
  accountKind?: AccountKind;
  cardType?: "credit" | "debit";
  last4?: string;
  merchant?: string;
  counterparty?: string; // VPA / account / payer
  channel?: Channel;
  reference?: string;
  date?: LocalDateTime;
  balance?: number; // paise, available balance after txn (bank)
  availableLimit?: number; // paise, available credit limit after txn (card)
  isCardBillPayment?: boolean; // money moving from a bank to a card, or a card receiving a bill payment
  isRefund?: boolean;
  isAtm?: boolean;
  isSalary?: boolean;
  isInterest?: boolean;
  issues: string[];
}

const INSTITUTIONS: Array<{ name: string; re: RegExp; sender: RegExp }> = [
  { name: "Federal Bank", re: /federal\s*bank|fedbank|fed\s*bank/i, sender: /FEDBNK|FEDBK|FEDFIB|FEDERL/i },
  { name: "Canara Bank", re: /canara/i, sender: /CANBNK|CNRBNK|CANARA/i },
  { name: "HDFC Bank", re: /hdfc/i, sender: /HDFC/i },
  { name: "ICICI Bank", re: /icici/i, sender: /ICICI/i },
  { name: "Yes Bank", re: /\byes\s*bank\b|yes\s*bnk/i, sender: /YESBNK|YESBK|YESBANK/i },
  { name: "Axis Bank", re: /\baxis\b/i, sender: /AXIS/i },
  { name: "IDFC First Bank", re: /idfc/i, sender: /IDFC/i },
  { name: "SBI", re: /\bsbi\b|state bank of india|sbi card/i, sender: /SBI|ATMSBI|CBSSBI/i },
  { name: "Kotak Bank", re: /kotak/i, sender: /KOTAK|KOTAKB/i },
  { name: "IndusInd Bank", re: /indusind/i, sender: /INDUS/i },
  { name: "AU Bank", re: /\bau\s*(small finance\s*)?bank\b/i, sender: /AUBANK/i },
  { name: "Bank of Baroda", re: /bank of baroda|\bbob\b/i, sender: /BOBTXN|BOBSMS/i },
  { name: "PNB", re: /punjab national|\bpnb\b/i, sender: /PNBSMS|PUNBNK/i },
  { name: "Union Bank", re: /union bank/i, sender: /UNIONB/i },
  { name: "South Indian Bank", re: /south indian bank|\bsib\b/i, sender: /SIBSMS|SIBANK/i },
];

const AMOUNT = String.raw`(?:rs\.?|inr|₹|rupees)\s*:?\s*(-?[\d,]+(?:\.\d{1,2})?)`;
const AMOUNT_RE = new RegExp(AMOUNT, "gi");

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

export function toPaise(raw: string): number {
  const n = Number(raw.replace(/,/g, ""));
  return Math.round(n * 100);
}

function normalize(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const OTP_RE = /\b(otp|one[\s-]?time[\s-]?password|verification code|security code)\b\s*(is|:|for|to|-)|\bis (your|the) (otp|one[\s-]?time password|verification code)\b|\buse\b.{0,30}\b(otp|code)\b/i;
const PAST_TXN_RE = /\b(debited|credited|spent|withdrawn|deducted|paid|received|transferred|purchase(d)?|used (for|at)|txn of|transaction of|charged|reversed|refunded|deposited|sent)\b/i;
// Ledger shorthand some banks use: "Acct XXXX0505 Dr. INR 217.00", "INR 500.00 Cr. to A/c", "Rs 100 Dr"
const DR_RE = /(?:\b(?:a\/c|acct|account|ac)\b[^.;]{0,24}?\bDr\b\.?|\bDr\b\.?\s*(?:rs\.?|inr|₹)|(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d{1,2})?\s*Dr\b)/i;
const CR_RE = /(?:\b(?:a\/c|acct|account|ac)\b[^.;]{0,24}?\bCr\b\.?|\bCr\b\.?\s*(?:rs\.?|inr|₹)|(?:rs\.?|inr|₹)\s*[\d,]+(?:\.\d{1,2})?\s*Cr\b)/i;
const ACCOUNT_MENTION_RE = /\b(a\/c|acct|account|card)\b[^.;]{0,20}?[x*]{1,}\d{3,6}|\b(a\/c|acct|account|card)\s*(no\.?)?\s*\d{3,6}\b/i;
const PROMO_RE = /\b(pre-?approved|eligible for|apply now|get up ?to|win\b|offer|exclusive|limited period|instant loan|loan of up ?to|upgrade your card|reward points? (are )?expir|click here|t&c apply|download the app)\b/i;
const DECLINED_RE = /\b(declined|failed|unsuccessful|could not be processed|was not successful|insufficient (funds|balance)|has been blocked)\b/i;
const FUTURE_RE = /\b(will be debited|will be auto[\s-]?debited|is due|due date|payment due|scheduled for|mandate (is )?(created|registered|set up)|has requested money|collect request|requested (rs|inr|₹)|reminder|statement (is )?(generated|ready)|minimum amount due|total amount due)\b/i;

/** Classify a message before trying to extract a transaction. */
export function classify(raw: string): { class: SmsClass; reason?: string } {
  const text = normalize(raw);
  const hasPastTxn = PAST_TXN_RE.test(text) || DR_RE.test(text) || CR_RE.test(text);
  if (OTP_RE.test(text) && !/\b(debited|credited|spent)\b.{0,60}\b(a\/c|account|card)\b/i.test(text)) {
    return { class: "otp", reason: "One-time password" };
  }
  if (DECLINED_RE.test(text) && !/\breversed|refund/i.test(text)) return { class: "info", reason: "Declined or failed transaction" };
  if (FUTURE_RE.test(text) && !/\b(debited|credited|spent|received)\b(?!.{0,20}\bon\b.{0,20}\bdue)/i.test(text.replace(FUTURE_RE, ""))) {
    return { class: "info", reason: "Reminder, request or upcoming debit" };
  }
  if (!new RegExp(AMOUNT, "i").test(text) && !/\b(debited|credited)\s+(by|for|with)\s+[\d,]+/i.test(text)) {
    return { class: hasPastTxn ? "info" : "promo", reason: "No amount" };
  }
  if (!hasPastTxn) {
    if (PROMO_RE.test(text)) return { class: "promo", reason: "No completed transaction" };
    // An amount on one of the owner's accounts in an unfamiliar wording: keep it for review rather than drop it.
    if (ACCOUNT_MENTION_RE.test(text)) return { class: "transaction" };
    return { class: "info", reason: "No completed transaction" };
  }
  if (PROMO_RE.test(text) && !/\b(a\/c|acct|account|card)\b.{0,40}\b(debited|credited|spent|used)\b|\b(debited|credited|spent)\b.{0,60}\b(a\/c|acct|account|card)\b/i.test(text)) {
    return { class: "promo", reason: "Promotional" };
  }
  return { class: "transaction" };
}

function findInstitution(text: string, sender?: string): string | undefined {
  if (sender) {
    for (const inst of INSTITUTIONS) if (inst.sender.test(sender)) return inst.name;
  }
  // UPI IDs such as zomato@hdfcbank name the payee's bank, not the owner's.
  const clean = text.replace(new RegExp(VPA_RE.source, "gi"), " ").replace(/https?:\/\/\S+/gi, " ");

  // 1. The signature most banks end with: "... - Federal Bank"
  const tail = clean.slice(-36);
  for (const inst of INSTITUTIONS) if (inst.re.test(tail)) return inst.name;

  // 2. A bank named right before the card or account it owns: "HDFC Bank Card 9087", "ICICI Bank Credit Card XX3310"
  let best: { name: string; idx: number } | undefined;
  for (const inst of INSTITUTIONS) {
    const m = new RegExp(`(?:${inst.re.source})[\\s\\w]{0,14}?\\b(?:credit\\s*card|debit\\s*card|card|a\\/c|account)\\b`, "i").exec(clean);
    if (m && /\b(debited|spent|used|credited|on|using|your)\b/i.test(clean.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30))) {
      if (!best || m.index < best.idx) best = { name: inst.name, idx: m.index };
    }
  }
  // A card named only as the destination of a bill payment doesn't own the message.
  if (best && !/towards|payment to|paid to|to your/i.test(clean.slice(Math.max(0, best.idx - 24), best.idx))) return best.name;

  // 3. Otherwise the first bank mentioned.
  best = undefined;
  for (const inst of INSTITUTIONS) {
    const m = inst.re.exec(clean);
    if (m && (!best || m.index < best.idx)) best = { name: inst.name, idx: m.index };
  }
  return best?.name;
}

function findDirection(text: string): { direction?: Direction; refund?: boolean } {
  const debit = /\b(debited|spent|withdrawn|deducted|paid|purchase|used for|used at|txn of|transaction of|charged|sent|transferred to|trf to|paid thru|has been used)\b/i;
  const credit = /\b(credited|received|deposited|refund(ed)?|reversed|reversal|cashback|added to)\b/i;
  const d = debit.exec(text) ?? DR_RE.exec(text);
  const c = credit.exec(text) ?? CR_RE.exec(text);
  const refund = /\b(refund(ed)?|reversed|reversal|cashback)\b/i.test(text);
  if (d && c) {
    // "Rs X debited from A/c ... and credited to VPA ..." is a debit; the earliest verb wins.
    if (refund && c.index < d.index + 40) return { direction: "credit", refund };
    return { direction: d.index <= c.index ? "debit" : "credit", refund: refund && c.index < d.index };
  }
  if (d) return { direction: "debit" };
  if (c) return { direction: "credit", refund };
  return {};
}

const BALANCE_RE = /(?:avl\.?|avail\.?|available|clear|clr|total avail\.?|a\/c|net)\s*\.?\s*(?:bal(?:ance)?|bal\.)\s*(?:is|:|of|-|=|in a\/c)?\s*:?\s*(?:rs\.?|inr|₹)?\s*:?\s*(-?[\d,]+(?:\.\d{1,2})?)|\bbal(?:ance)?\s*(?:[:\-]\s*(?:rs\.?|inr|₹)?|(?:rs\.?|inr|₹))\s*(-?[\d,]+(?:\.\d{1,2})?)/i;
const LIMIT_RE = /(?:avl\.?|avail\.?|available)\s*(?:credit\s*)?(?:limit|lmt|lim)\s*(?:is|:|of|-|=)?\s*:?\s*(?:rs\.?|inr|₹)?\s*:?\s*([\d,]+(?:\.\d{1,2})?)/i;

function findAmounts(text: string): { amount?: number; balance?: number; availableLimit?: number } {
  const out: { amount?: number; balance?: number; availableLimit?: number } = {};
  const bal = BALANCE_RE.exec(text);
  if (bal) out.balance = toPaise(bal[1] ?? bal[2]);
  const lim = LIMIT_RE.exec(text);
  if (lim) out.availableLimit = toPaise(lim[1]);

  const candidates: Array<{ value: number; idx: number }> = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const before = text.slice(Math.max(0, m.index! - 28), m.index!).toLowerCase();
    if (/(bal(ance)?|limit|lmt|lim|due|outstanding)\b[^a-z]*$|(bal|limit|lmt)\s*(is|:|of|-)?\s*$/.test(before)) continue;
    candidates.push({ value: toPaise(m[1]), idx: m.index! });
  }
  if (candidates.length) {
    out.amount = Math.abs(candidates[0].value);
  } else {
    const bare = /\b(?:debited|credited)\s+(?:by|for|with)\s+([\d,]+(?:\.\d{1,2})?)/i.exec(text);
    if (bare) out.amount = toPaise(bare[1]);
  }
  return out;
}

function findAccount(text: string): { last4?: string; kind?: AccountKind; cardType?: "credit" | "debit" } {
  const isCredit = /credit\s*card|\bcc\b|card\s*member|cardmember/i.test(text);
  const isDebitCard = /debit\s*card|\batm\s*card\b/i.test(text);
  const cardMention = /\bcard\b/i.test(text);
  const cardNo = /(?:card|cc)\b[^.\d]{0,40}?(?:(?:no\.?|number|ending(?:\s*(?:with|in))?|xx+|\*+|x)\s*[:.]?\s*)?(?:[x*.\d]{0,12}?)(\d{4})\b/i.exec(text);
  const acct = /(?:a\/c|a\/c\.|acct|account|ac)\s*(?:no\.?|number)?\s*[:.]?\s*(?:[x*.]+\s*)?(\d{3,6})\b/i.exec(text);
  const masked = /(?:[x*]{2,}|\bx)(\d{3,6})\b/i.exec(text);

  let last4: string | undefined;
  let kind: AccountKind | undefined;
  let cardType: "credit" | "debit" | undefined;

  if (cardMention && cardNo && !(acct && acct.index < cardNo.index && !isCredit)) {
    last4 = cardNo[1];
    if (isDebitCard) {
      kind = "bank";
      cardType = "debit";
    } else {
      kind = "card";
      cardType = "credit";
    }
  } else if (acct) {
    last4 = acct[1];
    // "Credit Card Account 4xxx1234" is a card; "debited from A/c XX4521 towards ... credit card" is a bank account.
    const lead = text.slice(Math.max(0, acct.index - 24), acct.index);
    kind = /card\s*$/i.test(lead) ? "card" : "bank";
  } else if (masked) {
    last4 = masked[1];
    kind = cardMention && !isDebitCard ? "card" : "bank";
  } else if (cardMention) {
    kind = isDebitCard ? "bank" : "card";
  }
  if (last4 && last4.length > 4) last4 = last4.slice(-4);
  return { last4, kind, cardType };
}

const VPA_RE = /\b([a-z0-9][a-z0-9.\-_]{1,60}@[a-z][a-z0-9]{1,20})\b/i;

const STOP_AFTER = String.raw`(?=\s+(?:on|dt|date|dated|via|ref|refno|ref\s*no|txn|avl|avail|available|bal|upi|using|thru|through|from|for|is|at\s+\d|\d{1,2}[-/.]\d{1,2}|\d{1,2}[a-z]{3})\b|[.,;(]|\s*-\s*(?:[A-Z]{2,}|\w+\s*bank)|\s+\d{2}:\d{2}|$)`;

function cleanName(raw: string): string | undefined {
  let s = raw.trim().replace(/^[\s:\-*/]+|[\s:\-*/.]+$/g, "");
  s = s.replace(/^(?:neft|imps|rtgs|upi)[\s\-/:]+/i, "").replace(/\s+(?:pvt|private)?\.?\s*(?:ltd|limited)\b.*$/i, "").replace(/\s+salary\b.*$/i, "");
  s = s.replace(/\s{2,}/g, " ");
  if (!s || /^(your|a\/c|ac|account|the|vpa|upi|beneficiary|card|xx+\d*)$/i.test(s)) return undefined;
  if (/^\d+$/.test(s)) return undefined;
  if (s.length > 40) s = s.slice(0, 40).trim();
  return s;
}

function findMerchant(text: string, direction?: Direction): { merchant?: string; counterparty?: string } {
  const vpa = VPA_RE.exec(text);
  const counterparty = vpa ? vpa[1].toLowerCase() : undefined;

  // "towards UPI/627598765432/KSEB", "Info: UPI/P2M/1234/SWIGGY", "Info- BIL*ONL*AMAZON"
  const path = /\b(?:info\s*[:\-]\s*|towards\s+|for\s+)?((?:upi|imps|neft|pos|ecom|nach|ach|bil|mmt|vps)[/*][^.;,]{2,80}?)(?=\.\s|\s+(?:total|avl|avail|bal|on|ref|via)\b|[.;,]|$)/i.exec(text);
  if (path) {
    const parts = path[1].split(/[/*]/).map((x) => x.trim()).filter((x) => x && !/^\d+$/.test(x) && !/^(upi|p2m|p2a|imps|neft|bil|onl|pos|ecom|mmt|vps|ach|nach|dr|cr)$/i.test(x));
    const name = parts.length ? cleanName(parts[parts.length - 1]) : undefined;
    if (name && !VPA_RE.test(name)) return { merchant: name, counterparty };
  }

  const patterns: RegExp[] = [];
  patterns.push(/\binfo\s*[:\-]\s*([^.;]{3,60})/i);
  if (direction === "credit") {
    patterns.push(new RegExp(String.raw`\b(?:from|by)\s+(?!a\/c|your|ac\b|account)(?:(?:neft|imps|rtgs|upi)[\s\-/:]+)?([A-Za-z][A-Za-z0-9&'.\- ]{1,60}?)` + STOP_AFTER, "i"));
  }
  patterns.push(new RegExp(String.raw`(?:\bat\s+|(?<![a-z0-9.\-_])@\s*)(?!\d{1,2}:\d{2})([A-Za-z0-9][A-Za-z0-9&'._\-*/ ]{1,40}?)` + STOP_AFTER, "i"));
  patterns.push(new RegExp(String.raw`\b(?:to|trf to|towards|paid to|sent to|transferred to)\s+(?!your|a\/c|ac\b|account|vpa\b|beneficiary\b|card\b|xx)([A-Za-z][A-Za-z0-9&'._\- ]{1,40}?)` + STOP_AFTER, "i"));
  patterns.push(new RegExp(String.raw`\bon\s+(?![\d]|your|a\/c|account|card)([A-Z][A-Za-z0-9&'._\-* ]{2,40}?)` + STOP_AFTER));

  for (const re of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    let candidate = m[1];
    if (re.source.startsWith("\\binfo")) {
      const parts = candidate.split(/[/*]/).map((p) => p.trim()).filter((p) => p && !/^\d+$/.test(p) && !/^(upi|p2m|p2a|imps|neft|bil|onl|pos|ecom|mmt|vps|ach|nach)$/i.test(p));
      candidate = parts[parts.length - 1] ?? "";
    }
    if (VPA_RE.test(candidate)) continue;
    const name = cleanName(candidate);
    if (name && !/^(rs|inr|upi|imps|neft|rtgs|ref|your|bank|card)\b/i.test(name)) return { merchant: name, counterparty };
  }
  if (counterparty) return { merchant: merchantFromVpa(counterparty), counterparty };
  return { counterparty };
}

const KNOWN_VPA: Array<[RegExp, string]> = [
  [/swiggy/, "Swiggy"], [/zomato/, "Zomato"], [/blinkit|grofers/, "Blinkit"], [/zepto/, "Zepto"],
  [/bigbasket|bbdaily/, "BigBasket"], [/amazon|amzn/, "Amazon"], [/flipkart|fkrt/, "Flipkart"],
  [/myntra/, "Myntra"], [/uber/, "Uber"], [/olacabs|\bola/, "Ola"], [/rapido/, "Rapido"],
  [/irctc/, "IRCTC"], [/netflix/, "Netflix"], [/spotify/, "Spotify"], [/jio/, "Jio"],
  [/airtel/, "Airtel"], [/bsnl/, "BSNL"], [/kseb/, "KSEB"], [/bescom/, "BESCOM"],
  [/googleplay|playstore|google/, "Google"], [/apple/, "Apple"], [/zerodha/, "Zerodha"],
  [/groww/, "Groww"], [/cred\.club|^cred/, "CRED"], [/phonepe/, "PhonePe"], [/paytm/, "Paytm"],
  [/makemytrip|mmt/, "MakeMyTrip"], [/bookmyshow/, "BookMyShow"], [/dmart|avenue/, "DMart"],
  [/lulu/, "Lulu"], [/kmrl|kochimetro/, "Kochi Metro"], [/milma/, "Milma"], [/ksrtc/, "KSRTC"], [/asianet/, "Asianet"], [/nykaa/, "Nykaa"], [/meesho/, "Meesho"], [/ajio/, "AJIO"], [/hpcl|hppay/, "HP Petrol"],
  [/iocl|indianoil/, "Indian Oil"], [/bpcl/, "Bharat Petroleum"], [/apollo/, "Apollo"], [/1mg/, "Tata 1mg"],
  [/pharmeasy/, "PharmEasy"], [/starbucks/, "Starbucks"], [/dominos/, "Domino's"], [/kfc/, "KFC"],
  [/mcdonald/, "McDonald's"], [/youtube/, "YouTube"], [/hotstar|jiocinema|jiohotstar/, "JioHotstar"],
];

export function merchantFromVpa(vpa: string): string {
  const handle = vpa.split("@")[0].toLowerCase();
  for (const [re, name] of KNOWN_VPA) if (re.test(handle)) return name;
  if (/^\d{10}$/.test(handle) || /^\d{10}[.\-_]?\d*$/.test(handle)) return vpa.toLowerCase();
  if (/^(paytmqr|q\d|bharatpe|pay\.|upi\.|ezetap|mab\.|yespay\.|gpay-)/.test(handle)) return "UPI merchant";
  const words = handle.replace(/[._\-]+/g, " ").replace(/\d+/g, " ").trim();
  if (!words) return vpa.toLowerCase();
  return words.replace(/\b\w/g, (c) => c.toUpperCase());
}

function findReference(text: string): string | undefined {
  const m = /(?:upi\s*ref(?:erence)?(?:\s*no)?|ref(?:erence)?\.?\s*(?:no|number|id)?|refno|rrn|utr(?:\s*no)?|txn\s*(?:id|no|ref)|transaction\s*(?:id|ref))\s*[:.#\-]?\s*([A-Za-z0-9]{6,24})/i.exec(text);
  if (m && /\d{4,}/.test(m[1])) return m[1].toUpperCase();
  // "UPI: 627487994361", "IMPS: 627700443072", "NEFT/N123456789012"
  const rail = /\b(?:upi|imps|neft|rtgs)[:/\s]+([A-Z0-9]{10,22})\b/i.exec(text);
  return rail?.[1]?.toUpperCase();
}

function findChannel(text: string, kind?: AccountKind): Channel {
  if (/\batm\b|cash withdrawal|cash wdl|withdrawn at/i.test(text)) return "atm";
  if (/\bupi\b|\bvpa\b|@[a-z]{2,}\b/i.test(text)) return "upi";
  if (/\bimps\b/i.test(text)) return "imps";
  if (/\bneft\b/i.test(text)) return "neft";
  if (/\brtgs\b/i.test(text)) return "rtgs";
  if (/\bnach\b|\becs\b|mandate|auto[\s-]?debit|\bsi\b|standing instruction|\bemi\b/i.test(text)) return "mandate";
  if (/net\s*banking|netbanking|\binb\b/i.test(text)) return "netbanking";
  if (/\bcheque|\bchq\b|\bclg\b/i.test(text)) return "cheque";
  if (kind === "card" || /\bcard\b|\bpos\b/i.test(text)) return "card";
  return "other";
}

function validDate(y: number, m: number, d: number): boolean {
  return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

function expandYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

export function findDate(text: string): LocalDateTime | undefined {
  let date: LocalDateTime | undefined;
  const iso = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/.exec(text);
  const numeric = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(text);
  const named = /\b(\d{1,2})(?:st|nd|rd|th)?[\s\-/]?(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*[\s\-/,]*(\d{2,4})?\b/i.exec(text);
  const namedFirst = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{4})\b/i.exec(text);

  if (iso && validDate(+iso[1], +iso[2], +iso[3])) {
    date = { y: +iso[1], m: +iso[2], d: +iso[3] };
  } else if (numeric) {
    const d = +numeric[1];
    const m = +numeric[2];
    const y = expandYear(+numeric[3]);
    if (validDate(y, m, d)) date = { y, m, d };
  }
  if (!date && named) {
    const m = MONTHS[named[2].toLowerCase().slice(0, 3)];
    const y = named[3] ? expandYear(+named[3]) : 0;
    if (m && +named[1] >= 1 && +named[1] <= 31) date = { y, m, d: +named[1] };
  }
  if (!date && namedFirst) {
    const m = MONTHS[namedFirst[1].toLowerCase().slice(0, 3)];
    if (m) date = { y: +namedFirst[3], m, d: +namedFirst[2] };
  }
  if (!date) {
    // "on 03-10" (no year) — banks sometimes omit it
    const short = /\bon\s+(\d{1,2})[-/](\d{1,2})\b(?![-/]\d)/i.exec(text);
    if (short && +short[2] >= 1 && +short[2] <= 12) date = { y: 0, m: +short[2], d: +short[1] };
  }
  if (!date) return undefined;

  const time = /(?<![\d-])(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text);
  if (time) {
    let hh = +time[1];
    const ap = time[4]?.toLowerCase();
    if (ap === "pm" && hh < 12) hh += 12;
    if (ap === "am" && hh === 12) hh = 0;
    if (hh < 24 && +time[2] < 60) {
      date.hh = hh;
      date.mm = +time[2];
      date.ss = time[3] ? +time[3] : 0;
    }
  }
  return date;
}

const CARD_BILL_RE = /(payment|pymt|paymt).{0,60}(received|credited|successful|has been made)|received.{0,40}(payment|pymt)|thank(s| you) for (your |the )?payment|towards.{0,40}(credit card|card bill|card ending|card no)|(credit card|card) (bill|dues) (payment|paid)|\bcc\s*(payment|bill|pymt)\b|\bcred\b.{0,20}(club|bill)|billdesk.{0,30}card/i;

export function parseSms(raw: string, sender?: string): ParsedSms {
  const text = normalize(raw);
  const cls = classify(text);
  if (cls.class !== "transaction") return { class: cls.class, reason: cls.reason, issues: [] };

  const issues: string[] = [];
  const { direction, refund } = findDirection(text);
  const amounts = findAmounts(text);
  const account = findAccount(text);
  const institution = findInstitution(text, sender);
  const { merchant, counterparty } = findMerchant(text, direction);
  const channel = findChannel(text, account.kind);
  const date = findDate(text);
  const reference = findReference(text);

  if (!direction) issues.push("Could not tell debit from credit");
  if (amounts.amount === undefined || amounts.amount === 0) issues.push("No transaction amount found");
  if (!institution) issues.push("Bank not recognised");
  if (!account.last4 && !institution) issues.push("Account not identified");

  const isCardBillPayment = CARD_BILL_RE.test(text) && !refund;
  const isAtm = channel === "atm";
  const isSalary = direction === "credit" && /\b(salary|sal\s*cr|payroll|sal for|salary for)\b/i.test(text);
  const isInterest = direction === "credit" && /\b(interest|int\.?\s*pd|int\.?\s*cr|sb int)\b/i.test(text);

  // A "payment received" message on a card is a credit to the card even when no verb says so.
  let finalDirection = direction;
  if (isCardBillPayment && account.kind === "card") finalDirection = "credit";

  return {
    class: "transaction",
    direction: finalDirection,
    amount: amounts.amount,
    institution,
    accountKind: account.kind ?? (amounts.availableLimit !== undefined ? "card" : "bank"),
    cardType: account.cardType,
    last4: account.last4,
    merchant,
    counterparty,
    channel,
    reference,
    date,
    balance: account.kind === "card" ? undefined : amounts.balance,
    availableLimit: amounts.availableLimit,
    isCardBillPayment,
    isRefund: refund && finalDirection === "credit",
    isAtm,
    isSalary,
    isInterest,
    issues,
  };
}

/** A stable key used to group and remember merchants ("SWIGGY LIMITED" and "Swiggy" share one). */
export function merchantKey(merchant?: string, counterparty?: string): string | undefined {
  const base = merchant && merchant !== "UPI merchant" ? merchant : counterparty;
  if (!base) return undefined;
  return base
    .toLowerCase()
    .replace(/@.*$/, (m) => (/^\d{10}/.test(base) ? m : ""))
    .replace(/\b(pvt|private|ltd|limited|llp|india|technologies|tech|retail|services|pos|ecom|www|com|in)\b/g, "")
    .replace(/[^a-z0-9@]+/g, " ")
    .trim()
    .replace(/\s+/g, "-");
}
