import { describe, expect, it } from "vitest";
import { parseSms, merchantKey } from "../shared/parser";
import { guessCategory } from "../shared/categorize";

// Synthetic messages modelled on the public formats of the owner's banks.
// Replace / extend with real (masked) samples as they arrive.

describe("savings accounts", () => {
  it("Federal Bank UPI debit", () => {
    const p = parseSms(
      "Rs 250.00 debited via UPI on 01-10-2026 13:45:02 to VPA swiggy.stores@axb.Ref No 627412345678.Small txns?Use UPI Lite!-Federal Bank",
    );
    expect(p.class).toBe("transaction");
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(25000);
    expect(p.institution).toBe("Federal Bank");
    expect(p.channel).toBe("upi");
    expect(p.counterparty).toBe("swiggy.stores@axb");
    expect(p.merchant).toBe("Swiggy");
    expect(p.reference).toBe("627412345678");
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 1, hh: 13, mm: 45 });
  });

  it("Federal Bank account credit with balance", () => {
    const p = parseSms(
      "Your A/c XX4521 is credited with INR 52,000.00 on 30-09-2026 by NEFT-ACME TECHNOLOGIES PVT LTD SALARY SEP. Avl Bal: INR 1,04,322.50 - Federal Bank",
    );
    expect(p.direction).toBe("credit");
    expect(p.amount).toBe(5200000);
    expect(p.last4).toBe("4521");
    expect(p.accountKind).toBe("bank");
    expect(p.balance).toBe(10432250);
    expect(p.isSalary).toBe(true);
    expect(p.merchant).toBe("ACME TECHNOLOGIES");
  });

  it("Canara Bank debit (amount-has-been format)", () => {
    const p = parseSms(
      "An amount of INR 1,250.00 has been DEBITED to your account XXX7812 on 02/10/2026 towards UPI/627598765432/KSEB. Total Avail.bal INR 18,402.11 - Canara Bank",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(125000);
    expect(p.institution).toBe("Canara Bank");
    expect(p.last4).toBe("7812");
    expect(p.balance).toBe(1840211);
    expect(p.merchant).toBe("KSEB");
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 2 });
  });

  it("Canara Bank UPI paid thru", () => {
    const p = parseSms(
      "Rs.340.00 paid thru A/C XX7812 on 03-10-26 19:12:40 to BLINKIT, UPI Ref 627600001111. If not done, SMS BLOCKUPI to 9901771222.-Canara Bank",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(34000);
    expect(p.merchant).toBe("BLINKIT");
    expect(p.reference).toBe("627600001111");
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 3, hh: 19, mm: 12 });
  });

  it("ATM withdrawal", () => {
    const p = parseSms("Rs.2000.00 withdrawn at ATM FEDB KAKKANAD from A/c XX4521 on 02-10-2026. Avl Bal Rs.98,322.50 -Federal Bank");
    expect(p.isAtm).toBe(true);
    expect(p.direction).toBe("debit");
    expect(guessCategory(p, p.merchant, "").categoryId).toBe("cash");
  });
});

describe("which bank owns the message", () => {
  it("ignores bank names inside the payee's UPI ID", () => {
    const a = parseSms("Rs 412.00 debited via UPI on 04-09-2026 20:11:05 to VPA zomato@hdfcbank.Ref No 61234567890.Small txns?Use UPI Lite!-Federal Bank");
    expect(a.institution).toBe("Federal Bank");
    const b = parseSms("Rs 40.00 debited via UPI on 04-09-2026 08:01:15 to VPA kmrl@sbi.Ref No 61234567891.-Federal Bank");
    expect(b.institution).toBe("Federal Bank");
  });

  it("a card bill paid from savings belongs to the savings account", () => {
    const p = parseSms(
      "Rs 15000.00 debited from your A/c XX4521 on 12-09-2026 towards HDFC Bank Credit Card payment via NetBanking. Avl Bal: INR 32,840.25 - Federal Bank",
    );
    expect(p.institution).toBe("Federal Bank");
    expect(p.accountKind).toBe("bank");
    expect(p.last4).toBe("4521");
    expect(p.isCardBillPayment).toBe(true);
    expect(p.balance).toBe(3284025);
  });
});

