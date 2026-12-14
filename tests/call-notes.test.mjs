import test from "node:test";
import assert from "node:assert/strict";
import {dateCandidate,redact,validateDraft} from "../app/call-notes.ts";
test("filters identifiers in pasted text",()=>{
  assert.equal(redact("Ravi +91 90000-00012 a@b.com https://example.org Demo",["Ravi"]),"[private] [private] [private] [private] Demo");
});
test("dates require one supported day",()=>{
  const day="2026-12-31";
  assert.equal(dateCandidate("Call tomorrow",day),"2027-01-01");
  assert.equal(dateCandidate("రేపు",day),"2027-01-01");
  for(const notes of ["today or tomorrow","2026-01-01","soon","2027-02-31"]) assert.equal(dateCandidate(notes,day),null);
});
test("rejects malformed output, extra numbers, links and wrong script",()=>{
  const draft={summary:"Asked for a demo",suggestion:"Call to arrange",method:"Call",date:"2027-01-02",message:"డెమో కావాలా?"};
  const check=overrides=>validateDraft({...draft,...overrides},"Asked for a demo","Telugu",null);
  assert.equal(check({}).date,null);
  for(const bad of [{method:"Send"},{summary:""},{summary:"Costs 500"},{suggestion:"https://example.org"},{message:"Hi"},{extra:true}]) assert.throws(()=>check(bad));
});
