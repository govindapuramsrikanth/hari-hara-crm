# Hari Hara Machinery CRM

Track enquiries, schedule callbacks, review WhatsApp drafts, prepare numbered
quotations and compare sales by lead source. Built with React, TypeScript,
Vinext and Cloudflare D1.

This public demo uses a generic machine illustration and contact placeholders.
It contains no production database. Confirm contact details, prices and machine
specifications before sharing any quotation or message with a buyer.

## Why the CRM changed

A machinery enquiry can arrive twice through different channels while an older buyer waits for a callback. Following the prototype review, the CRM now checks normalized mobile numbers, groups overdue tasks in India time and keeps a buyer timeline. Saved quotes preserve the prices used at creation. Outcome reports connect wins and losses to the original source. Each business has its own owner and private workspace.

## Local demo on Windows

Use Node.js 24 or newer and npm for the app and SQLite tests. Verified here with Node 26.13.1. From this checkout run:

```powershell
npm.cmd run install:ci
npm.cmd run demo
```

Open http://127.0.0.1:8787 after Wrangler reports ready. Stop with Ctrl+C.
Run the demo command again after edits. It builds the app, applies pending
Drizzle migrations to local D1 in `.wrangler/demo`, and starts a loopback-only
preview. The first run starts empty. Use fictional records only.

On the first visit create an owner account with an email and a password of 12 to 128 characters. Existing owners can use their current credentials. Sessions expire after eight hours. Staff sign-in, existing staff sessions and staff management are disabled. Stored staff accounts and business records are preserved.

Keep the demo on loopback. Never deploy the generated demo entry or expose
the setup screen through a tunnel. For a walkthrough, tests and hosted
setup see [HACKATHON.md](HACKATHON.md).

## Invite another business

The original owner can open **Owner tools → Invite a business owner**, enter the buyer's email and generate a one-time code. Choose **Copy invitation** and send it directly to the buyer at that email. The CRM does not send email. Codes expire after 48 hours. Generating another code for the same email replaces the old one. Revoke pending code cancels an unused invitation only.

Buyers open the sign-in page, choose **Have an invitation? Create business account**, enter the business name, invitation code and invited email, and choose a password of at least 12 characters. They then sign in with their own credentials. They should review machine prices, tax and terms under Business settings before issuing quotes.

The businesses share one deployment and D1 database with workspace-scoped records. Buyers cannot issue invitations. Invitation emails and payment collection are manual. Keep the original owner's credentials private and use the live HTTPS URL for buyers.

## Repeatable judge walkthrough

Stop any running preview with Ctrl+C before rebuilding. On Windows a running server can lock the build folder and leave assets unavailable. If this happens, stop the server and repeat the command.

After installing dependencies, run this from the repository root in PowerShell.

```powershell
$env:DEMO_PORT='8789'
npm.cmd run demo:training
```

Open http://127.0.0.1:8789 and create a temporary owner account using an invented email such as owner@example.invalid and a unique password. Each launch creates a new local database under the ignored .wrangler/verification-* folders, applies migrations 0000 through 0012 and seeds 15 fictional buyers from examples/demo.csv. Dates are relative to today in India. This leaves the regular database untouched. Never call or message the example numbers.

1. Quick Add a Justdial enquiry for Demo Asha using the example below. Close the details and add it again without +91 to see duplicate prevention.
2. On a narrow screen, find Demo buyer 2 under Today → Overdue. Preview WhatsApp in Telugu and close without sending.
3. Log outcome, enter a fictional call note and schedule Prepare quotation for tomorrow. Save and check the timeline.
4. In Owner tools → Business settings fill the fictional terms and tax, then save. In Leads open Demo buyer 2, create and save a quotation and download the PDF.
5. Check Reports → All time. Log Won for Demo buyer 2 and verify WhatsApp moves from zero wins to one of four. Use Owner tools → Export Excel to download the workbook.

The local wrapper sets CRM_LOCAL_SETUP for loopback setup and binds DB to local D1. DEMO_PORT defaults to 8787. CRM_TEST_DB=1 selects a fresh empty verification database for the access suite. The training command skips the optional .env.calls file. No key is needed. To return to the regular demo, stop training, set the desired port and run npm.cmd run demo.

Run npm.cmd test, npm.cmd run test:access, npm.cmd run lint, node_modules/.bin/tsc.cmd --noEmit --incremental false and npm.cmd run build to check a checkout. See [verification and hosting notes](HACKATHON.md) for details.

These checks use fictional data and simulated provider responses. Physical phone testing, printing and live AI quality remain unverified. Live marketplace intake, automated campaigns, scoring and service management are future work.

## Capture enquiries

Choose **Quick Add** and enter a name, an Indian mobile number and a source.
Open **More details** for city, preferred language, machine and notes.
Justdial is the default source for quick entry and pasted enquiries.

In **Import leads**, paste labelled enquiries or upload the
[fictional sample CSV](public/sample-leads.csv). For example:

```text
Name: Demo Asha
Mobile: +91 90000 00001
City: Hyderabad
Requirement: Machine demo
```

Check the editable preview before saving. Use UTF-8 CSV with name, phone
and source. Optional columns are city, language, product and notes.
Unmatched products appear in notes. Keep batches within 200 rows and 500 KB.
Rows save individually. Review the counts and retry failed rows after
refreshing. Existing numbers are skipped and can be opened for editing.
This is manual capture. No marketplace connection or messages are initiated.

Run parser tests with `node --experimental-strip-types --test tests/capture.test.mjs`.
If port 8787 is busy, set `$env:DEMO_PORT='8788'` before starting the demo.

## Daily follow-ups

