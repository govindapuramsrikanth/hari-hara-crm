import {env} from "cloudflare:workers";
import {indiaDay} from "../../crm-model";
import {passwordActions,updatePassword,mailReady} from "../../passwords";
import {defaults} from "../../quote-defaults";
import {z} from "zod";
import {staffEnabled,currentUser,hash,passwordHash,random,safeWrite,sessionCookie,sessionKey} from "../../auth";

export const dynamic="force-dynamic";
const email=z.string().trim().toLowerCase().max(200).email();
const password=z.string().min(12).max(128);
const id=z.string().uuid();
const schema=z.discriminatedUnion("action",[
  ...passwordActions,
  z.object({action:z.literal("setup"),email,password}).strict(),
  z.object({action:z.literal("login"),email,password:z.string().min(1).max(128)}),
  z.object({action:z.literal("ledger")}).strict(),
  z.object({action:z.literal("receipt"),id,buyer:id,paise:z.number().int().positive().max(1000000000),paid:z.string().date(),method:z.enum(["UPI","Bank transfer","Cash","Other"])}).strict(),
  z.object({action:z.literal("voidReceipt"),id}).strict(),
  z.object({action:z.literal("businesses")}).strict(),
  z.object({action:z.literal("subscription"),id,through:z.string().date().nullable()}).strict(),
  z.object({action:z.literal("businessAccess"),id,active:z.boolean()}).strict(),
  z.object({action:z.literal("invite"),email}).strict(),
  z.object({action:z.literal("revoke"),email}).strict(),
  z.object({action:z.literal("register"),email,password,business:z.string().trim().min(1).max(120),code:z.string().trim().max(64)}).strict(),
  z.object({action:z.literal("logout")}),
  z.object({action:z.literal("create"),email,password}),
  z.object({action:z.literal("access"),id,active:z.boolean()}),
  z.object({action:z.literal("reset"),id,password}),
]);
function reply(data:object,status=200,cookie?:string) {
  const headers=new Headers({"Cache-Control":"private, no-store"});
  if(cookie) headers.set("Set-Cookie",cookie);
  return Response.json(data,{status,headers});
}
const error=(message:string,status=400)=>reply({error:message},status);
async function canSetup(req:Request,db:D1Database) {
  return env.CRM_LOCAL_SETUP==="1" && new URL(req.url).hostname==="127.0.0.1" &&
    !(await db.prepare("SELECT 1 FROM accounts LIMIT 1").first());
}

export async function GET(req:Request) {
  const db=env.DB;
  if(!db) return error("Database unavailable.",503);
  const user=await currentUser(req);
  if(!user) return reply({recovery:mailReady(),setup:await canSetup(req,db)});
  const staff=staffEnabled && user.role==="owner"?(await db.prepare("SELECT id,email,active FROM accounts WHERE workspace=? AND role='staff' ORDER BY email").bind(user.userId).all()).results:undefined;
  return reply({email:user.email,role:user.role,canInvite:user.accountId==="primary-owner" && user.role==="owner",staff});
}