describe("merchants after a payment path", () => {
  it("keeps multi-word names", () => {
    const p = parseSms("An amount of INR 1,685.00 has been DEBITED to your account XXX7812 on 30/09/2026 towards UPI/627512345678/KERALA VISION. Total Avail.bal INR 2,880.11 - Canara Bank");
    expect(p.merchant).toBe("KERALA VISION");
  });
});

describe("real Canara Bank format (Dr./Cr. shorthand)", () => {
  it("reads a Dr. UPI payment", () => {
    const p = parseSms(
      "Dear Customer, Acct XXXX0505 Dr. INR 217.00 on 01/10/26 to MR AKHIL ASH; UPI: 627487994361; Bal INR 60,946.15.Not you?SMS BLOCKUPI to 9901771222-CanaraBank",
    );
    expect(p.class).toBe("transaction");
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(21700);
    expect(p.institution).toBe("Canara Bank");
    expect(p.last4).toBe("0505");
    expect(p.accountKind).toBe("bank");
    expect(p.merchant).toBe("MR AKHIL ASH");
    expect(p.reference).toBe("627487994361");
    expect(p.balance).toBe(6094615);
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 1 });
  });

  it("reads the real Cr credit (no dot, 3-digit account)", () => {
    const p = parseSms("A/c XX505 Cr INR 25,000.00 on 04/10/26 from MOHAMMED ASH; IMPS: 627700443072; Bal INR 82,421.97-CanaraBank");
    expect(p.class).toBe("transaction");
    expect(p.direction).toBe("credit");
    expect(p.amount).toBe(2500000);
    expect(p.institution).toBe("Canara Bank");
    expect(p.last4).toBe("505");
    expect(p.accountKind).toBe("bank");
    expect(p.merchant).toBe("MOHAMMED ASH");
    expect(p.channel).toBe("imps");
    expect(p.reference).toBe("627700443072");
    expect(p.balance).toBe(8242197);
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 4 });
  });

  it("reads a Cr. credit", () => {
    const p = parseSms("Dear Customer, Acct XXXX0505 Cr. INR 1,500.00 on 02/10/26 by MS RIYA; UPI: 627412340000; Bal INR 62,446.15.-CanaraBank");
    expect(p.direction).toBe("credit");
    expect(p.amount).toBe(150000);
    expect(p.balance).toBe(6244615);
  });

  it("keeps unfamiliar account messages for review instead of dropping them", () => {
    const p = parseSms("Acct XXXX0505 updated with INR 300.00 on 03/10/26 ref 1234567890 -CanaraBank");
    expect(p.class).toBe("transaction");
    expect(p.direction).toBeUndefined();
  });

  it("doesn't mistake a doctor for a debit", () => {
    expect(parseSms("Your appointment with Dr. Anand is confirmed for 4 Oct. Fee INR 500 payable at the clinic.").class).not.toBe("transaction");
  });
});

