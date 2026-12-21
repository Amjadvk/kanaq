# KanaQ

Your spend, written from bank SMS. A mobile-first web app (installable to the iPhone home screen) that turns every bank and card SMS into a ledger entry, groups it by your pay cycle, and keeps your balances.

- **Capture:** an iOS Shortcuts automation forwards each bank SMS to your own Cloudflare Worker. iOS doesn't let any app read SMS, so this is the supported route.
- **Parsing:** server-side rules for Indian bank and card SMS (Federal, Canara, HDFC, ICICI, Yes Bank, Axis, IDFC First and more). OTPs, promos and reminders are thrown away and never stored. Anything unclear goes to **To check** instead of being guessed.
- **Data:** stays in a D1 database in your Cloudflare account, behind a six-digit passcode. The Shortcut uses its own revocable key.

## Stack

React 19 + Vite, served as static assets by a Cloudflare Worker (Hono API) with D1. Motion for animation. Fonts: Anek Latin (Ek Type) and Tiro Devanagari Hindi (Latin), self-hosted.

```
worker/      API: auth, SMS ingest, transactions, accounts, settings
shared/      SMS parser, categoriser, period maths, types (used by worker and app)
src/         the app
migrations/  D1 schema
tests/       parser tests (vitest)
```

## Run locally

```bash
npm install
```

```bash
npm run db:migrate:local
```

```bash
npm run dev
```

Open http://localhost:5178 and choose a passcode. To fill the local database with a month of synthetic SMS, run `node scripts/seed-local.mjs` while the dev server is up. It only runs against localhost and uses its own throwaway passcode, which replaces whatever you set locally.

```bash
npm test
```

## Deploy

You need a Cloudflare account and `npx wrangler login` once. Then:

```bash
npm run deploy
```

On the first deploy Wrangler creates the `kanaq-db` database for you, then the schema is applied and the Worker goes live at `https://kanaq.<your-subdomain>.workers.dev`. Open that address on your iPhone, choose your passcode straight away, then tap **Share → Add to Home Screen**.

## Connect your iPhone

In the app: **Settings → iPhone capture** walks through it and turns green when the first SMS arrives.

1. Tap **Add to Shortcuts**, open the download and tap **Add Shortcut**. When a ready-to-go copy exists for your current key, it already contains your key and address. Build or refresh it on a Mac with `python3 scripts/build-shortcut.py https://<your-address> --personal`; it is stored in your D1 database (not the repo) and served only to a signed-in session while that key is current. Otherwise the app offers the keyless `public/KanaQ.shortcut` (rebuild with the same command minus `--personal`) and you paste your key into its first Text box.
2. **iOS 27:** open the KanaQ shortcut, pull up the **Search** panel and add the trigger **When I receive a message**. Change **Sender is** to **Message contains** `debited`; under the arrow next to **where**, keep **Automation** on and turn **Confirm Before Run** off. Add a separate trigger for `credited` and for `spent` (filters inside one trigger must all match).
   **iOS 26 or earlier:** Automation tab → **+** → **Message** → Message Contains `debited` → **Run Immediately** → **Next** → pick **KanaQ**; once per word.
3. Test: open the KanaQ shortcut and tap ▶. It sends an empty check-in (nothing is stored) and the setup page turns green. The shortcut only ever sends the message its trigger hands it; it never reads the clipboard.

Only SMS that arrive after setup are captured. Use **Settings → Paste old SMS** to backfill.

## Tuning the parser

Paste a real message into **Paste old SMS** and press **Read them** to see exactly what KanaQ understood, without saving. To teach the parser a new format, add the (masked) message to `tests/parser.test.ts` with what it should read, then adjust `shared/parser.ts` until `npm test` passes.
