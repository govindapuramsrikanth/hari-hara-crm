import { env } from "cloudflare:workers";
import { z } from "zod";
import { currentUser, safeWrite } from "../../auth";
import { indiaDay } from "../../crm-model";
import { insightMetrics, monday, ownProfile, publicMetrics, secureLink, starterProfiles } from "../../market-model";

export const dynamic = "force-dynamic";

const clean = (length: number) => z.string().trim().max(length);
const link = clean(500).refine(secureLink, "Use a full HTTPS link.");
const profileId = z.union([z.string().uuid(), z.enum(["hari-hara", "canepro", "amrutha"])]);
const mondayDate = z.string().date().refine(date => date >= "2000-01-01" && date <= indiaDay() && monday(date) === date,
  "Choose a week starting on Monday, up to this week.");
const counts = (metrics: readonly {key: string; max: number; step?: string}[]) => Object.fromEntries(
  metrics.map(metric => {
    const number = z.number().min(0).max(metric.max);
    return [metric.key, (metric.step ? number : number.int()).optional()];
  }),
);
const writes = z.discriminatedUnion("action", [
  z.object({action: z.literal("profile"), id: profileId, name: clean(100).min(1), location: clean(100), hidden: z.boolean(),
    website: link, maps: link, instagram: link, youtube: link}),
  z.object({action: z.literal("public"), profileId, week: mondayDate,
    values: z.object({...counts(publicMetrics), model: clean(100), warranty: clean(140), evidence: link})}),
  z.object({action: z.literal("insights"), week: mondayDate, values: z.object(counts(insightMetrics))}),
]);

function json(value: object, status = 200) {
  return Response.json(value, {status, headers: {"Cache-Control": "private, no-store"}});
}

export async function GET(request:Request) {
  const user = await currentUser(request);
  if (!user) return json({error: "Sign in to view Market & Social."}, 401);
  if(user.role!=="owner") return json({error:"Owner access required."},403);
  const db = env.DB;
  if (!db) return json({error: "The CRM database is unavailable."}, 503);

  try {
    const [profiles, weeks] = await db.batch<Record<string, string | null>>([
      db.prepare("SELECT id, details FROM market_profiles WHERE owner = ? ORDER BY id").bind(user.userId),
      db.prepare(`SELECT profile_id AS profileId, week, public_values AS publicValues, insight_values AS insightValues
        FROM market_weeks WHERE owner = ? ORDER BY week DESC`).bind(user.userId),
    ]);
    const allProfiles = new Map(starterProfiles.map(profile => [profile.id, profile]));
    for (const row of profiles.results) {
      if (row.id && row.details) allProfiles.set(row.id, {...JSON.parse(row.details), id: row.id});
    }

    return json({
      profiles: Array.from(allProfiles.values()),
      weeks: weeks.results.map(row => ({...row, publicValues: row.publicValues && JSON.parse(row.publicValues),
        insightValues: row.insightValues && JSON.parse(row.insightValues)})),
    });
  } catch {
    console.error("Market dashboard read failed.");
    return json({error: "Could not load Market & Social."}, 500);
  }
}

export async function POST(request: Request) {
  if(!safeWrite(request)) return Response.json({error:"Unsupported request."},{status:403});
  const user = await currentUser(request);
  if (!user) return json({error: "Sign in to edit Market & Social."}, 401);
  if(user.role!=="owner") return json({error:"Owner access required."},403);
  const db = env.DB;
  if (!db) return json({error: "The CRM database is unavailable."}, 503);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      request.headers.get("sec-fetch-site") === "cross-site") return json({error: "Unsupported request."}, 415);
  let raw: unknown;
  try {
    const body = await request.text();
    if (body.length > 8_000) return json({error: "This entry is too large."}, 413);
    raw = JSON.parse(body);
  } catch {
    return json({error: "Enter valid form values."}, 400);
  }
  const parsed = writes.safeParse(raw);
  if (!parsed.success) return json({error: parsed.error.issues[0].message}, 400);
  const input = parsed.data;

  try {
    if (input.action === "profile") {
      const {action, id, ...details} = input;
      if (id === ownProfile) details.hidden = false;
      await db.prepare(`INSERT INTO market_profiles (owner, id, details) VALUES (?, ?, ?)
        ON CONFLICT (owner, id) DO UPDATE SET details = excluded.details`)
        .bind(user.userId, id, JSON.stringify(details)).run();
      return json({id});
    }

    const valueColumn = input.action === "public" ? "public_values" : "insight_values";
    const id = input.action === "public" ? input.profileId : ownProfile;
    if (!starterProfiles.some(profile => profile.id === id)) {
      const existing = await db.prepare("SELECT id FROM market_profiles WHERE owner = ? AND id = ?").bind(user.userId, id).first();
      if (!existing) return json({error: "This competitor is unavailable."}, 404);
    }
    await db.prepare(`INSERT INTO market_weeks (owner, profile_id, week, ${valueColumn}) VALUES (?, ?, ?, ?)
      ON CONFLICT (owner, profile_id, week) DO UPDATE SET ${valueColumn} = excluded.${valueColumn}`)
      .bind(user.userId, id, input.week, JSON.stringify(input.values)).run();
    return json({id});
  } catch {
    console.error("Market dashboard write failed.");
    return json({error: "Could not save the market data. Please retry."}, 500);
  }
}
