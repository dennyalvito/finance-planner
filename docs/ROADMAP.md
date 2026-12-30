# Coin roadmap

## Epic 1 · Ledger foundation

- [x] Page through transactions, categories and budgets in stable order. Treat an incomplete read as an error.
- [x] Validate positive whole rupiah and transaction inputs in both adapters.
- [x] Share calendar period logic across screens and test the Jakarta date boundary.
- [x] Add optional merchant, source, reference and import identity. Keep older guest rows readable.
- [x] Search transactions by merchant, category, note, amount, source and reference.
- [x] Export active transactions as CSV or the full active ledger as JSON.
- [x] Review guest transactions and budgets before a confirmed, atomic copy. Preserve the original workspace and skip previously imported rows.
- [x] Cover cross-account isolation and retries with pgTAP.
- [ ] Verify the real Google OAuth round trip with a dedicated identity.
- [ ] Review and apply the migration before enabling the new account features on the hosted database.
- [ ] Define reauthentication and retention requirements for self-service account and data deletion.
- [ ] Persist a pending review queue for external sources separately from confirmed ledger rows.

### Preview checks

Run `pnpm build` and then `pnpm preview` to serve the completed PWA locally at `http://localhost:5000`. Use a clean environment without Supabase credentials for a guest-only preview.

[Mobile search](screenshots/search.png) · [Mobile export](screenshots/export.png)

1. Add an expense of Rp47.000 with Maple Cafe under Store or person. On mobile, expand More details.
2. Open History. Search for Maple or Rp 47.000 and combine it with the Expense filter. Confirm that the summary follows the visible results.
3. Open Settings and try both downloads. CSV contains all transactions for this workspace, regardless of the current search. JSON includes categories and budgets. Keep the files private.
4. On a separate test backend, sign in, open Settings and select Import guest data. Cancel once, verify the account is unchanged, then confirm. Retry and check that no entries are duplicated. Sign out to recover the device workspace.

### Deployment

Start feature and fix branches from `dev` and target `dev` in pull requests. Each push to `dev` updates its Vercel Preview branch URL. Feature pushes skip Git deployments. After testing, release through a separate pull request from `dev` to `main`, which deploys production.

Preview builds default to guest mode. For authenticated testing, configure a dedicated test Supabase project, its credentials scoped to Preview, and the branch URL as an approved redirect before enabling COIN_PREVIEW_CLOUD=1 for dev only.

Before merging into main, apply 20260910120000_ledger_import.sql in staging, run the database and authenticated browser tests, then schedule the production migration before the updated client reaches main. The migration is additive. The old client can still read existing columns. The new import RPC and merchant writes require the new schema.

## After the foundation

1. Validate one bank's forwarded transaction format with synthetic fixtures, authenticated delivery and a review queue. Avoid storing raw messages.
2. Add available funds, payday, reserved bills and savings commitments before computing daily allowances and purchase scenarios.
3. Expand the mobile UI with a financial calendar, receipt and screenshot review, then opt-in weekly insights.
4. Keep the web app and add Capacitor for Android widgets. Define an opt-in summary cache with an expiry and logout cleanup before enabling widgets.

## Epics 2 and 3 · Daily spending and activity

- **Home** offers an optional daily budget. Tap the info icon beside Left today for the calculation. Expand spending progress for the score. Confirm the current amount available across the accounts you track. Enter monthly income only to compare the planned savings rate. The app never adds income on a schedule. Record received income before confirming the new balance.
- **Can I afford it?** runs a simulation. Save one idea or review a draft. Only submitting the expense changes the ledger.
- **History** lists searchable transactions. Calendar shows daily totals, intensity, scheduled monthly bills and payday. Pick a date to filter entries and add one for that day. Tap a transaction name to inspect, edit or repeat it. Repeated purchases use today's date and a new identity.
- **Budgets** supports read-only month history. The header eye masks rupiah amounts until revealed or reloaded. Charts, percentages, dates, and notes remain visible. Exports still contain the original values. The profile avatar opens account settings.

### Date filters and privacy checks

- In Home or History, choose Custom and open From. Drag across dates in either direction and apply the range. Use From and To separately for dates in different months.
- The overview trend uses daily totals for up to 62 days and monthly totals for longer periods. Only transactions inside the selected dates count.
- Search for a merchant, hide amounts, and confirm that the same transactions remain visible with masked amounts. Reveal amounts and check that the search and date filter are unchanged.

### Calculation rules

The device calendar determines today. For payday 29–31, use the last day of shorter months. The plan expires at the start of payday. Renew it with the actual funds available, even when income is late. The confirmed amount already includes entries on the setup date. Later net ledger changes dated from setup through today adjust that balance. Reconcile the balance after importing historical data or entering previously accounted transactions.

Subtract savings, minimum balance and unpaid scheduled bills due from setup through the day before payday. Mark a bill paid in Edit budget after recording the expense. The check mark releases its reserve without adding a second transaction. Daily allowance divides spendable funds at the start of today by remaining days including today, rounds down to whole rupiah and deducts recorded spending today. Negative allowances display as zero. A reserve shortfall is shown separately.

The score measures spending pace against elapsed time since setup, with a penalty for a reserve shortfall. Weekly figures reflect recorded activity only. Projections use the recent daily average, exclude anticipated income and start with tomorrow. No external AI service receives the ledger.

### Deployment

Apply `20260911120000_spending_plans.sql` after the ledger migration before enabling account mode. Plans are stored separately per authenticated user under RLS. Guest plans stay in Dexie settings. Guest ledger imports and CSV/JSON ledger exports exclude plan settings. Preview defaults to guest mode.

[Home](screenshots/plain-home.png) · [Daily budget calculation](screenshots/plain-calculation.png) · [History](screenshots/plain-activity.png) · [Purchase check](screenshots/purchase.png) · [Calendar](screenshots/calendar.png)

## Epic 4 · Scan a receipt or payment screenshot

Open **+ → Scan receipt or screenshot**. Take a photo on a supported phone or choose a JPG, PNG or WebP file up to 12 MB. Keep the store, date and total in view.

Coin loads the Indonesian OCR engine and model from this site on demand. Plan for an internet connection when scanning. The image and raw text stay in memory on the device. Only the fields you save go to the usual guest or account storage, including the receipt or screenshot source. There is no new schema or AI service.

Check the amount, date, store or recipient, transaction type and category. The scanner suggests whole rupiah and dates from the image. You choose the category and whether money came in or went out. If the same type, date and amount already exist, check History before choosing **Save anyway**. Two separate purchases can match.

[Choose a photo](screenshots/scan-choose.png) · [Review](screenshots/scan-review.png) · [Duplicate warning](screenshots/scan-duplicate.png)
