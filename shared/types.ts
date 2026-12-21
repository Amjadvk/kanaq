import type { PeriodSettings } from "./period";

export type TxKind = "expense" | "income" | "transfer" | "refund";
export type AccountKindAll = "bank" | "card" | "cash";

export interface Settings extends PeriodSettings {
  theme: "system" | "light" | "dark";
  monthlyBudget: number | null; // paise
}

export interface Account {
  id: string;
  kind: AccountKindAll;
  institution: string;
  last4: string | null;
  aliases: string[];
  name: string;
  ink: string;
  creditLimit: number | null;
  anchorAmount: number | null;
  anchorAt: string | null;
  archived: boolean;
  /** Bank: current balance. Card: available limit when known. */
  balance: number | null;
  /** Card only: amount owed, when it can be worked out. */
  outstanding: number | null;
  /** Where the balance came from, so the UI can say so. */
  balanceSource: "sms" | "manual" | "computed" | "none";
  balanceAsOf: string | null;
}

export interface Category {
  id: string;
  name: string;
  kind: "expense" | "income" | "transfer";
  ink: string;
  sort: number;
  budget: number | null;
}

export interface Transaction {
  id: string;
  accountId: string | null;
  direction: "debit" | "credit";
  kind: TxKind;
  amount: number;
  occurredAt: string;
  merchant: string | null;
  merchantKey: string | null;
  counterparty: string | null;
  categoryId: string | null;
  channel: string | null;
  reference: string | null;
  balanceAfter: number | null;
  availableLimit: number | null;
  note: string | null;
  source: "sms" | "paste" | "manual";
  smsId: string | null;
  needsReview: boolean;
  excluded: boolean;
  transferGroup: string | null;
  createdAt: string;
}

export interface TransactionDetail extends Transaction {
  smsBody: string | null;
  smsSender: string | null;
}

export interface ReviewItem {
  id: string;
  body: string;
  sender: string | null;
  receivedAt: string;
  reason: string | null;
}

export interface Bootstrap {
  settings: Settings;
  accounts: Account[];
  categories: Category[];
  reviewCount: number;
  firstTransactionAt: string | null;
  lastCaptureAt: string | null;
}

export type IngestResult =
  | { status: "saved"; transaction: Transaction; message: string; needsReview: boolean }
  | { status: "review"; message: string; smsId: string }
  | { status: "duplicate"; message: string }
  | { status: "ignored"; message: string };
