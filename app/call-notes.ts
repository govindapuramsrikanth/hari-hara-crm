import {z} from "zod";

export const methods=["Call","WhatsApp","Demo","Prepare quotation"] as const;
export const reviewedSchema=z.object({
  summary:z.string().trim().min(1).max(450),
  suggestion:z.string().trim().min(1).max(200),
  message:z.string().trim().min(1).max(700),
}).strict();
export const draftSchema=reviewedSchema.extend({
  method:z.enum(methods),
  date:z.string().date().nullable(),
}).strict();
export type CallDraft=z.infer<typeof draftSchema>;

export function redact(text:string,identifiers:string[]) {
  let clean=text.normalize("NFKC")
    .replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+|@[\w.]+/gi,"[private]")
    .replace(/(?:\+?\p{Nd}[\s().-]*){9,}\p{Nd}/gu,"[private]")
    .replace(/(?:\+?91[\s().-]*)?[6-9](?:[\s().-]*\d){9}/g,"[private]");
  for(const identifier of identifiers) {
    const value=identifier.normalize("NFKC").trim();
    if(value) clean=clean.replace(new RegExp(value.replace(/[.*+?^$()|[\]\\]/g,"\\$&"),"giu"),"[private]");
  }
  return clean.trim();
}

// Only propose an unambiguous day found in the notes. Resolve relative days in India.
export function dateCandidate(notes:string,today:string) {
  const days=new Set<string>();
  for (const date of notes.match(/\b20\d\d-\d\d-\d\d\b/g)??[]) {
    if(z.string().date().safeParse(date).success) days.add(date);
  }
  if(/\btoday\b|ఈరోజు|ఈ రోజు|आज/i.test(notes)) days.add(today);
  if(/\btomorrow\b|రేపు/i.test(notes)) days.add(new Date(Date.parse(today)+86400000).toISOString().slice(0,10));
  const [day]=days;
  return days.size===1 && day>=today ? day : null;
}

export function validateDraft(raw:unknown,notes:string,language:string,candidate:string|null) {
  const draft=draftSchema.parse(raw);
  const combined=[draft.summary,draft.suggestion,draft.message].join(" ");
  const numbers:string[]=notes.match(/\d+(?:[.,]\d+)*/g)??[];
  if (redact(combined,[])!==combined || combined.includes("[private]") ||
      (combined.match(/\d+(?:[.,]\d+)*/g)??[]).some(n=>!numbers.includes(n)))
    throw Error("Unsupported details");
  if ((language==="Telugu" && !/\p{Script=Telugu}/u.test(draft.message)) ||
      (language==="Hindi" && !/\p{Script=Devanagari}/u.test(draft.message)) ||
      (language==="English" && !/[A-Za-z]/.test(draft.message))) throw Error("Unexpected language");
  if(draft.date!==candidate) draft.date=null;
  return draft;
}
