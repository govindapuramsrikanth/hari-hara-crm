import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {build} from "esbuild";
import {runInThisContext} from "node:vm";

// Exercise the real handlers offline with the subset of D1 used by this CRM.
const db=new DatabaseSync(":memory:");
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())
  db.exec(readFileSync("drizzle/"+file,"utf8"));
const DB={
  prepare(sql){
    const stmt=db.prepare(sql);
    let args=[];
    return {
      bind(...values){args=values;return this},
      first(){return stmt.get(...args)??null},
      all(){return {results:stmt.all(...args)}},
      run(){return stmt.columns().length?this.all():{meta:stmt.run(...args)}}
    };
  },
  batch(statements){
    db.exec("BEGIN");
    try{
      const results=statements.map(s=>s.run());
      db.exec("COMMIT");
      return results;
    }catch(error){db.exec("ROLLBACK");throw error}
  }
};
const env={DB,CRM_LOCAL_SETUP:"1"};
const routes={};
for(const name of ["account","crm","export","market","call-notes"]){
  const result=await build({entryPoints:["app/api/"+name+"/route.ts"],platform:"node",format:"cjs",bundle:true,write:false,external:["cloudflare:workers"]});
  const mod={exports:{}};
  runInThisContext("(function(module,require){"+result.outputFiles[0].text+"\n})")(mod,id=>{
    if(id==="cloudflare:workers")return {env,waitUntil:promise=>{pendingMail=promise}};
    return process.getBuiltinModule(id);
  });
  routes[name]=mod.exports;
}
let provider,pendingMail,mailHandler;
globalThis.mockMail=handler=>{
  env.BREVO_API_KEY="test";
  env.RECOVERY_FROM="service@example.invalid";
  mailHandler=handler;
};
globalThis.waitForMail=()=>pendingMail;
globalThis.ageMail=()=>db.exec("UPDATE accounts SET recovery_sent=recovery_sent-1000000");

globalThis.mockNotes=handler=>{
  env.OPENAI_API_KEY=handler?"fake":"";
  provider=handler;
};
globalThis.fetch=async(url,init)=>{
  if(new URL(url).hostname==="api.brevo.com"){
    if(init.redirect!=="manual") throw Error("Workers must handle Brevo redirects manually");
    return mailHandler(JSON.parse(init.body));
  }
  if(new URL(url).hostname==="api.openai.com") return provider(JSON.parse(init.body));
  const request=new Request(url,init);
  return routes[new URL(url).pathname.split("/").pop()][request.method](request);
};
globalThis.seedStaff=async(id,email)=>{
  const token="a".repeat(64);
  const {createHash}=await import("node:crypto");
  db.prepare("INSERT INTO accounts(id,workspace,email,role,salt,digest) SELECT ?,workspace,?,'staff',salt,digest FROM accounts WHERE role='owner'").run(id,email);
  db.prepare("INSERT INTO sessions(token_hash,account_id,expires) VALUES(?,?,?)").run(createHash("sha256").update(token).digest("hex"),id,Date.now()+60000);
  return "hh_session="+token;
};
globalThis.expireInvite=email=>db.prepare("UPDATE business_invites SET expires=0 WHERE email=?").run(email);
await import("./access.mjs");
db.close();
