import {strict as assert} from "node:assert";
import {unzipSync,strFromU8} from "fflate";
import {randomUUID} from "node:crypto";

// Run only against the dedicated, empty local verification instance.
const base="http://127.0.0.1:8789/api/";
async function call(path,body,cookie="",status=200){
  const r=await fetch(base+path,{headers:{"Content-Type":"application/json",Cookie:cookie},...(body?{method:"POST",body:JSON.stringify(body)}:{})});
  if(r.status!==status) throw Error(path+" expected "+status+" got "+r.status+" "+(await r.text()).slice(0,100));
  return r;
}
const account=async(cookie="")=>(await call("account",null,cookie)).json();
assert.equal((await account()).setup,true,"Use a fresh verification database");
const ownerEmail="demo-owner@example.invalid",staffEmail="demo-staff@example.invalid";
const secret=randomUUID(),staffSecret=randomUUID();
const setup={action:"setup",email:ownerEmail,password:secret,staffEmail,staffPassword:staffSecret};
await call("crm",null,"",401);
await call("export",null,"",401);
await call("account",setup,"",201);
await call("account",setup,"",403);
async function login(email,password) {
  const res=await call("account",{action:"login",email,password});
  const set=res.headers.get("set-cookie");
  assert.match(set,/HttpOnly/i);
  return set.split(";")[0];
}
const owner=await login(ownerEmail,secret);
const staff=await login(staffEmail,staffSecret);
assert.equal((await account(owner)).role,"owner");
assert.equal((await account(staff)).role,"staff");
assert.equal((await account(staff)).staff,undefined);
const staffId=(await account(owner)).staff[0].id;
const crm=async(cookie)=>(await call("crm",null,cookie)).json();
const before=await crm(owner);
const settings={action:"settings",settings:{...before.settings,templates:{Telugu:"డెమో",Hindi:"",English:"Hello {name}"}},settingsRevision:before.settingsRevision};
await call("crm",settings,staff,403);
await call("crm",settings,owner);
await call("account",{action:"create",email:"another@example.invalid",password:randomUUID()},staff,403);
await call("export",null,staff,403);
await call("market",null,staff,403);
const {id}=await (await call("crm",{action:"lead",name:"డెమో రవి",phone:"9000000012",source:"Justdial",notes:"=1+1"},staff,201)).json();
const latest=await crm(owner);
assert.equal(latest.leads[0].id,id);
const request={id,notes:"డెమో రవి 9000000012 wants a demo"};
await call("call-notes",request,"",401);
await call("call-notes",{...request,id:randomUUID()},staff,404);
await call("call-notes",request,staff,503);
const reviewed={summary:"Requested a demo",suggestion:"Arrange a demo",message:"When would a demo suit you?"};
if(globalThis.mockNotes){
  let sent;
  globalThis.mockNotes(body=>{
    sent=body;
    const text=JSON.stringify({...reviewed,method:"Demo",date:null});
    return Response.json({status:"completed",output:[{type:"message",content:[{type:"output_text",text}]}]});
  });
  const {draft}=await (await call("call-notes",request,staff)).json();
  assert.equal(draft.message,reviewed.message);
  assert.equal(sent.store,false);
  assert.doesNotMatch(sent.input,/డెమో రవి|9000000012/);
  globalThis.mockNotes(()=>Response.json({status:"incomplete"}));
  await call("call-notes",request,staff,502);
  globalThis.mockNotes(null);
  assert.deepEqual((await crm(owner)).leads,latest.leads);
}
const quote={action:"quote",id,operationId:randomUUID(),settingsRevision:latest.settingsRevision,quantity:1,unitPrice:180000,machine:"2hp-5",terms:"Fictional"};
await call("crm",{...quote,unitPrice:100},staff,403);
await call("crm",quote,staff,201);
await call("crm",{action:"followup",id,revision:latest.leads[0].revision,stage:"interested",note:"Demo call",reviewed,due:"2030-01-01",reason:""},staff);
await call("crm",{action:"approveSchedule",id,scheduleId:randomUUID(),scheduleRevision:randomUUID(),phone:"9000000012"},staff,403);
const res=await call("export",null,owner);
const zip=unzipSync(new Uint8Array(await res.arrayBuffer()));
const xml=Object.values(zip).map(v=>strFromU8(v)).join("");
assert.match(xml,/డెమో రవి/);
assert.match(xml,/9000000012/);
assert.match(xml,/Demo call/);
assert.match(xml,/Requested a demo/);
assert.match(xml,/Line items/);
assert.match(xml,/=1\+1/);
for (const value of [secret,staffSecret,ownerEmail,staffEmail,staffId,"token_hash","password","<f>"]) assert(!xml.includes(value));
assert.equal(Object.keys(zip).filter(k=>k.startsWith("xl/worksheets/")).length,8);
await call("account",{action:"access",id:staffId,active:false},owner);
await call("crm",null,staff,401);
await call("account",{action:"login",email:staffEmail,password:staffSecret},"",401);
await call("account",{action:"access",id:staffId,active:true},owner);
const active=await login(staffEmail,staffSecret);
const fresh=randomUUID();
await call("account",{action:"reset",id:staffId,password:fresh},owner);
await call("crm",null,active,401);
await login(staffEmail,fresh);
await call("account",{action:"logout"},owner);
await call("export",null,owner,401);
console.log("PASS: setup, sign-in, server permissions, shared work, XLSX contents, revocation and logout");
