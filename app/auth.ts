import {env} from "cloudflare:workers";

export const staffEnabled=false;
export type Identity={accountId:string;userId:string;email:string;role:"owner"|"staff"};
const encoder=new TextEncoder();
const hex=(buf:ArrayBuffer)=>Array.from(new Uint8Array(buf),byte=>byte.toString(16).padStart(2,"0")).join("");
export const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
export const hash=async(value:string)=>hex(await crypto.subtle.digest("SHA-256",encoder.encode(value)));
export async function passwordHash(password:string,salt:string) {
  const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations:100000},key,256));
}
export function safeWrite(req:Request) {
  const origin=req.headers.get("origin");
  return (!origin || origin===new URL(req.url).origin) && req.headers.get("sec-fetch-site")!=="cross-site"
    && req.headers.get("content-type")?.split(";")[0].trim()==="application/json";
}
export function sessionCookie(req:Request,value:string) {
  const secure=new URL(req.url).protocol==="https:"?"; Secure":"";
  return "hh_session="+value+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+(value?28800:0)+secure;
}
export async function sessionKey(req:Request) {
  const token=req.headers.get("cookie")?.match(/(?:^|;\s*)hh_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? hash(token) : "";
}
export async function currentUser(request:Request) {
  const key=await sessionKey(request);
  if (!env.DB || !key) return null;
  return env.DB.prepare("SELECT a.id AS accountId,a.workspace AS userId,a.email,a.role FROM accounts a JOIN sessions s ON a.id=s.account_id WHERE s.token_hash=? AND s.expires>? AND a.active=1 AND (a.paid_through IS NULL OR a.paid_through>=date('now','+330 minutes')) AND (a.role='owner' OR ?=1)")
    .bind(key,Date.now(),Number(staffEnabled)).first<Identity>();
}