export async function POST(req:Request) {
  const db=env.DB;
  if(!db) return error("Database unavailable.",503);
  if(!safeWrite(req)) return error("Unsupported request.",403);
  const body=await req.text();
  if(body.length>3000) return error("Request too large.",413);
  let raw;
  try {raw=JSON.parse(body);} catch {return error("Invalid request.");}
  const parsed=schema.safeParse(raw);
  if(!parsed.success) return error("Check email and password. New passwords need 12–128 characters.");
  const input=parsed.data;
  if(input.action==="forgot" || input.action==="recover" || input.action==="changePassword")return updatePassword(req,db,input);
  if(input.action==="logout") {
    await db.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sessionKey(req)).run();
    return reply({ok:true},200,sessionCookie(req,""));
  }
  async function insert(workspace:string,role:"owner"|"staff",email:string,password:string) {
    const salt=random();
    return db!.prepare("INSERT INTO accounts (id,workspace,email,role,salt,digest) VALUES (?,?,?,?,?,?)")
      .bind(role==="owner"?"primary-owner":crypto.randomUUID(),workspace,email,role,salt,await passwordHash(password,salt));
  }
  if(input.action==="setup") {
    if(!await canSetup(req,db)) return error("Setup unavailable.",403);
    try {
      await (await insert("local-demo","owner",input.email,input.password)).run();
    } catch {return error("Owner account could not be created. Reload to check setup.",409);}
    return reply({ok:true},201);
  }
  if(input.action==="register") {
    const invalid=()=>error("Check your invited email and code, or ask for a new invitation.",400);
    const token=await hash(input.code.replace(/[-\s]/g,"").toLowerCase());
    const condition="email=? AND digest=? AND expires>?";
    if(!await db.prepare("SELECT 1 FROM business_invites WHERE "+condition).bind(input.email,token,Date.now()).first()) return invalid();
    const workspace=crypto.randomUUID(), accountId=crypto.randomUUID(), salt=random();
    const digest=await passwordHash(input.password,salt);
    // Recheck and consume the invitation in the same transaction as workspace creation.
    try {
      const [created]=await db.batch([
        db.prepare("INSERT INTO accounts(id,workspace,email,role,salt,digest) SELECT ?,?,email,'owner',?,? FROM business_invites WHERE "+condition)
          .bind(accountId,workspace,salt,digest,input.email,token,Date.now()),
        db.prepare("INSERT INTO quote_settings(owner,settings,revision) SELECT workspace,?,? FROM accounts WHERE id=?")
          .bind(JSON.stringify({...defaults,seller:input.business}),crypto.randomUUID(),accountId),
        db.prepare("DELETE FROM business_invites WHERE email=? AND digest=?").bind(input.email,token)
      ]);
      return created.meta.changes ? reply({ok:true},201) : invalid();
    } catch { return error("Could not create the workspace. Try signing in or request a new code.",409); }
  }
  if(input.action==="login") {
    const account=await db.prepare("SELECT id,salt,digest,active,blocked_until,paid_through FROM accounts WHERE email=? AND (role='owner' OR ?=1)").bind(input.email,Number(staffEnabled))
      .first<{id:string;salt:string;digest:string;active:number;paid_through:string|null;blocked_until:number}>();
    const now=Date.now();
    const digest=await passwordHash(input.password,account?.salt??random());
    const expected=account?.digest??random();
    let mismatch=0;
    for(let i=0;i<64;i++) mismatch|=expected.charCodeAt(i)^digest.charCodeAt(i);
    if(!account || !account.active || account.blocked_until>now || mismatch) {
      if(account && account.blocked_until<=now) await db.prepare("UPDATE accounts SET blocked_until=CASE WHEN failures>=4 THEN ? ELSE 0 END, failures=(failures+1)%5 WHERE id=?")
        .bind(now+300000,account.id).run();
      return error("Sign-in failed. Check credentials or try again in five minutes.",401);
    }
    if(account.paid_through && account.paid_through<indiaDay()) return error("Your access period ended. Contact the provider to renew.",403);
    const token=random();
    const result=await db.batch([
      db.prepare("DELETE FROM sessions WHERE expires<=? OR token_hash=?").bind(now,await sessionKey(req)),
      db.prepare("UPDATE accounts SET failures=0,blocked_until=0 WHERE id=?").bind(account.id),
      db.prepare("INSERT INTO sessions(token_hash,account_id,expires) SELECT ?,id,? FROM accounts WHERE id=? AND digest=? AND active=1 AND (paid_through IS NULL OR paid_through>=date('now','+330 minutes')) AND (role='owner' OR ?=1)")
        .bind(await hash(token),now+28800000,account.id,digest,Number(staffEnabled))
    ]);
    if(!result[2].meta.changes) return error("Please sign in again.",401);
    return reply({ok:true},200,sessionCookie(req,token));
  }
  const user=await currentUser(req);
  if(!user || user.role!=="owner") return error("Owner access required.",user?403:401);
  if(input.action==="ledger" || input.action==="receipt" || input.action==="voidReceipt"){
    if(user.accountId!=="primary-owner") return error("Administrator access required.",403);
    if(input.action==="ledger"){
      const rows=await db.prepare("SELECT id,buyer,paise,paid,method,voided FROM subscription_receipts ORDER BY paid DESC,created DESC").all();
      return reply({receipts:rows.results});
    }
    if(input.action==="voidReceipt"){
      const result=await db.prepare("UPDATE subscription_receipts SET voided=? WHERE id=? AND voided IS NULL").bind(Date.now(),input.id).run();
      return result.meta.changes?reply({ok:true}):error("Already voided or unavailable. Refresh payment history.",409);
    }
    if(input.paid>indiaDay()) return error("Payment date must be today or earlier.");
    const result=await db.prepare(`INSERT INTO subscription_receipts(id,buyer,paise,paid,method,created)
      SELECT ?,id,?,?,?,? FROM accounts WHERE id=? AND role='owner' AND id<>'primary-owner'
      ON CONFLICT(id) DO NOTHING`).bind(input.id,input.paise,input.paid,input.method,Date.now(),input.buyer).run();
    return result.meta.changes?reply({ok:true},201):error("Receipt already recorded or buyer unavailable. Refresh payment history.",409);
  }
  if(input.action==="businesses" || input.action==="subscription" || input.action==="businessAccess"){
    if(user.accountId!=="primary-owner") return error("Administrator access required.",403);
    if(input.action==="businesses"){
      const rows=await db.prepare(`SELECT a.id,a.email,a.active,a.paid_through AS through,
        json_extract(q.settings,'$.seller') AS name
        FROM accounts a LEFT JOIN quote_settings q ON q.owner=a.workspace
        WHERE a.role='owner' AND a.id<>'primary-owner' ORDER BY a.email`).all();
      return reply({businesses:rows.results,today:indiaDay()});
    }
    const target=" WHERE id=? AND role='owner' AND id<>'primary-owner'";
    const change=input.action==="subscription"
      ? db.prepare("UPDATE accounts SET paid_through=?"+target).bind(input.through,input.id)
      : db.prepare("UPDATE accounts SET active=?"+target).bind(Number(input.active),input.id);
    // Discard sessions on both sides of an expiry change so renewal never revives an expired cookie.
    const invalidate=db.prepare("DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts"+target+
      " AND (active=0 OR paid_through<date('now','+330 minutes')))").bind(input.id);
    const [,result]=await db.batch([invalidate,change,invalidate]);
    return result.meta.changes?reply({ok:true}):error("Business unavailable.",404);
  }
  if(input.action==="invite" || input.action==="revoke"){
    if(user.accountId!=="primary-owner") return error("Only the original owner can manage buyer invitations.",403);
    if(input.action==="revoke"){
      await db.prepare("DELETE FROM business_invites WHERE email=?").bind(input.email).run();
      return reply({ok:true});
    }
    const code=random().slice(0,24), expires=Date.now()+48*3600000;
    const result=await db.prepare(`INSERT INTO business_invites(email,digest,expires)
      SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM accounts WHERE email=?)
      ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,expires=excluded.expires`)
      .bind(input.email,await hash(code),expires,input.email).run();
    if(!result.meta.changes) return error("This email already has an account.",409);
    return reply({code:code.match(/.{4}/g)!.join("-"),expires},201);
  }
  if(!staffEnabled) return error("Staff access is disabled.",403);
  if(input.action==="create") {
    try {await (await insert(user.userId,"staff",input.email,input.password)).run();}
    catch {return error("Cannot create this account. Check for a duplicate email.",409);}
    return reply({ok:true},201);
  }
  const scope=" WHERE workspace=? AND role='staff' AND id=?";
  const salt=random();
  const change=input.action==="reset"
    ? db.prepare("UPDATE accounts SET salt=?,digest=?,failures=0,blocked_until=0"+scope)
      .bind(salt,await passwordHash(input.password,salt),user.userId,input.id)
    : db.prepare("UPDATE accounts SET active=?"+scope).bind(Number(input.active),user.userId,input.id);
  const [result]=await db.batch([change,db.prepare("DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts"+scope+")").bind(user.userId,input.id)]);
  return result.meta.changes?reply({ok:true}):error("Staff member unavailable.",404);
}
