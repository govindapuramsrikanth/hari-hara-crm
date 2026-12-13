import {defaults} from "./quote-defaults";
import type {Settings} from "./pricing";
import type {Workspace} from "./crm-model";

export async function readSettings(db:D1Database,owner:string) {
  const row=await db.prepare("SELECT revision,settings FROM quote_settings WHERE owner=?").bind(owner).first<{revision:string;settings:string}>();
  return {settings:row ? JSON.parse(row.settings) as Settings : defaults,settingsRevision:row?.revision??""};
}

export async function readWorkspace(db:D1Database,workspace:string) {
    const [leads, quotes, activity, scheduled] = await db.batch<Record<string, unknown>>([
      db.prepare(`SELECT id, name, phone, source, location, language, interest, notes, stage, lost_reason AS lostReason, quote_sent_at AS quoteSentAt, due, due_time AS dueTime, next_action AS nextAction,
        first_reply AS firstReply, campaign, content_url AS contentUrl, created, updated, revision
        FROM leads WHERE owner = ? ORDER BY updated DESC`).bind(workspace),
      db.prepare(`SELECT id, lead_id AS leadId, customer, phone, location, machine, quantity,
        unit_price AS unitPrice, snapshot, catalog_prices AS catalogPrices, terms, created FROM quotes WHERE owner = ? ORDER BY created DESC`).bind(workspace),
      db.prepare(`SELECT id, lead_id AS leadId, kind, note, due, created
        FROM activity WHERE owner = ? ORDER BY created DESC`).bind(workspace),
      db.prepare(`SELECT id, lead_id AS leadId, quote_id AS quoteId, scheduled_at AS scheduledAt, message, status, revision,
        approved_at AS approvedAt, approved_phone AS approvedPhone
        FROM scheduled_followups WHERE owner = ? ORDER BY scheduled_at`).bind(workspace),
    ]);
    const records = quotes.results.map(quote => ({ ...quote,
      snapshot: typeof quote.snapshot === "string" ? JSON.parse(quote.snapshot) : null,
      catalogPrices: typeof quote.catalogPrices === "string" ? JSON.parse(quote.catalogPrices) : null,
    }));
    return { ...await readSettings(db,workspace), leads: leads.results, quotes: records, activity: activity.results, scheduled: scheduled.results } as unknown as Workspace;
}
