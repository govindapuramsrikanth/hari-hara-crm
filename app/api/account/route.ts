import {env} from "cloudflare:workers";
import {z} from "zod";
import {currentUser,hash,passwordHash,random,safeWrite,sessionCookie,sessionKey} from "../../auth";

export const dynamic="force-dynamic";
const email=z.string().trim().toLowerCase().max(200).email();
const password=z.string().min(12).max(128);
const id=z.string().uuid();
const schema=z.discriminatedUnion("action",[
  z.object({action:z.literal("setup"),email,password,staffEmail:email,staffPassword:password}),
  z.object({action:z.literal("login"),email,password:z.string().min(1).max(128)}),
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
  if(!user) return reply({setup:await canSetup(req,db)});
  const staff=user.role==="owner"?(await db.prepare("SELECT id,email,active FROM accounts WHERE workspace=? AND role='staff' ORDER BY email").bind(user.userId).all()).results:undefined;
  return reply({email:user.email,role:user.role,staff});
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
    if(input.email===input.staffEmail || input.password===input.staffPassword) return error("Choose different emails and passwords for the two accounts.");
    try {
      await db.batch([await insert("local-demo","owner",input.email,input.password),await insert("local-demo","staff",input.staffEmail,input.staffPassword)]);
    } catch {return error("Accounts could not be created. Reload to check setup.",409);}
    return reply({ok:true},201);
  }
  if(input.action==="login") {
    const account=await db.prepare("SELECT id,salt,digest,active,blocked_until FROM accounts WHERE email=?").bind(input.email)
      .first<{id:string;salt:string;digest:string;active:number;blocked_until:number}>();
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
    const token=random();
    const result=await db.batch([
      db.prepare("DELETE FROM sessions WHERE expires<=? OR token_hash=?").bind(now,await sessionKey(req)),
      db.prepare("UPDATE accounts SET failures=0,blocked_until=0 WHERE id=?").bind(account.id),
      db.prepare("INSERT INTO sessions(token_hash,account_id,expires) SELECT ?,id,? FROM accounts WHERE id=? AND digest=? AND active=1")
        .bind(await hash(token),now+28800000,account.id,digest)
    ]);
    if(!result[2].meta.changes) return error("Please sign in again.",401);
    return reply({ok:true},200,sessionCookie(req,token));
  }
  const user=await currentUser(req);
  if(!user || user.role!=="owner") return error("Owner access required.",user?403:401);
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
