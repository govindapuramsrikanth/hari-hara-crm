# Hari Hara CRM | Hackathon demo

## The problem

A small machinery seller receives enquiries from several channels. Two people may call the same buyer while another waits for a first reply. The owner needs to know who needs a call, what was promised and which sources led to sales.

## Three-minute walkthrough

Follow the [training walkthrough](README.md#repeatable-judge-walkthrough). The training command loads 15 fictional leads with dates and stages. Importing the raw CSV alone creates new enquiries without the staged history.

For an optional payback example enter 50000, 100, 20, 8 and 200 in order. A daily surplus of INR 1,000 recovers INR 50,000 in 50 selling days.

## What Codex helped with

Codex reviewed the existing project against two business review documents, added the payback calculator, prepared synthetic enquiries and exercised account permissions and workbook contents using API tests. The optional Summarize call notes button sends filtered notes, language and a possible date to OpenAI. Use synthetic notes for the demo. Review and edit the draft before saving the outcome. Without a server key, demonstrate manual scheduling and the editable template instead.

## Verification

Use Node 24 or newer for the SQLite harness. After the locked install run:

~~~powershell
npm.cmd test
npm.cmd run test:access
npm.cmd run lint
node_modules/.bin/tsc.cmd --noEmit
npm.cmd run build
~~~

The access suite runs the actual route handlers with an in-memory SQLite adapter. To repeat against Wrangler, use a fresh terminal with port 8789 free. Set CRM_TEST_DB to 1 and DEMO_PORT to 8789 in the environment, then run npm run demo. Wait for the server and run node tests/access.mjs in a second terminal. This creates temporary accounts. Stop that server after testing.

Before showing the demo on a phone, check sign-in, navigation, import review, Today, Leads, Follow-ups, Pipeline, Reports, Owner tools and quote preview at 360 and 390 CSS pixels. Verify the keyboard leaves Save reachable and the PDF fits on paper. These are manual checks.

## Deployment for a new private workspace

The local demo is the default presentation option. Hosting requires a Cloudflare Workers environment with D1 access and a private HTTPS endpoint.

1. Build from a clean checkout. Create an empty D1 database. In the generated dist/server/wrangler.json set a unique worker name, replace the placeholder database name and ID under binding DB, and set its migrations_dir to ../../drizzle. Preserve the generated asset paths and compatibility settings. Repeat after every build.
2. From the repository root run the following with your authenticated Wrangler account. Confirm the target database before applying changes. Use your own email instead of the example.

~~~powershell
npx wrangler d1 migrations apply DB --remote --config dist/server/wrangler.json
node scripts/create-owner.mjs owner@example.com
~~~

3. Save the generated password privately. Use the printed SQL path in place of OWNER_SQL_PATH below. It contains a salted password digest and creates an owner only if accounts is empty. Verify one insertion. The owner starts in a new workspace. Existing data associated with earlier identities requires a separate migration.

~~~powershell
npx wrangler d1 execute DB --remote --config dist/server/wrangler.json --file OWNER_SQL_PATH
npx wrangler deploy --config dist/server/wrangler.json
~~~

4. Use the standard worker entry. Keep CRM_LOCAL_SETUP unset and never deploy demo.json. Confirm anonymous requests cannot read records, then sign in as owner. Test sign-out and verify staff cannot sign in. Back up D1 before upgrades. For rollback restore the prior worker and a compatible database backup.

## Scope and limits

One workspace per invited business, with invitations controlled by the original owner. Lead intake is manual, paste or CSV. WhatsApp requires human review and manual PDF attachment. Live lead feeds, automatic sending, AI scoring, call transcription, payment collection and warranty automation are future work. Confirm real prices, taxes, model specifications and promises with the business before live use. No real conversion improvement has been measured.
