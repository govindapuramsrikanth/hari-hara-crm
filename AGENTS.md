# Working on Hari Hara Machinery CRM

This guide applies to the whole repository. The CRM helps machinery sellers turn
enquiries into scheduled follow-ups, quotations and recorded sales. Each invited
business owns a separate workspace. Read [README.md](README.md) for user flows
and [HACKATHON.md](HACKATHON.md) for the demo and first deployment.

## Start locally

Run commands from the repository root. Use Node.js 24 or newer for the SQLite
test harness. These examples use Windows PowerShell. On macOS or Linux use
`npm` and `npx` in place of `npm.cmd` and `npx.cmd`.

```powershell
npm.cmd run install:ci
npm.cmd run demo:training
```

Open http://127.0.0.1:8787 and create a temporary owner account. Training creates
a fresh local D1 store with 15 fictional leads on each launch. Never call or
message sample numbers. For a persistent local workspace use `npm.cmd run demo`
instead. Both commands build and apply local migrations. Set
`$env:DEMO_PORT='8789'` to change the port. Stop the preview with Ctrl+C before
rebuilding because Windows may lock files in `dist/`.

## Find the code

| Area | Start here |
| --- | --- |
| React sign-in, workspace and owner tools | `app/page.tsx`, `app/workspace.tsx`, `app/team.tsx`, `app/subscriptions.tsx` |
| Sessions, invites, subscription access and recovery | `app/auth.ts`, `app/api/account/route.ts`, `app/passwords.ts` |
| Capture, callbacks, pipeline and reports | `app/capture.ts`, `app/crm-model.ts`, `app/sales.tsx` |
| Workspace reads and writes | `app/workspace-data.ts`, `app/api/crm/route.ts` |
| Pricing, quotation snapshots, PDF and Excel | `app/pricing.ts`, `app/quote-document.ts`, `app/quote-pdf.ts`, `app/business-export.ts` |
| Optional AI drafts | `app/call-notes.ts`, `app/api/call-notes/route.ts` |
| Cloudflare D1 schema and migrations | `db/schema.ts`, `drizzle/`, `drizzle.config.ts` |

## Make changes

- Check `git status -sb` first. Preserve unrelated edits. Follow the surrounding
  TypeScript style and keep business rules in shared, testable modules.
- The app uses React with Vinext on Cloudflare Workers. Keep browser code free
  of server secrets. Validate request bodies with Zod, check writes with
  `safeWrite`, and use bound SQL parameters.
- Derive workspace scope from `currentUser(request)`. Its `userId` identifies
  the workspace and `accountId` identifies the login. Scope reads, changes,
  joins and exports to the workspace. Preserve revision checks on edits.
- Only the original owner manages invitations, business access and receipts.
  Other owners manage their own business. Enforce permissions on the server.
  Keep suspended and expired accounts out of protected routes.
- Normalize Indian phone numbers before duplicate checks. Group callbacks in
  Asia/Kolkata. Keep saved quote prices and terms independent of later settings.
  Record subscription receipts in paise and keep payment entry separate from
  access renewal.
- Preserve manual review of AI drafts and WhatsApp messages. Opening a draft
  does not count as sending. Keep manual workflows usable without an AI key.
- Never commit or print credentials, recovery codes, private customer details,
  production exports or database dumps. Use fictional fixtures. Keep
  `BREVO_API_KEY`, `RECOVERY_FROM` and `OPENAI_API_KEY` in server configuration.
  Use simulated delivery in tests. Keep recovery codes single-use, time limited
  and attempt limited. Revoke existing sessions after a password change.

## Verify the change

Run the relevant checks below for code changes. Add regression cases for
changed behavior. Report commands run, failures and any unverified behavior.

```powershell
npm.cmd test
npm.cmd run test:access
npm.cmd run lint
npx.cmd tsc --noEmit --incremental false
npm.cmd run build
git diff --check
```

`test:access` exercises the route handlers with in-memory SQLite. It covers
workspace isolation, permissions, exports, subscriptions and account recovery.
The standalone `tests/access.mjs` creates accounts and data. Run it only against
a fresh empty verification instance on port 8789 with `CRM_TEST_DB=1`.

For UI changes, check 360px and 390px widths and desktop. Exercise the affected
flow with keyboard and touch. For a full smoke test, add a Justdial lead, catch
a duplicate, preview a Telugu draft, schedule a callback, download a quotation,
record Won or Lost, check the source report and export Excel.

## Database and release workflow

1. Edit `db/schema.ts` and run `npm.cmd run db:generate -- --name short_description`.
   Review generated SQL, snapshot and journal together. Preserve applied
   migrations. Test a fresh local database and an upgrade with representative
   fictional data before touching production.
2. For an authorized deployment, verify the target Worker and D1 binding
   `DB`, back up D1 and review pending migrations. A build regenerates
   `dist/server/wrangler.json` with placeholders. Use a verified private
   deployment configuration and preserve existing secrets. Never deploy
   `demo.json`, set `CRM_LOCAL_SETUP` in production or seed live customer data.
3. Follow the deployment steps in [HACKATHON.md](HACKATHON.md). Bootstrap the
   original owner only on an empty installation. After deployment verify
   HTTPS, disabled public setup and anonymous denial on `/api/crm` and
   `/api/export`. Distinguish simulated tests from live delivery checks.
4. Review the staged diff and run `git diff --cached --check`. Keep commits
   focused. Publish only to the requested destination and verify the remote
   commit after pushing. GitHub publication and Worker deployment are separate.
