export const stages = {
  new: "New",
  contacted: "Contacted",
  waiting: "Awaiting callback",
  interested: "Interested",
  revisit: "Call later",
  demo: "Demo booked",
  quoted: "Quote Sent",
  won: "Won",
  lost: "Lost",
  stop: "Do not contact",
} as const;

export type Stage = keyof typeof stages;
export const outcomes = ["contacted", "interested", "demo", "quoted", "won", "lost", "waiting", "revisit", "stop"] as const;
export const sources = ["Justdial", "WhatsApp", "Website", "Google Business", "Phone", "Referral", "YouTube", "Instagram", "Other"] as const;
export const languages = ["Telugu", "English", "Hindi", "Other"] as const;
export const reasons = ["Budget", "Bought elsewhere", "No response", "Timing", "Other"] as const;

export const closed = (stage: Stage) => stage === "lost" || stage === "won" || stage === "stop";
export const rupees = (value: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(value);

const indiaDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric",
});
export function indiaDay(instant = new Date()) {
  const [day, month, year] = indiaDate.format(instant).split("/");
  return `${year}-${month}-${day}`;
}
export function afterDays(day: string, days: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function showDate(value: string) {
  const timestamp = value.length === 10 ? value + "T00:00:00Z" : value;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
  }).format(new Date(timestamp));
}

export function showSchedule(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  }).format(new Date(value)) + " IST";
}

export function scheduleParts(value: string) {
  const local = new Date(new Date(value).getTime() + 330 * 60_000).toISOString();
  return {date: local.slice(0, 10), time: local.slice(11, 16)};
}

export type Lead = {
  id: string; name: string; phone: string; source: string; location: string;
  campaign: string | null; contentUrl: string | null;
  language: string; interest: string; notes: string; stage: Stage; due: string | null;
  lostReason: string | null; quoteSentAt: string | null;
  nextAction: string | null; dueTime: string | null;
  firstReply: string | null; created: string; updated: string; revision: string;
};
export type Quote = {
  id: string; leadId: string; customer: string; phone: string; location: string;
  machine: string; quantity: number; unitPrice: number; terms: string; created: string;
  catalogPrices: Record<string, number> | null;
};
export type Activity = {
  id: string; leadId: string; kind: string; note: string; due: string | null; created: string;
};
export type ScheduledFollowup = {
  id: string; leadId: string; quoteId: string; scheduledAt: string; message: string;
  approvedAt: string | null; approvedPhone: string | null;
  status: "scheduled" | "sent" | "cancelled"; revision: string;
};
export type Workspace = { leads: Lead[]; quotes: Quote[]; activity: Activity[]; scheduled: ScheduledFollowup[] };
export const quoteNumber = (id: string) => "HH-" + id.slice(0, 8).toUpperCase();
export const factoryAddress = "[Factory address pending]";
export const businessPhones = "[Business phone pending]";

