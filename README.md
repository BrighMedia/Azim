# SS Tradings ERP

Web ERP for S.S Tradings (rice and jaggery), built to replace Vyapar. Next.js 15 + Postgres on Supabase.

## What it does

| Area | Notes |
|---|---|
| Billing | Sales, purchases, purchase orders. Keyboard-first entry, party-wise rates fill in automatically and are remembered, Coolie charge, edit and cancel, live receipt preview |
| Printing | 80 mm / 58 mm thermal and A4. Browser print dialog works everywhere; USB (WebUSB) and Bluetooth (Web Bluetooth) print directly with auto-cut in Chrome and Edge |
| Money | Payments in and out (with discount), expenses by category, cash / UPI / cheque book |
| Parties | Live balances, account statement, A4 statement print |
| Stock | Stock is **derived** from bills and adjustments, so it cannot drift. Adjust, physical count, below-zero alerts |
| Reports | Profit (estimated from latest costs), cash, what is owed with ageing, sales trends, stock cover; plus tables and CSV: day book, sales by item / party, purchases by item, cash and UPI book, expenses, outstanding, stock, period summary. CSV download |
| Roles | `owner` sees everything, `billing` sees sales, payments, parties, items only |

### Extra features beyond Vyapar

1. **Daily WhatsApp report** (`/whatsapp`, `/api/daily-report`): sales, money in, purchases, expenses, dues, stock alerts in one message. Open it in WhatsApp in two taps, or let n8n send it every night.
2. **Payment reminders** (`/reminders`): everyone owing above a threshold, one tap opens WhatsApp with the message ready, phone numbers can be added inline (only 20 of 384 parties had one in Vyapar), and every reminder is logged.
3. **Day close** (`/day-close`): count the drawer and UPI, compare with the books, keep a history of differences.
4. **Data clean-up tools** (`/items/count`, `/items/cleanup`): physical stock count that stores only the difference, duplicate item detection and merge.

## Setup

### 1. Database

