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

1. Add an expense of Rp47.000 with merchant Maple Cafe. On mobile, expand More details.
2. Open Transactions. Search for Maple or Rp 47.000 and combine it with the Expense filter. Confirm that the summary follows the visible results.
3. Open Preferences and try both downloads. CSV contains all transactions for this workspace, regardless of the current search. JSON includes categories and budgets. Keep the files private.
4. On a separate test backend, sign in, open Preferences and select Review guest data. Cancel once, verify the account is unchanged, then confirm. Retry and check that no entries are duplicated. Sign out to recover the device workspace.

### Deployment

Start feature and fix branches from `dev` and target `dev` in pull requests. Each push to `dev` updates its Vercel Preview branch URL. Feature pushes skip Git deployments. After testing, release through a separate pull request from `dev` to `main`, which deploys production.

Preview builds default to guest mode. For authenticated testing, configure a dedicated test Supabase project, its credentials scoped to Preview, and the branch URL as an approved redirect before enabling COIN_PREVIEW_CLOUD=1 for dev only.

Before merging into main, apply 20260910120000_ledger_import.sql in staging, run the database and authenticated browser tests, then schedule the production migration before the updated client reaches main. The migration is additive. The old client can still read existing columns. The new import RPC and merchant writes require the new schema.

## After the foundation

1. Validate one bank's forwarded transaction format with synthetic fixtures, authenticated delivery and a review queue. Avoid storing raw messages.
2. Add available funds, payday, reserved bills and savings commitments before computing daily allowances and purchase scenarios.
3. Expand the mobile UI with a financial calendar, receipt and screenshot review, then opt-in weekly insights.
4. Keep the web app and add Capacitor for Android widgets. Define an opt-in summary cache with an expiry and logout cleanup before enabling widgets.