export function callbackAt(lead: Lead) {
  // Legacy date-only callbacks remain due through the end of the India business day.
  return new Date(lead.due + "T" + (lead.dueTime ? lead.dueTime + ":00" : "23:59:59.999") + "+05:30").toISOString();
}
export function callbackLabel(lead: Lead) {
  return (lead.nextAction || "Call") + " · " + (lead.dueTime ? showSchedule(callbackAt(lead)) : showDate(lead.due!));
}
export function timing(at: string, now: Date) {
  if (Date.parse(at) < now.getTime()) return "Overdue";
  return indiaDay(new Date(at)) === indiaDay(now) ? "Due Today" : "Upcoming";
}
export const buckets = ["Overdue","Due Today","Untouched"] as const;
type Task = {at:string; label:string; scheduled?: ScheduledFollowup};
export function dailyQueue(data: Workspace, now: Date) {
  const contacts = new Set(data.activity.filter(a =>
    /^(Call|WhatsApp) · /.test(a.kind) || outcomes.some(stage => stages[stage] === a.kind)
    || a.kind === "First reply recorded" || a.kind === "Quotation follow-up sent manually"
  ).map(a=>a.leadId));
  const pending = new Map<string,Task[]>();
  for (const entry of data.scheduled) {
    if (entry.status !== "scheduled") continue;
    const tasks = pending.get(entry.leadId) ?? [];
    tasks.push({at:entry.scheduledAt, label:"WhatsApp · "+quoteNumber(entry.quoteId)+" · "+showSchedule(entry.scheduledAt), scheduled:entry});
    pending.set(entry.leadId,tasks);
  }
  const today = indiaDay(now);
  return data.leads.flatMap(lead=>{
    if (closed(lead.stage)) return [];
    const untouched = !lead.firstReply && !contacts.has(lead.id);
    const tasks = pending.get(lead.id) ?? [];
    if (lead.due) tasks.push({at:callbackAt(lead),label:callbackLabel(lead)});
    tasks.sort((a,b)=>a.at.localeCompare(b.at));
    const next = tasks[0];
    const priority = next ? timing(next.at,now) : "Upcoming";
    if (priority === "Upcoming" && !untouched) return [];
    const group: typeof buckets[number] = priority === "Upcoming" ? "Untouched" : priority;
    const days = Math.max(0,(Date.parse(today)-Date.parse(indiaDay(new Date(lead.created))))/86400000);
    const age = days ? days+" day"+(days===1?"":"s")+" old" : "Added today";
    return [{lead,group,age,untouched,tasks,sortKey:group==="Untouched"?lead.created:next.at}];
  }).sort((a,b)=>buckets.indexOf(a.group)-buckets.indexOf(b.group) || a.sortKey.localeCompare(b.sortKey));
}

export const pipelineStages = ["new","contacted","interested","demo","quoted","won","lost","stop"] as const;
export function pipelineStage(stage: Stage) {
  // Preserve legacy callback statuses on the lead and in the timeline.
  return stage === "waiting" || stage === "revisit" ? "contacted" : stage;
}
export function groupPipeline(leads: Lead[]) {
  return pipelineStages.map(stage=>({
    stage, leads:leads.filter(lead=>pipelineStage(lead.stage)===stage)
  }));
}
export function lossLabel(lead: Lead, activity: Activity[]) {
  if (lead.lostReason) return lead.lostReason;
  const legacy = activity.find(a=>a.leadId===lead.id && a.kind==="Lost");
  return legacy?.note.split(" · ")[0] || "Reason not recorded";
}
export type SourceTotal = {
  name:string; source?:string; url?:string; leads:number; quoted:number; won:number;
};
export function winRate(row: SourceTotal) {
  return row.leads ? row.won / row.leads : 0;
}
export function sourcePerformance(data: Workspace, start?: string, end?: string) {
  const empty = (name:string):SourceTotal=>({name,leads:0,quoted:0,won:0});
  const total = empty("All sources");
  const bySource = new Map<string,SourceTotal>();
  const campaigns = new Map<string,SourceTotal>();
  const quoted = new Set(data.quotes.map(q=>q.leadId));
  const seen = new Set<string>();
  for (const lead of data.leads) {
    if (seen.has(lead.id)) continue;
    const day = indiaDay(new Date(lead.created));
    if ((start && day<start) || (end && day>end)) continue;
    seen.add(lead.id);
    const source = lead.source || "Unknown";
    const row = bySource.get(source) ?? empty(source);
    bySource.set(source,row);
    const targets = [total,row];
    if (lead.campaign || lead.contentUrl) {
      const name = lead.campaign || "Source post";
      const key = JSON.stringify([source,name.toLowerCase(),lead.campaign ? "" : lead.contentUrl]);
      const item = campaigns.get(key) ?? empty(name);
      item.source = source;
      item.url ||= lead.contentUrl || undefined;
      campaigns.set(key,item);
      targets.push(item);
    }
    for (const target of targets) {
      target.leads++;
      if (quoted.has(lead.id) || lead.quoteSentAt || lead.stage==="quoted") target.quoted++;
      if (lead.stage==="won") target.won++;
    }
  }
  const sorted = (rows: Map<string,SourceTotal>)=>Array.from(rows.values()).sort((a,b)=>
    b.won-a.won || b.leads-a.leads || a.name.localeCompare(b.name));
  return {total, sources:sorted(bySource), campaigns:sorted(campaigns)};
}
