// Fills the LOCAL dev database with a month of synthetic bank SMS so every screen has something to show.
// Usage: npm run dev, then: node scripts/seed-local.mjs [http://localhost:5178]
// Never run against the deployed app — the passcode below is a throwaway for local testing only.

const BASE = process.argv[2] ?? "http://localhost:5178";
const LOCAL_TEST_PASSCODE = "246810";

if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) {
  console.error("Refusing to seed a non-local address.");
  process.exit(1);
}

let cookie = "";
async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", cookie, origin: BASE },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  return res.json();
}

const session = await call("GET", "/api/session");
await call("POST", session.onboarded ? "/api/login" : "/api/setup", { passcode: LOCAL_TEST_PASSCODE });

// Deterministic pseudo-random so reseeding looks the same.
let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const pad = (n) => String(n).padStart(2, "0");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

let federalBal = 61840.25;
let canaraBal = 18402.11;
const limits = { hdfc: 210500, icici: 118240, yes: 87550, axis: 45101, idfc: 96880 };

const upi = [
  ["swiggy.stores@axb", 180, 620],
  ["zomato@hdfcbank", 220, 780],
  ["blinkit.paytm@hdfcbank", 140, 900],
  ["bigbasket@icici", 600, 2400],
  ["9847012345@ybl", 100, 1500],
  ["kmrl@sbi", 30, 60],
  ["paytmqr281005050101@paytm", 40, 300],
  ["milma.dairy@okaxis", 60, 120],
  ["uber.rides@hdfcbank", 140, 420],
];
const cardShops = {
  hdfc: ["AMAZON PAY INDIA", "SWIGGY INSTAMART", "LULU HYPERMARKET", "HPCL FUEL KAKKANAD"],
  icici: ["ZOMATO", "MAKEMYTRIP", "APOLLO PHARMACY", "PVR CINEMAS"],
  yes: ["UBER INDIA", "DECATHLON SPORTS", "STARBUCKS"],
  axis: ["NETFLIX COM", "SPOTIFY INDIA", "AIRTEL POSTPAID"],
  idfc: ["FLIPKART", "MYNTRA", "CROMA RETAIL"],
};

const sms = [];
function day(y, m, d, fn) {
  fn(y, m, d);
}