describe("credit cards", () => {
  it("HDFC spent format", () => {
    const p = parseSms(
      "Spent Rs.1,299 On HDFC Bank Card 9087 At AMAZON PAY INDIA On 2026-10-02:21:14:09 Not You? To Block+Reissue Call 18002586161/SMS BLOCK CC 9087 to 7308080808",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(129900);
    expect(p.institution).toBe("HDFC Bank");
    expect(p.accountKind).toBe("card");
    expect(p.last4).toBe("9087");
    expect(p.merchant).toBe("AMAZON PAY INDIA");
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 2, hh: 21, mm: 14 });
  });

  it("HDFC payment received is a card bill payment", () => {
    const p = parseSms(
      "DEAR HDFCBANK CARDMEMBER, PAYMENT OF Rs. 15,000.00 RECEIVED TOWARDS YOUR CREDIT CARD ENDING WITH 9087 ON 01-10-2026. YOUR AVAILABLE LIMIT IS RS. 2,10,500.00",
    );
    expect(p.class).toBe("transaction");
    expect(p.direction).toBe("credit");
    expect(p.isCardBillPayment).toBe(true);
    expect(p.accountKind).toBe("card");
    expect(p.last4).toBe("9087");
    expect(p.availableLimit).toBe(21050000);
    expect(guessCategory(p, p.merchant, "").kind).toBe("transfer");
  });

  it("ICICI spent using card", () => {
    const p = parseSms(
      "INR 640.00 spent using ICICI Bank Card XX3310 on 01-Oct-26 on ZOMATO. Avl Limit: INR 1,18,240.00. If not you, call 1800 2662/SMS BLOCK 3310 to 9215676766.",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(64000);
    expect(p.institution).toBe("ICICI Bank");
    expect(p.last4).toBe("3310");
    expect(p.merchant).toBe("ZOMATO");
    expect(p.availableLimit).toBe(11824000);
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 1 });
    expect(guessCategory(p, p.merchant, "").categoryId).toBe("food");
  });

  it("Yes Bank card spend", () => {
    const p = parseSms(
      "INR 2,450.00 spent on YES BANK Card X5521 @UBER INDIA 02-10-2026 10:41:07 pm. Avl Lmt INR 87,550.00. SMS BLKCC 5521 to 9840909000 if not you.",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(245000);
    expect(p.institution).toBe("Yes Bank");
    expect(p.last4).toBe("5521");
    expect(p.merchant).toBe("UBER INDIA");
    expect(p.availableLimit).toBe(8755000);
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 2, hh: 22, mm: 41 });
  });

  it("Axis card spend", () => {
    const p = parseSms(
      "Spent INR 899 Axis Bank Card no. XX8842 02-10-26 18:22:51 IST NETFLIX COM Avl Limit: INR 45,101.00 Not you? SMS BLOCK 8842 to 919951860002",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(89900);
    expect(p.institution).toBe("Axis Bank");
    expect(p.last4).toBe("8842");
    expect(p.availableLimit).toBe(4510100);
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 2 });
  });

  it("IDFC First card used", () => {
    const p = parseSms(
      "Your IDFC FIRST Bank Credit Card ending XX6604 has been used for INR 3,120.00 at DECATHLON SPORTS on 01 OCT 2026 at 05:12 PM. Available limit: INR 96,880.00. Not you? Call 1800 10 888",
    );
    expect(p.direction).toBe("debit");
    expect(p.amount).toBe(312000);
    expect(p.institution).toBe("IDFC First Bank");
    expect(p.last4).toBe("6604");
    expect(p.merchant).toBe("DECATHLON SPORTS");
    expect(p.availableLimit).toBe(9688000);
    expect(p.date).toMatchObject({ y: 2026, m: 10, d: 1, hh: 17, mm: 12 });
  });

  it("card refund is a credit refund", () => {
    const p = parseSms(
      "Dear Customer, your ICICI Bank Credit Card XX3310 has been credited with INR 640.00 on 03-Oct-26 towards refund from ZOMATO.",
    );
    expect(p.direction).toBe("credit");
    expect(p.isRefund).toBe(true);
    expect(p.isCardBillPayment).toBe(false);
  });
});

describe("messages that are not transactions", () => {
  it("ignores OTPs", () => {
    expect(parseSms("123456 is your OTP for txn of INR 2,450.00 at UBER on YES BANK Card X5521. Valid for 3 mins. Do not share.").class).toBe("otp");
    expect(parseSms("OTP for your transaction of Rs.1299 at AMAZON is 482910. Never share it with anyone - HDFC Bank").class).toBe("otp");
  });

  it("ignores promos", () => {
    expect(parseSms("Congratulations! You are pre-approved for an instant loan of up to Rs 5,00,000. Apply now: http://x.y - Axis Bank").class).toBe("promo");
  });

  it("ignores reminders and declined transactions", () => {
    expect(parseSms("Your HDFC Bank Credit Card 9087 statement is generated. Total amount due Rs 12,340.00, minimum amount due Rs 620.00. Due date 22-10-2026.").class).toBe("info");
    expect(parseSms("Txn of Rs 5,000.00 on your Canara Bank account XX7812 was declined due to insufficient balance.").class).toBe("info");
    expect(parseSms("Rs 499 will be debited from your A/c XX4521 on 05-10-2026 towards NETFLIX mandate. -Federal Bank").class).toBe("info");
  });
});

describe("merchant keys", () => {
  it("collapses legal suffixes", () => {
    expect(merchantKey("SWIGGY LIMITED")).toBe("swiggy");
    expect(merchantKey("Amazon Pay India Pvt Ltd")).toBe("amazon-pay");
  });
});
