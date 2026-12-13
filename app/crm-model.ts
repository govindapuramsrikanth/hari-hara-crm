export const stages = {
  new: "New",
  waiting: "Awaiting callback",
  interested: "Interested",
  revisit: "Call later",
  demo: "Demo booked",
  won: "Won",
  lost: "Lost",
  stop: "Do not contact",
} as const;

export type Stage = keyof typeof stages;
export const outcomes = ["waiting", "interested", "revisit", "demo", "won", "lost", "stop"] as const;
export const sources = ["Justdial", "WhatsApp", "Website", "Google Business", "Phone", "Referral", "YouTube", "Instagram", "Other"] as const;
export const languages = ["Telugu", "English", "Hindi", "Other"] as const;
export const reasons = ["Budget", "Chose another machine", "Purchase postponed", "No response", "Other"] as const;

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
