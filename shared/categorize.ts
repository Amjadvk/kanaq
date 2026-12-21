import type { ParsedSms } from "./parser";

export type TxKind = "expense" | "income" | "transfer" | "refund";

const EXPENSE_RULES: Array<[string, RegExp]> = [
  ["food", /swiggy|zomato|eatsure|domino|pizza|mcdonald|kfc|burger|starbucks|cafe|coffee|chai|tea\b|bakery|biryani|restaurant|kitchen|eatery|food|dine|dining|hotel(?! booking)|juice|ice ?cream|baskin|haldiram|barbeque|bbq|subway/i],
  ["groceries", /bigbasket|bbdaily|blinkit|grofers|zepto|instamart|dmart|avenue supermarts|jiomart|reliance fresh|reliance smart|more retail|supermarket|hypermarket|lulu|nature'?s basket|spencer|ratnadeep|kirana|grocer|vegetable|milk|milma|fresh to home|licious|country delight/i],
  ["shopping", /amazon|amzn|flipkart|myntra|ajio|meesho|nykaa|tata ?cliq|decathlon|ikea|croma|reliance digital|lifestyle|westside|zara|h&m|uniqlo|trends|max fashion|pantaloons|shoppers stop|apple store|mall|store|mart\b|shop/i],
  ["transport", /uber|\bola\b|olacabs|rapido|namma yatri|metro|kmrl|bmrcl|dmrc|parking|fastag|toll|auto ?rickshaw|redbus|ksrtc|bus\b|cab\b/i],
  ["fuel", /petrol|diesel|fuel|hpcl|hp pay|hppay|bpcl|bharat petroleum|indian ?oil|iocl|nayara|shell|filling station|service station/i],
  ["bills", /electricity|kseb|bescom|tneb|tangedco|msedcl|water ?bill|kwa\b|gas bill|indane|bharatgas|hp gas|broadband|fibernet|act ?fibernet|asianet|kerala vision|bsnl|airtel|\bjio\b|vodafone|\bvi\b|recharge|dth|tata ?play|sun direct|bbps|bill ?pay|billdesk|postpaid|prepaid/i],
  ["subscriptions", /netflix|spotify|prime video|amazon prime|hotstar|jiocinema|sony ?liv|zee5|youtube|google ?play|google one|icloud|apple\.com|apple services|chatgpt|openai|anthropic|claude|notion|canva|adobe|microsoft|github|subscription/i],
  ["health", /pharma|medical|medplus|apollo|1mg|pharmeasy|netmeds|hospital|clinic|diagnostic|\blab\b|labs\b|aster|kims|dental|doctor|health|cult\.?fit|gym|fitness/i],
  ["travel", /makemytrip|goibibo|cleartrip|ixigo|easemytrip|indigo|air ?india|akasa|spicejet|vistara|airbnb|\boyo\b|booking\.com|agoda|irctc|railway|travel|holiday|resort|airport/i],
  ["education", /udemy|coursera|byju|unacademy|school|college|university|tuition|academy|course|exam fee|books?\b/i],
  ["home", /\brent\b|landlord|house ?owner|nobroker|housing\.com|maintenance|society|apartment|furnish|urban ?company|plumber|electrician|pepperfry|home centre/i],
  ["emi", /\bemi\b|loan|nach|ecs|bajaj fin|home credit|hdb fin|tata capital|mandate|kreditbee|navi\b/i],
  ["insurance", /insurance|\blic\b|policybazaar|acko|digit insur|star health|hdfc ergo|icici lombard|tata aig|niva bupa|care health|premium/i],
  ["fees", /charges?\b|\bfee\b|fees\b|gst\b|penalty|late payment|annual fee|finance charge|interest charged|amc\b|sms alert/i],
];

const TRANSFER_RULES: Array<[string, RegExp]> = [
  ["investments", /zerodha|groww|upstox|kuvera|coin by|mutual fund|\bmf\b|\bsip\b|\bnps\b|\bppf\b|indmoney|smallcase|angel ?one|dhan\b|paytm money|etmoney|fixed deposit|\bfd\b|recurring deposit|\brd\b/i],
];

export interface CategoryGuess {
  kind: TxKind;
  categoryId: string;
}

/** Best-effort category for a parsed SMS. User rules (applied by the caller) always win. */
export function guessCategory(p: ParsedSms, merchant: string | undefined, body: string): CategoryGuess {
  const haystack = `${merchant ?? ""} ${p.counterparty ?? ""}`;
  const full = `${haystack} ${body}`;

  if (p.isCardBillPayment) return { kind: "transfer", categoryId: "card-payment" };

  if (p.direction === "credit") {
    if (p.isRefund) return { kind: "refund", categoryId: "refund" };
    if (p.isSalary) return { kind: "income", categoryId: "salary" };
    if (p.isInterest) return { kind: "income", categoryId: "interest" };
    return { kind: "income", categoryId: "received" };
  }

  if (p.isAtm) return { kind: "expense", categoryId: "cash" };
  for (const [id, re] of TRANSFER_RULES) if (re.test(haystack)) return { kind: "transfer", categoryId: id };
  for (const [id, re] of EXPENSE_RULES) if (re.test(haystack)) return { kind: "expense", categoryId: id };
  // A UPI handle that is a phone number or a personal name usually means paying a person.
  if (p.channel === "upi" && p.counterparty && /^\d{10}|^[a-z]+(\.[a-z]+)?\d*@(ok(axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|apl|upi|kotak|federal|fbl|cnrb)/i.test(p.counterparty)) {
    return { kind: "expense", categoryId: "people" };
  }
  for (const [id, re] of EXPENSE_RULES) if (re.test(full)) return { kind: "expense", categoryId: id };
  return { kind: "expense", categoryId: "other" };
}
