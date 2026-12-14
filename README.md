# Hari Hara Machinery CRM

Track enquiries, schedule callbacks, review WhatsApp drafts, prepare numbered
quotations and compare sales by lead source. Built with React, TypeScript,
Vinext and Cloudflare D1.

This public demo uses a generic machine illustration and contact placeholders.
It contains no production database. Confirm contact details, prices and machine
specifications before sharing any quotation or message with a buyer.

## Local demo on Windows

Use Node.js 22.13 or later and npm. From this checkout run:

```powershell
npm.cmd run install:ci
npm.cmd run demo
```

Open http://127.0.0.1:8787 after Wrangler reports ready. Stop with Ctrl+C.
Run the demo command again after edits. It builds the app, applies pending
Drizzle migrations to local D1 in `.wrangler/demo`, and starts a loopback-only
preview. The first run starts empty. Use fictional records only.

On the first visit create one owner and one staff account with distinct
emails and passwords of 12 to 128 characters. Sign in with either account.
Both see the same sales records. The owner manages staff, prices, terms
and the Excel export. Disabling staff or resetting their password revokes
their sessions. Sessions expire after eight hours.

Keep the demo on loopback. Never deploy the generated demo entry or expose
the setup screen through a tunnel. For a walkthrough, tests and hosted
setup see [HACKATHON.md](HACKATHON.md).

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
was sent. The CRM stores staff confirmation, with no delivery tracking.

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
