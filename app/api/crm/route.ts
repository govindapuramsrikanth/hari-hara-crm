import { normalizePhone } from "../../capture";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { getChatGPTUser } from "../../chatgpt-auth";
import { machines } from "../../catalog";
import { afterDays, closed, indiaDay, languages, outcomes, reasons, sources, stages, type Stage } from "../../crm-model";
import { secureLink } from "../../market-model";

export const dynamic = "force-dynamic";

const clean = (limit: number) => z.string().trim().max(limit);
const machineId = z.string().refine(value => machines.some(machine => machine.id === value));
const dateValue = z.string().date().refine(value => Number(value.slice(0, 4)) >= 1900 && Number(value.slice(0, 4)) < 2200);
const price = z.number().int().min(1).max(10_000_000);
const uuid = z.string().uuid();
const leadFields = {
  name: clean(100).min(1, "Enter the customer name."),
  phone: clean(32).transform(normalizePhone)
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid Indian mobile number.")),
  source: z.enum(sources), location: clean(160), language: z.enum(languages),
  interest: z.union([z.literal(""), machineId]), notes: clean(1500),
  campaign: clean(120).optional(), contentUrl: clean(500).refine(secureLink, "Use a full HTTPS link for the source post.").optional(),
};
const write = z.discriminatedUnion("action", [
  z.object({action: z.literal("lead"), id: z.string().uuid().optional(), revision: z.string().uuid().optional(), ...leadFields}),
  z.object({action: z.literal("quote"), id: z.string().uuid(), operationId: z.string().uuid(), machine: machineId,
    quantity: z.number().int().min(1).max(100), unitPrice: price, terms: clean(600)}),
  z.object({action: z.literal("catalogQuote"), id: uuid, operationId: uuid, prices: z.array(price).length(machines.length), terms: clean(600)}),
  z.object({action: z.literal("schedule"), id: uuid, scheduleId: uuid, scheduleRevision: uuid.optional(), quoteId: uuid,
    date: dateValue, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time."), message: clean(1500).min(1, "Enter the follow-up message.")}),
  z.object({action: z.literal("finishSchedule"), id: uuid, scheduleId: uuid, scheduleRevision: uuid, status: z.enum(["sent", "cancelled"])}),
  z.object({action: z.literal("approveSchedule"), id: uuid, scheduleId: uuid, scheduleRevision: uuid, phone: z.string().regex(/^[6-9]\d{9}$/)}),
  z.object({action: z.literal("reply"), id: z.string().uuid(), revision: z.string().uuid()}),
  z.object({action: z.literal("followup"), id: z.string().uuid(), revision: z.string().uuid(), stage: z.enum(outcomes),
    channel: z.enum(["Call","WhatsApp"]).default("Call"),
    nextAction: z.enum(["Call","WhatsApp","Demo","Prepare quotation"]).default("Call"),
    dueTime: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/).default(""),
    due: z.union([z.literal(""), dateValue]), reason: z.union([z.literal(""), z.enum(reasons)]), note: clean(1500)}),
]);

const headers = { "Cache-Control": "private, no-store" };
function reply(body: object, status = 200) {
  return Response.json(body, { status, headers });
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return reply({ error: "Sign in to open your CRM." }, 401);
  const db = env.DB;
  if (!db) return reply({ error: "The CRM database is unavailable." }, 503);
  try {
    const [leads, quotes, activity, scheduled] = await db.batch<Record<string, unknown>>([
      db.prepare(`SELECT id, name, phone, source, location, language, interest, notes, stage, lost_reason AS lostReason, quote_sent_at AS quoteSentAt, due, due_time AS dueTime, next_action AS nextAction,
        first_reply AS firstReply, campaign, content_url AS contentUrl, created, updated, revision
        FROM leads WHERE owner = ? ORDER BY updated DESC`).bind(user.userId),
      db.prepare(`SELECT id, lead_id AS leadId, customer, phone, location, machine, quantity,
        unit_price AS unitPrice, catalog_prices AS catalogPrices, terms, created FROM quotes WHERE owner = ? ORDER BY created DESC`).bind(user.userId),
      db.prepare(`SELECT id, lead_id AS leadId, kind, note, due, created
        FROM activity WHERE owner = ? ORDER BY created DESC`).bind(user.userId),
      db.prepare(`SELECT id, lead_id AS leadId, quote_id AS quoteId, scheduled_at AS scheduledAt, message, status, revision,
        approved_at AS approvedAt, approved_phone AS approvedPhone
        FROM scheduled_followups WHERE owner = ? ORDER BY scheduled_at`).bind(user.userId),
    ]);
    const records = quotes.results.map(quote => ({ ...quote,
      catalogPrices: typeof quote.catalogPrices === "string" ? JSON.parse(quote.catalogPrices) : null,
    }));
    return reply({ leads: leads.results, quotes: records, activity: activity.results, scheduled: scheduled.results });
  } catch {
    console.error("CRM database read failed.");
    return reply({ error: "Could not load the CRM. Please retry." }, 500);
  }
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return reply({ error: "Sign in to open your CRM." }, 401);
  // JSON-only mutations use the browser's same-origin policy. No cross-origin requests are enabled.
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "This request format is not supported." }, 415);
  }
  const db = env.DB;
  if (!db) return reply({ error: "The CRM database is unavailable." }, 503);
  let raw: unknown;
  try {
    const body = await request.text();
    if (body.length > 10_000) return reply({ error: "This entry is too large." }, 413);
    raw = JSON.parse(body);
  } catch {
    return reply({ error: "Enter valid form values." }, 400);
  }
  // Only new enquiries can omit details. Partial edits must not erase existing fields.
  if (raw && typeof raw === "object" && "action" in raw && raw.action === "lead" && !("id" in raw)) {
    raw = {location: "", language: "English", interest: "", notes: "", ...raw};
  }
  const parsed = write.safeParse(raw);
  if (!parsed.success) return reply({ error: parsed.error.issues[0].message }, 400);
  const input = parsed.data;
  const owner = user.userId;
  const now = new Date().toISOString();
  const revision = crypto.randomUUID();
  const stale = () => reply({ error: "This lead changed in another window. Reload the CRM and try again." }, 409);

  try {
    if (input.action === "lead") {
      const {name, phone, source, location, language, interest, notes, campaign, contentUrl} = input;
      if (input.id) {
        const result = await db.prepare(`UPDATE leads SET name = ?, phone = ?, source = ?, location = ?,
          language = ?, interest = ?, notes = ?, campaign = COALESCE(?, campaign), content_url = COALESCE(?, content_url),
          updated = ?, revision = ? WHERE owner = ? AND id = ? AND revision = ?`)
          .bind(name, phone, source, location, language, interest, notes, campaign ?? null, contentUrl ?? null,
            now, revision, owner, input.id, input.revision ?? "").run();
        return result.meta.changes ? reply({ id: input.id }) : stale();
      }
      const id = crypto.randomUUID();
      await db.prepare(`INSERT INTO leads (id, owner, name, phone, source, location, language, interest, notes,
        campaign, content_url, stage, created, updated, revision) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?)`)
        .bind(id, owner, name, phone, source, location, language, interest, notes, campaign ?? null, contentUrl ?? null, now, now, revision).run();
      return reply({ id }, 201);
    }

    if (input.action === "quote" || input.action === "catalogQuote") {
      const id = input.operationId;
      const full = input.action === "catalogQuote";
      const catalogPrices = full ? JSON.stringify(Object.fromEntries(machines.map((machine, index) => [machine.id, input.prices[index]]))) : null;
      const result = await db.prepare(`INSERT INTO quotes (id, owner, lead_id, customer, phone, location, machine,
        quantity, unit_price, terms, created, catalog_prices) SELECT ?, owner, id, name, phone, location, ?, ?, ?, ?, ?, ?
        FROM leads WHERE owner = ? AND id = ? AND stage <> 'stop' ON CONFLICT(id) DO NOTHING`)
        .bind(id, full ? "catalog" : input.machine, full ? 1 : input.quantity, full ? 0 : input.unitPrice,
          input.terms, now, catalogPrices, owner, input.id).run();
      if (result.meta.changes) return reply({ id }, 201);
      const existing = await db.prepare("SELECT id FROM quotes WHERE owner = ? AND lead_id = ? AND id = ?")
        .bind(owner, input.id, id).first();
      return existing ? reply({ id }) : reply({ error: "This lead is unavailable for new quotations." }, 409);
    }

    if (input.action === "schedule") {
      const scheduledAt = new Date(`${input.date}T${input.time}:00+05:30`).toISOString();
      if (scheduledAt <= now) return reply({ error: "Choose a future date and time in IST." }, 400);
      const eligible = `EXISTS (SELECT 1 FROM leads l JOIN quotes q ON q.lead_id = l.id AND q.owner = l.owner
        WHERE l.owner = ? AND l.id = ? AND q.id = ? AND l.stage NOT IN ('stop', 'lost', 'won'))`;
      const schedule = input.scheduleRevision
        ? db.prepare(`UPDATE scheduled_followups SET quote_id = ?, scheduled_at = ?, message = ?, revision = ?,
              approved_at = NULL, approved_phone = NULL
            WHERE owner = ? AND lead_id = ? AND id = ? AND revision = ? AND status = 'scheduled' AND ${eligible}`)
          .bind(input.quoteId, scheduledAt, input.message, revision, owner, input.id, input.scheduleId, input.scheduleRevision,
            owner, input.id, input.quoteId)
        : db.prepare(`INSERT INTO scheduled_followups (id, owner, lead_id, quote_id, scheduled_at, message, status, revision)
            SELECT ?, ?, ?, ?, ?, ?, 'scheduled', ? WHERE ${eligible} ON CONFLICT(id) DO NOTHING`)
          .bind(input.scheduleId, owner, input.id, input.quoteId, scheduledAt, input.message, revision,
            owner, input.id, input.quoteId);
      const [result] = await db.batch([schedule,
        db.prepare(`INSERT INTO activity (id, owner, lead_id, kind, note, created)
          SELECT ?, owner, lead_id, ?, ?, ? FROM scheduled_followups
          WHERE owner = ? AND lead_id = ? AND id = ? AND revision = ?`)
          .bind(crypto.randomUUID(), input.scheduleRevision ? "Quotation follow-up rescheduled" : "Quotation follow-up scheduled",
            "HH-" + input.quoteId.slice(0,8).toUpperCase() + " · " + input.date + " " + input.time + " IST",
            now, owner, input.id, input.scheduleId, revision),
      ]);
      if (result.meta.changes) return reply({ id: input.id, scheduleId: input.scheduleId });
      if (!input.scheduleRevision) {
        const existing = await db.prepare(`SELECT id FROM scheduled_followups WHERE owner = ? AND lead_id = ? AND id = ?
          AND quote_id = ? AND scheduled_at = ? AND message = ? AND status = 'scheduled'`)
          .bind(owner, input.id, input.scheduleId, input.quoteId, scheduledAt, input.message).first();
        if (existing) return reply({ id: input.id, scheduleId: input.scheduleId });
      }
      return reply({ error: "The quotation or scheduled follow-up is no longer available for this lead." }, 409);
    }

    if (input.action === "approveSchedule") {
      const result = await db.prepare(`UPDATE scheduled_followups SET approved_at = ?, approved_phone = ?, revision = ?
        WHERE owner = ? AND lead_id = ? AND id = ? AND revision = ? AND status = 'scheduled'
        AND EXISTS (SELECT 1 FROM leads WHERE id = ? AND owner = ? AND phone = ? AND stage NOT IN ('stop', 'lost', 'won'))`)
        .bind(now, input.phone, revision, owner, input.id, input.scheduleId, input.scheduleRevision,
          input.id, owner, input.phone).run();
      return result.meta.changes ? reply({id: input.id, scheduleId: input.scheduleId}) : stale();
    }

    if (input.action === "finishSchedule") {
      const params = [owner, input.id, input.scheduleId, input.scheduleRevision];
      const update = db.prepare(`UPDATE scheduled_followups SET status = ?, revision = ?
        WHERE owner = ? AND lead_id = ? AND id = ? AND revision = ? AND status = 'scheduled'
          AND EXISTS (SELECT 1 FROM leads WHERE leads.id = scheduled_followups.lead_id
            AND leads.owner = scheduled_followups.owner AND leads.stage NOT IN ('stop', 'lost', 'won')
            AND (? = 'cancelled' OR (approved_at IS NOT NULL AND approved_phone = leads.phone)))`)
        .bind(input.status, revision, ...params, input.status);
      const done = `SELECT 1 FROM scheduled_followups WHERE owner = ? AND lead_id = ? AND id = ? AND revision = ?`;
      const changes = [update];
      if (input.status === "sent") {
        const callback = afterDays(indiaDay(new Date(now)), 2);
        changes.push(db.prepare(`UPDATE leads SET first_reply = COALESCE(first_reply, ?),
          stage = 'quoted', quote_sent_at = ?,
          due = CASE WHEN first_reply IS NULL THEN COALESCE(due, ?) ELSE due END, updated = ?, revision = ?
          WHERE owner = ? AND id = ? AND EXISTS (${done})`)
          .bind(now, now, callback, now, revision, owner, input.id, owner, input.id, input.scheduleId, revision));
      }
      changes.push(db.prepare(`INSERT INTO activity (id, owner, lead_id, kind, note, created)
        SELECT ?, owner, lead_id, ?, 'Quotation HH-' || upper(substr(quote_id, 1, 8)), ?
        FROM scheduled_followups WHERE owner = ? AND lead_id = ? AND id = ? AND revision = ?`)
        .bind(crypto.randomUUID(), input.status === "sent" ? "Quotation follow-up sent manually" : "Scheduled follow-up cancelled",
          now, owner, input.id, input.scheduleId, revision));
      const [result] = await db.batch(changes);
      return result.meta.changes ? reply({ id: input.id }) : reply({ error: "Review the current follow-up and get owner approval before recording a send." }, 409);
    }

    let update: D1PreparedStatement;
    let note: string;
    let due: string | null;
    let kind: string;
    if (input.action === "reply") {
      due = afterDays(indiaDay(new Date(now)), 2);
      kind = "WhatsApp · First reply recorded";
      note = "";
      update = db.prepare(`UPDATE leads SET first_reply = ?, stage = CASE WHEN stage = 'new' THEN 'contacted' ELSE stage END,
        due = COALESCE(due, ?), updated = ?, revision = ?
        WHERE owner = ? AND id = ? AND revision = ? AND first_reply IS NULL AND stage NOT IN ('stop', 'lost', 'won')`)
        .bind(now, due, now, revision, owner, input.id, input.revision);
    } else {
      const stage: Stage = input.stage;
      due = closed(stage) ? null : input.due || null;
      if ((stage === "revisit" || stage === "demo") && !due) {
        return reply({ error: "Choose a date for the next action." }, 400);
      }
      if (stage === "lost" && !input.reason) return reply({ error: "Choose a reason for closing this lead." }, 400);
      if (!closed(stage) && input.dueTime && !due) return reply({error:"Choose a date for the time."},400);
      kind = input.channel + " · " + stages[stage];
      note = [stage === "lost" ? input.reason : "", input.note, due ? "Next: " + input.nextAction + (input.dueTime ? " at " + input.dueTime + " IST" : "") : ""].filter(Boolean).join(" · ");
      update = db.prepare(`UPDATE leads SET stage = ?, lost_reason = ?,
          quote_sent_at = CASE WHEN ? = 'quoted' THEN ? ELSE quote_sent_at END,
          due = ?, due_time = ?, next_action = ?, updated = ?, revision = ?
        WHERE owner = ? AND id = ? AND revision = ?`)
        .bind(stage, stage === "lost" ? input.reason : null, stage, now, due, due ? input.dueTime || null : null, due ? input.nextAction : null, now, revision, owner, input.id, input.revision);
    }
    // The new revision ties the activity to the successful update within one atomic batch.
    const changes = [update,
      db.prepare(`INSERT INTO activity (id, owner, lead_id, kind, note, due, created)
        SELECT ?, owner, id, ?, ?, due, ? FROM leads WHERE owner = ? AND id = ? AND revision = ?`)
        .bind(crypto.randomUUID(), kind, note, now, owner, input.id, revision),
    ];
    if (input.action === "followup" && closed(input.stage)) {
      changes.push(db.prepare(`UPDATE scheduled_followups SET status = 'cancelled', revision = ?
        WHERE owner = ? AND lead_id = ? AND status = 'scheduled'
          AND EXISTS (SELECT 1 FROM leads WHERE owner = ? AND id = ? AND revision = ?)`)
        .bind(revision, owner, input.id, owner, input.id, revision));
    }
    const [result] = await db.batch(changes);
    return result.meta.changes ? reply({ id: input.id }) : stale();
  } catch (error) {
    if (input.action === "lead" && String(error).includes("UNIQUE constraint failed: leads.owner, leads.phone")) {
      const existing = await db.prepare("SELECT id FROM leads WHERE owner = ? AND phone = ?").bind(owner, input.phone).first<{ id: string }>();
      return reply({ error: "A lead with this mobile number already exists.", existingId: existing?.id }, 409);
    }
    console.error("CRM database write failed.");
    return reply({ error: "The change could not be saved. Please retry." }, 500);
  }
}
