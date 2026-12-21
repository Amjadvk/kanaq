# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Hosting pinned by the user: Cloudflare (Workers + D1, one deploy, one URL).
Frontend delegated: React + Vite + TypeScript served as Worker static assets, installable as a home-screen PWA on iPhone. Chosen because one Worker serves both the SMS ingest API and the app, and D1 keeps the data in the user's own Cloudflare account.

## Users

One person: the owner. They live with an iPhone, get Indian bank SMS for every debit and credit, and want to know where their money went this month without typing anything. They check it in short glances on the phone (after a payment, at month end, before a big purchase) and occasionally on a laptop.

## Product Purpose

KanaQ logs every spend and credit automatically from bank SMS and shows, for the current period, how much went out, how much came in, where it went, and what is left in each account. Success: the owner never has to enter a card or UPI transaction by hand, and the monthly picture is right without reconciliation.

## Positioning

Zero-entry capture without a bank login or aggregator: an iOS Shortcuts automation forwards each bank SMS to the owner's own Cloudflare Worker, which parses it server-side. The data never leaves infrastructure the owner controls, and the parser improves without touching the phone.

## Operating Context

- iPhone receives a bank SMS → Shortcuts personal automation (trigger: Message Contains a keyword such as "debited", "credited", "spent"; Run Immediately) → "Get Contents of URL" POSTs the raw text with a secret token to KanaQ.
- iOS does not let any app or website read the SMS inbox; Shortcuts is the only supported path. Each automation takes a single keyword, so the owner sets up two or three.
- Only SMS that arrive after setup are captured automatically; older history and cash spends come in through paste-SMS and manual add.
- Accounts: Federal Bank and Canara Bank (savings). Credit cards: HDFC, ICICI, Yes Bank, Axis, IDFC First.

## Capabilities and Constraints

- Currency: INR (₹), Indian number grouping (1,00,000).
- Parses Indian bank and card SMS: amount, debit/credit, account or card last digits, merchant / VPA, date, reference number, available balance or available limit.
- OTP and promotional messages are ignored and never stored.
- Unparseable SMS go to a review queue showing the raw text; nothing is silently dropped.
- Balance: taken from "Avl Bal" when the SMS carries it, otherwise computed from the last known balance plus later credits minus debits. Credit cards show available limit and outstanding when a limit is set.
- Card bill payments and transfers between the owner's own accounts are transfers, not spend.
- Period: monthly by default with a configurable cycle start day (e.g. salary day); weekly and custom ranges also available.
- Single user, protected by a passcode; the Shortcut uses a separate revocable token.
- Undecided: budgets per category (offered, optional), multi-currency.

## Brand Commitments

- Name: KanaQ.
- The owner pinned two themes: light is warm and editorial, dark is premium. Both ship, following the system setting with a manual override.
- Subtle interactions and animation are wanted throughout.

## Evidence on Hand

- No real SMS samples have been provided yet. The parser is built from publicly known formats for the banks above and must be tuned against the owner's real messages.
- No real transaction data exists. Any demo data must be labeled as sample and removable.

## Product Principles

1. Capture is invisible: the right number appears without the owner doing anything.
2. Show your working: every transaction links back to the SMS it came from, and anything the parser was unsure about is surfaced, never guessed silently.
3. The glance comes first: one look answers "how much have I spent this period and what's left".
4. Private by construction: the owner's data stays in the owner's account, behind a passcode.
