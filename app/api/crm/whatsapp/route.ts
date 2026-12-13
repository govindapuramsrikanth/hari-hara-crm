import { env } from "cloudflare:workers";
import { z } from "zod";
import { getChatGPTUser } from "../../../chatgpt-auth";

export const dynamic = "force-dynamic";
const headers = {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"};

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return new Response("Sign in to open the CRM.", {status: 401, headers});
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("followup"));
  if (!id.success) return new Response("Choose a follow-up from the CRM.", {status: 400, headers});
  if (!env.DB) return new Response("The CRM database is unavailable.", {status: 503, headers});

  const lead = await env.DB.prepare(`SELECT l.phone FROM scheduled_followups s
    JOIN leads l ON l.id = s.lead_id AND l.owner = s.owner
    WHERE s.id = ? AND s.owner = ? AND s.status = 'scheduled' AND s.approved_at IS NOT NULL
      AND s.approved_phone = l.phone AND l.stage NOT IN ('stop', 'lost', 'won')`)
    .bind(id.data, user.userId).first<{phone: string}>();
  if (!lead || !/^[6-9]\d{9}$/.test(lead.phone)) return new Response("Open this follow-up in the CRM and approve the current recipient first.", {status: 403, headers});
  return new Response(null, {status: 303, headers: {...headers, Location: `https://wa.me/91${lead.phone}`}});
}