Create a **new** Supabase project for this app (do not reuse another client's project) and apply the three files in `supabase/migrations/` in order:

1. `0001_init.sql`: tables, views, row level security.
2. `0002_lockdown.sql`: removes all access for the public API roles. Supabase publishes the `public` schema over a REST API, and views bypass row level security unless told otherwise, so this step matters.
3. `0003_function_hardening.sql`: pins function search paths and closes Supabase's helper function to the API.

Supabase's security advisor should then show only "RLS enabled, no policy" (intended: no one but the server may read these tables).

### 2. Environment

Copy `.env.example` to `.env.local` and fill it in: the pooler URL (Supabase, Connect, Transaction pooler), project URL, publishable key, service role key, `OWNER_EMAIL`, `REPORT_TOKEN`.

### 3. Load the Vyapar data

```bash
npm install
python3 -I scripts/vyapar_to_sql.py BACKUP.vyb ~/ss-seed        # writes SQL chunks outside the repo
DB_PASSWORD='your database password' node scripts/load.mjs ~/ss-seed --ref PROJECT_REF --region ap-northeast-2
```

The loader finds the Supabase pooler address itself (no URL editing or encoding needed), loads all-or-nothing, then reconciles. `DATABASE_URL='postgres://...'` works too.

The loader checks party balances and item stock against the figures Vyapar itself stored. For the 25 Nov 2026 backup the result is **384 of 384 parties and 68 of 68 items matching, 0 mismatches**. It refuses to run twice.
The seed folder holds customer data: the converter refuses to write inside this repository, and `seed-data/` is git-ignored.

### 3a. Updating from a newer Vyapar backup

While Vyapar and the ERP run side by side, bring the ERP up to date without touching anything made in the ERP:

```bash
python3 -I scripts/vyapar_delta.py OLD.vyb NEW.vyb ~/ss-delta      # OLD = the backup loaded last time
DB_PASSWORD='your database password' node scripts/apply_delta.mjs ~/ss-delta --ref PROJECT_REF --region ap-northeast-2
```

New Vyapar entries are added, entries edited in Vyapar are updated, entries deleted in Vyapar are marked cancelled (never erased), and new or changed party rates are applied. Everything made in the ERP is left alone. The result is checked against the party balances and item stock Vyapar stored in the NEW backup (ignoring ERP-made entries); if anything differs, the whole update is undone. Safe to run twice. Next time, use this NEW backup as OLD.

### 3b. First login

In Supabase, Authentication, Users, **Add user** with the email you put in `OWNER_EMAIL` (tick auto-confirm). In Authentication, Sign In / Providers, **turn off "Allow new users to sign up"**. The first sign-in with `OWNER_EMAIL` becomes the owner; everyone else is added from Settings.

### 4. Deploy on Vercel

Import the repository in Vercel, choose this branch, add the environment variables from `.env.example`, and deploy. `vercel.json` runs the app in Seoul (`icn1`), next to the database, because each page makes several database calls. Vercel's free plan is for non-commercial use; use a paid plan for the live business.

### 5. Run locally

```bash
npm install
npm run dev          # local, set AUTH_DISABLED=1 in .env.local to skip login (ignored in production)
npm run build && npm start
```

Deploy on Vercel with the same environment variables. Add billing logins from Settings.

### 5. Nightly WhatsApp report

In n8n: Schedule trigger, HTTP Request `GET https://YOUR-DOMAIN/api/daily-report?token=REPORT_TOKEN`, then a WhatsApp node sending `{{$json.text}}`.

## Nightly job: backup and WhatsApp summary

`/api/cron/nightly` runs every night at about 9 pm India time (Vercel Cron in `vercel.json`, or `netlify/functions/nightly.mjs` on Netlify). It saves a full backup inside the database (the newest 30 are listed under Settings › Backup with a Download button) and, when WhatsApp is set up, sends the owner the day's summary.

* Vercel: add `CRON_SECRET` (any long random text) to the project's environment variables. Vercel sends it with each cron call.
* Netlify: uses the existing `REPORT_TOKEN`.
* WhatsApp summary (optional): set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `OWNER_WHATSAPP` (e.g. 919876543210) and `WHATSAPP_TEMPLATE`. Create a Utility template in WhatsApp Manager with this body and get it approved:
  `S.S Tradings daily report for {{1}}. Sales: {{2}}. Money in: {{3}}. Spent: {{4}}. To collect: {{5}}. Note: {{6}}`

## Prices and units

* New prices (Stock › Edit list, Stock › Weekly rates, item panel) apply to bills made after the change. Bills already made never change. A party's remembered rate older than the item's last price change no longer fills in; once that party is billed at a special rate again, that rate is remembered again. Every change is kept in the item's Price history.
* An item can have a second unit (item page › Second unit), e.g. stock in Bag and sell loose in Kg. Each bill line picks its unit and the rate converts; stock always stays in the first unit.

## Speed

Every page makes **one** database trip (the home page used to make eighteen), connections are kept for five minutes, the login is checked with the public key built into the app, and a tap shows a progress bar at once. Estimates, parties and items open in a pop-up from the list, and printing uses the data already on screen. The one thing code cannot change is distance: Netlify's free plan runs the server in the US while the database is in Seoul, so each trip costs about a fifth of a second. Run the app in Seoul (Vercel `icn1`, see `vercel.json`) to remove that.

Login is checked from the signed token with no network call, shop and staff lookups are cached for a minute, pages run their queries side by side, and `netlify/functions/keepwarm.mjs` pings `/api/ping` every 5 minutes so the server is awake when someone opens the app (a cold start took about 3 seconds). Fonts are bundled, not fetched from Google.

## How Vyapar's data was mapped

* Party balance = sale balance - purchase balance - (payment in + discount) + (payment out + discount) - sale return + purchase return + opening balances.
* Stock = opening + added - reduced + purchases + sale returns - sales - purchase returns.
* One stray Vyapar entry (type 65, no ledger effect) is skipped.
* Invoice numbering continues from the most recent bill (the shop restarted its series in 2026).
* Names are only whitespace-normalised. Duplicates are left for the owner to merge in the app.
* Vyapar's audit trail and activity log (about 34,000 rows) are not imported.

## Known limitations

* Direct USB and Bluetooth printing is implemented but has not been tested against real printer hardware yet. The browser print dialog path is the reliable fallback.
* The billing form scrolls sideways on a phone. A card layout for phone billing is not built yet.
* Automatic WhatsApp sending needs a sender (n8n with the WhatsApp Cloud API or your provider). Until then the report and reminders open in WhatsApp for a manual send.
* No GST invoicing: the Vyapar account has GST switched off. The schema keeps GSTIN fields so it can be added.