**Today** groups active buyers by their earliest open task in Asia/Kolkata.
Past times appear in Overdue, including earlier today. Callbacks without
a time remain due through the end of their India calendar day. Each buyer
appears once. If a buyer also needs first contact, the card says so.
Future work stays in Follow-ups. Won, Lost and Do not contact are excluded.

Use **Call** to launch the dialer or **WhatsApp** to review and edit a
Telugu, Hindi or English draft. Opening a link never logs a contact.
Confirm a first reply only after sending it yourself. Scheduled quotation
messages retain their separate review and approval step.

Use **Log outcome** to record the channel, outcome, notes and an optional
next action with date and IST time. A new outcome replaces the prior callback.
The timeline shows recorded activity and saved quotations. The local demo
applies migration 0003 on startup, adding nullable time and action columns.

Run all regression tests with `node --experimental-strip-types --test tests/*.test.mjs`.

## Pipeline and source reporting

Open **Pipeline** to update a buyer's outcome. Awaiting callback and Call
later are grouped under Contacted with the original labels preserved.
Demo booked and Do not contact have their own groups. Lost requires a
reason and accepts an optional note. The timeline retains prior outcomes.

Saving a quotation counts the lead as quoted. To record sending it, choose
Quote Sent after sharing it or confirm the approved scheduled quotation
was sent. The CRM stores owner confirmation, with no delivery tracking.

**Reports** shows all enquiries by default. Choose a week to see buyers
added Monday through Sunday in India time and their current outcomes.
Each lead counts once per metric, even with multiple quotations. Win rate
is current wins divided by enquiries, with zero for an empty period.
Source spend is unavailable, so the report does not estimate financial ROI.
The local demo applies migration 0004 for the loss reason and quote send
timestamp. It preserves earlier quotes, activities and market data.

## Quotations

Open **Quotations → Quote settings** to set seller details, GSTIN, HSN,
GST percentage, inclusive or exclusive catalog prices, model names and
standard terms. Only the owner can change these shared settings.

Use **Fill fictional demo terms & tax** only for a demonstration. The sample
values are invented. Clear the demo fields and enter owner-confirmed values
before issuing quotes. Missing configuration marks new documents as drafts.
The five models share one HSN and tax rate. Confirm the 0.5 HP model name
against the actual catalog. Unconfirmed output and yield figures are omitted.

1. Open a buyer and choose **New quotation**. Pick one machine or all models
   as alternatives. Select the applicable tax breakdown.
2. For one model, enter quantity, unit price and a flat line discount in INR.
   Prices and discounts use paise. The discount reduces the line subtotal
   before the app extracts included GST or adds exclusive GST. For a split
   with an odd number of paise, the second component gets the extra paise.
3. Review the totals and terms, then save. Migration 0005 stores the
   settings and calculated lines with each new quote. Earlier records use
   their original prices and notes without backfilling current terms.
4. Use **Download PDF** or **Print**. **Share on WhatsApp** opens an editable
   draft. Attach the downloaded PDF manually. The app has no public quote
   URL and does not send a message or confirm delivery automatically.

## Optional call-note drafts

For local use, create a private `.env.calls` in the project root containing `OPENAI_API_KEY=your-key` and restart `npm run demo`. Git ignores this file. For a hosted Worker, configure OPENAI_API_KEY as a server secret. Never paste keys into notes or commit them.

In Log Outcome, remove private information from the notes before selecting **Summarize call notes**. The server filters known lead identifiers and common contact patterns, then sends the filtered notes, language and possible date to OpenAI. Filtering can miss details in free text. Use manual notes for sensitive conversations.

Check the summary, next action and unsent message against the call. The date helper recognizes a single unambiguous YYYY-MM-DD date or supported relative day in India. Apply the suggested method separately and verify the date and time in the schedule fields. Discarding the draft leaves manual scheduling fields as displayed. Review and save to include the edited texts in the activity history and exports. Nothing is sent automatically.

Without a key or if generation fails, use the editable template, manual notes and scheduling. The automated provider tests use simulated responses.

## Manage business access

Only the original owner sees **Owner tools → Manage businesses**. Search registered buyers by seller name or email. New accounts start with no expiry. Set an inclusive date in India time, or clear the date and save for unlimited access. Renew 30 days extends an active dated period by 30 days. Otherwise it sets a 30-day period including today. No payment is collected.

Suspension signs the buyer out on the server and preserves their data. Reactivation keeps the existing expiry. If the account also expired, renew it separately. The buyer must sign in again. Use Refresh businesses to load current status. This dashboard does not grant access to buyer records.

## Subscription payments

The original owner can open **Subscriptions** to see INR payments received this calendar month and all time. Amounts are stored in paise. Enter payments manually after receiving them. Filter history by business and void mistakes to exclude them from revenue while retaining the record. This does not issue refunds, collect money or change access dates.

Renewal reminders appear on the page for unsuspended buyers who have expired or whose last day falls within the next seven days, including today. Dates use India time. Use Owner tools to renew separately and refresh subscriptions after changes. No messages are sent.

## Account passwords

Use Owner tools → Change password with the current password. Save the new password privately. Old credential files are not automatically updated. A successful change or reset signs out every session for that account.

To activate Forgot password, verify the sending address in Brevo and create a dedicated transactional email API key. In Cloudflare Workers → hari-hara-crm → Settings → Variables and Secrets add BREVO_API_KEY and RECOVERY_FROM as secrets. RECOVERY_FROM is the verified sender address only. Deploy the settings and request a code using a registered email you control. Do not paste keys, passwords or codes in chat, issues or Git.

The app sends the recipient address and code through Brevo. Six-digit codes are stored as salted digests, valid once for 15 minutes with five attempts. Requests are limited to one per minute and five per hour per account. Only the newest code works. Without the sender and key, the reset page explains that delivery is unavailable. Local automated tests use a simulated sender.