for (let i = 0; i < 33; i++) {
  const date = new Date(Date.UTC(2026, 8, 1 + i));
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const hh = () => pad(8 + Math.floor(rnd() * 13));
  const mm = () => pad(Math.floor(rnd() * 60));

  day(y, m, d, () => {
    // salary on the last working day of September
    if (m === 9 && d === 30) {
      federalBal += 92000;
      sms.push(
        `Your A/c XX4521 is credited with INR ${fmt(92000)} on ${pad(d)}-${pad(m)}-${y} by NEFT-ACME TECHNOLOGIES PVT LTD SALARY SEP. Avl Bal: INR ${fmt(federalBal)} - Federal Bank`,
      );
    }
    // rent on the 5th
    if (d === 5) {
      federalBal -= 18000;
      sms.push(`Rs 18000.00 debited via UPI on ${pad(d)}-${pad(m)}-${y} ${hh()}:${mm()}:11 to VPA landlord.thomas@okicici.Ref No 62${Math.floor(rnd() * 1e10)}. Bal: Rs ${fmt(federalBal)} -Federal Bank`);
    }
    // 1-3 UPI spends a day from Federal
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const [vpa, lo, hi] = pick(upi);
      const amt = Math.round(lo + rnd() * (hi - lo));
      federalBal -= amt;
      sms.push(`Rs ${fmt(amt)} debited via UPI on ${pad(d)}-${pad(m)}-${y} ${hh()}:${mm()}:${pad(Math.floor(rnd() * 60))} to VPA ${vpa}.Ref No 6${Math.floor(1e10 + rnd() * 8e10)}.Small txns?Use UPI Lite!-Federal Bank`);
    }
    // Canara now and then
    if (rnd() < 0.3) {
      const amt = Math.round(200 + rnd() * 1800);
      canaraBal -= amt;
      const shop = pick(["KSEB", "ASIANET BROADBAND", "MEDPLUS", "KERALA VISION"]);
      sms.push(`An amount of INR ${fmt(amt)} has been DEBITED to your account XXX7812 on ${pad(d)}/${pad(m)}/${y} towards UPI/6${Math.floor(1e10 + rnd() * 8e10)}/${shop}. Total Avail.bal INR ${fmt(canaraBal)} - Canara Bank`);
    }
    // a card spend most days
    if (rnd() < 0.7) {
      const card = pick(Object.keys(cardShops));
      const shop = pick(cardShops[card]);
      const amt = Math.round(150 + rnd() * (card === "icici" && shop === "MAKEMYTRIP" ? 9000 : 3200));
      limits[card] -= amt;
      const t = `${hh()}:${mm()}:${pad(Math.floor(rnd() * 60))}`;
      if (card === "hdfc") sms.push(`Spent Rs.${fmt(amt)} On HDFC Bank Card 9087 At ${shop} On ${y}-${pad(m)}-${pad(d)}:${t} Not You? To Block+Reissue Call 18002586161/SMS BLOCK CC 9087 to 7308080808`);
      if (card === "icici") sms.push(`INR ${fmt(amt)} spent using ICICI Bank Card XX3310 on ${pad(d)}-${MON[m - 1]}-${String(y).slice(2)} on ${shop}. Avl Limit: INR ${fmt(limits.icici)}. If not you, call 1800 2662/SMS BLOCK 3310 to 9215676766.`);
      if (card === "yes") sms.push(`INR ${fmt(amt)} spent on YES BANK Card X5521 @${shop} ${pad(d)}-${pad(m)}-${y} ${t}. Avl Lmt INR ${fmt(limits.yes)}. SMS BLKCC 5521 to 9840909000 if not you.`);
      if (card === "axis") sms.push(`Spent INR ${fmt(amt)} Axis Bank Card no. XX8842 ${pad(d)}-${pad(m)}-${String(y).slice(2)} ${t} IST ${shop} Avl Limit: INR ${fmt(limits.axis)} Not you? SMS BLOCK 8842 to 919951860002`);
      if (card === "idfc") sms.push(`Your IDFC FIRST Bank Credit Card ending XX6604 has been used for INR ${fmt(amt)} at ${shop} on ${pad(d)} ${MON[m - 1].toUpperCase()} ${y} at 0${1 + Math.floor(rnd() * 8)}:${mm()} PM. Available limit: INR ${fmt(limits.idfc)}.`);
    }
    // OTPs and promos that must be ignored
    if (rnd() < 0.2) sms.push(`${Math.floor(100000 + rnd() * 899999)} is your OTP for txn of INR 1,299.00 at AMAZON on HDFC Bank Card 9087. Valid for 5 mins. Do not share.`);
  });
}

// a card bill paid from Federal on 12 Sep, and the card acknowledging it
federalBal -= 15000;
sms.push(`Rs 15000.00 debited from your A/c XX4521 on 12-09-2026 towards HDFC Bank Credit Card payment via NetBanking. Avl Bal: INR ${fmt(federalBal)} - Federal Bank`);
sms.push(`DEAR HDFCBANK CARDMEMBER, PAYMENT OF Rs. 15,000.00 RECEIVED TOWARDS YOUR CREDIT CARD ENDING WITH 9087 ON 12-09-2026. YOUR AVAILABLE LIMIT IS RS. 2,10,500.00`);
// a refund
sms.push(`Dear Customer, your ICICI Bank Credit Card XX3310 has been credited with INR 640.00 on 22-Sep-26 towards refund from ZOMATO.`);
// one the parser can't fully read
sms.push(`Your a/c no. XXXXX4521 has a transaction on 02-10-2026. Please check net banking for details. -Federal Bank`);
sms.push(`Txn of INR 2,150 done on card 6604 at IKEA BENGALURU on 02-Oct-26. Avl limit INR 90,000 - IDFC FIRST Bank`);

const res = await call("POST", "/api/sms/paste", { text: sms.join("\n\n") });
if (!res.results) throw new Error(`Paste failed: ${JSON.stringify(res)}`);
const tally = res.results.reduce((acc, r) => ((acc[r.status] = (acc[r.status] ?? 0) + 1), acc), {});
console.log(`Pasted ${sms.length} messages:`, tally);

// give the cards their limits so "due" can be worked out
const boot = await call("GET", "/api/bootstrap");
const LIMITS = { "9087": 250000, "3310": 150000, "5521": 100000, "8842": 60000, "6604": 120000 };
for (const a of boot.accounts) {
  if (a.kind === "card" && LIMITS[a.last4]) await call("PATCH", `/api/accounts/${a.id}`, { creditLimit: LIMITS[a.last4] * 100 });
}
await call("PATCH", "/api/settings", { monthlyBudget: 6000000 });
console.log(`Accounts: ${boot.accounts.map((a) => `${a.name} ••${a.last4}`).join(", ")}`);
