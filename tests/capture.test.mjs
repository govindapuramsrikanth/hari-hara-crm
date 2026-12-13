import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvLeads, pastedLeads, normalizePhone, invalidReason } from "../app/capture.ts";

test("Indian number variants share a key",()=>{
  for (const number of ["+91 90000-00001","(91)9000000001","09000000001","9000000001"])
    assert.equal(normalizePhone(number),"9000000001");
});
test("sample and quoted multiline CSV",()=>{
  const sample=csvLeads(readFileSync(new URL("../public/sample-leads.csv",import.meta.url),"utf8"));
  assert.equal(sample.length,3);
  assert.equal(sample[1].name,"డెమో రవి");
  assert.equal(sample[0].notes,"Fictional enquiry, prefers afternoon");
  assert.equal(csvLeads('name,notes\nA,"a ""quote""\nnext"')[0].notes,'a "quote"\nnext');
  assert.throws(()=>csvLeads('name,phone\n"bad,123'));
});
test("review incomplete rows and invalid numbers",()=>{
  const rows=csvLeads("name,phone,source\n,9000000001,Phone\nA,456,Phone\nB,9000000002,");
  assert.deepEqual(rows.map(r=>invalidReason(r,["Phone"],["English"])),["Missing name","Invalid Indian mobile number","Missing source"]);
});
test("JustDial labels, multiple records and free text",()=>{
  const rows=pastedLeads("Name: డెమో రవి\nMobile No: +91 90000 00002\nCity: Warangal\nName: Demo Asha\nPhone: 9000000001");
  assert.equal(rows.length,2);
  assert.equal(rows[0].location,"Warangal");
  assert.equal(rows[1].source,"Justdial");
  assert.equal(pastedLeads("Demo Asha +91 90000 00001")[0].name,"Demo Asha");
});
test("one-line pasted enquiry",()=>{
  const [lead]=pastedLeads("Customer Name: Demo Asha, Mobile No: 9000000001, City: Pune");
  assert.equal(lead.name,"Demo Asha");
  assert.equal(lead.phone,"9000000001");
  assert.equal(lead.location,"Pune");
});
test("demo import has 15 distinct valid contacts",()=>{
  const rows=csvLeads(readFileSync(new URL("../examples/demo.csv",import.meta.url),"utf8"));
  assert.equal(rows.length,15);
  assert.equal(new Set(rows.map(r=>normalizePhone(r.phone))).size,15);
  for(const row of rows)assert.ok(!invalidReason(row,["Justdial","WhatsApp","Website","Referral"],["English","Telugu","Hindi"]));
});
