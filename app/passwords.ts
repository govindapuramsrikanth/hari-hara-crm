import {randomInt} from "node:crypto";
import {env,waitUntil} from "cloudflare:workers";
import {z} from "zod";
import {currentUser,passwordHash,random,sessionCookie} from "./auth";

const email=z.string().trim().toLowerCase().max(200).email();
const password=z.string().min(12).max(128);
export const passwordActions=[
  z.object({action:z.literal("changePassword"),current:z.string().min(1).max(128),password}).strict(),
  z.object({action:z.literal("forgot"),email}).strict(),
  z.object({action:z.literal("recover"),email,code:z.string().trim().regex(/^[0-9]{6}$/),password}).strict()
] as const;
type Input=z.infer<(typeof passwordActions)[number]>;
export const mailReady=()=>!!env.BREVO_API_KEY?.trim() && email.safeParse(env.RECOVERY_FROM).success;
const minute=60000;

async function issue(db:D1Database,address:string){
  const code=randomInt(1000000).toString().padStart(6,"0");
  const salt=random();
  const digest=salt+"."+await passwordHash(code,salt), now=Date.now();
  const result=await db.prepare(`UPDATE accounts SET recovery_attempts=0,recovery_status='pending',recovery_hash=?,recovery_sent=?,
    recovery_count=CASE WHEN recovery_window IS NULL OR recovery_window<=? THEN 1 ELSE recovery_count+1 END,
    recovery_window=CASE WHEN recovery_window IS NULL OR recovery_window<=? THEN ? ELSE recovery_window END
    WHERE email=? AND active=1 AND role='owner'
    AND (recovery_sent IS NULL OR recovery_sent<=?)
    AND (recovery_window IS NULL OR recovery_window<=? OR recovery_count<5)`)
    .bind(digest,now,now-60*minute,now-60*minute,now,address,now-minute,now-60*minute).run();
  if(!result.meta.changes)return;
  let outcome="network";
  try{
    const response=await fetch("https://api.brevo.com/v3/smtp/email",{
      method:"POST",redirect:"manual",signal:AbortSignal.timeout(12000),
      headers:{"api-key":env.BREVO_API_KEY!.trim(),"Content-Type":"application/json"},
      body:JSON.stringify({sender:{name:"Hari Hara CRM",email:env.RECOVERY_FROM!.trim()},to:[{email:address}],
        subject:"Reset your Hari Hara CRM password",
        textContent:"Enter this code on the CRM sign-in page within 15 minutes.\n\n"+code+"\n\nNever share it. If you did not request a reset, ignore this email."})
    });
    if(response.ok)outcome="accepted";
    else{
      // Store only a fixed classification. A provider response may echo private values.
      const body=await response.text();
      const reasons=[
        ["ip",/unauthori.ed ip|ip address|whitelist/i],
        ["activation",/activat|suspend|validation of your account|review your account/i],
        ["key",/key not found|invalid api|authentication|unauthorized/i],
        ["sender",/sender|domain|from address/i],
        ["permission",/permission|access denied|scope/i],
        ["quota",/quota|credits|rate limit/i],
        ["request",/invalid_parameter|missing_parameter/i],
      ] as const;
      outcome=response.status+"-"+(reasons.find(([,pattern])=>pattern.test(body))?.[0]??"other");
    }
  }catch{ /* Revoke undelivered codes without logging credentials or message content. */ }
  await db.prepare("UPDATE accounts SET recovery_status=?,recovery_hash=CASE WHEN ?='accepted' THEN recovery_hash ELSE NULL END WHERE email=? AND recovery_hash=?")
    .bind(outcome,outcome,address,digest).run();
  if(outcome==="accepted")return;
  console.error("Recovery email delivery failed");
}

export async function updatePassword(req:Request,db:D1Database,input:Input){
  const result=(status:number,error?:string)=>{
    const headers=new Headers({"Cache-Control":"private, no-store"});
    if(status===200)headers.set("Set-Cookie",sessionCookie(req,""));
    return Response.json(error?{error}:{ok:true},{status,headers});
  };
  if(input.action==="forgot"){
    if(!mailReady())return result(503,"Email recovery is not configured yet.");
    waitUntil(issue(db,input.email).catch(()=>console.error("Recovery unavailable")));
    return result(202);
  }
  const invalid=()=>result(400,"Invalid or expired code. Use the latest email or request a new code.");
  let accountId:string,condition:string,expected:string;
  if(input.action==="changePassword"){
    const user=await currentUser(req);
    if(!user)return result(401,"Sign in again.");
    const row=await db.prepare("SELECT salt,digest,blocked_until FROM accounts WHERE id=?").bind(user.accountId)
      .first<{salt:string;digest:string;blocked_until:number}>();
    if(!row || row.blocked_until>Date.now())return result(429,"Please wait five minutes before trying again.");
    const actual=await passwordHash(input.current,row.salt);
    let mismatch=0;
    for(let i=0;i<64;i++)mismatch|=actual.charCodeAt(i)^row.digest.charCodeAt(i);
    if(mismatch){
      await db.prepare("UPDATE accounts SET blocked_until=CASE WHEN failures>=4 THEN ? ELSE blocked_until END, failures=(failures+1)%5 WHERE id=? AND digest=?")
        .bind(Date.now()+5*minute,user.accountId,row.digest).run();
      return result(400,"Check your current password.");
    }
    if(input.current===input.password)return result(400,"Choose a different password.");
    accountId=user.accountId;condition="digest=?";expected=row.digest;
  }else{
    // Reserve a guess atomically so concurrent requests share the same five attempts.
    const row=await db.prepare(`UPDATE accounts SET recovery_attempts=recovery_attempts+1
      WHERE email=? AND recovery_hash IS NOT NULL AND recovery_status='accepted'
      AND recovery_attempts<5 AND recovery_sent>? AND active=1 AND role='owner'
      RETURNING id,recovery_hash AS token`)
      .bind(input.email,Date.now()-15*minute).first<{id:string;token:string}>();
    if(!row)return invalid();
    const [salt,stored]=row.token.split(".");
    if(!stored || stored.length!==64)return invalid();
    const actual=await passwordHash(input.code,salt);
    let mismatch=0;
    for(let i=0;i<64;i++)mismatch|=actual.charCodeAt(i)^stored.charCodeAt(i);
    if(mismatch)return invalid();
    expected=row.token;
    accountId=row.id;
    condition="recovery_hash=? AND recovery_sent>(unixepoch()*1000-900000)";
  }
  const salt=random(),digest=await passwordHash(input.password,salt);
  const [changed]=await db.batch([
    db.prepare("UPDATE accounts SET salt=?,digest=?,recovery_hash=NULL,blocked_until=0,failures=0 WHERE id=? AND active=1 AND "+condition)
      .bind(salt,digest,accountId,expected),
    db.prepare("DELETE FROM sessions WHERE account_id=? AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND digest=?)")
      .bind(accountId,accountId,digest)
  ]);
  return changed.meta.changes?result(200):invalid();
}
