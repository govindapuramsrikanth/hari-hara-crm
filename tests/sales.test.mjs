import test from "node:test";
import assert from "node:assert/strict";
import {sourcePerformance, winRate, groupPipeline, lossLabel} from "../app/crm-model.ts";

const base = {id:"1",stage:"won",source:"Justdial",created:"2026-12-13T18:30:00Z",campaign:"Demo"};
const other = {...base,id:"2",stage:"lost"};
const data = {leads:[base,other],quotes:[{leadId:"1"},{leadId:"1"}]};

test("one buyer contributes once per source and campaign, even across several quotes",()=>{
  const report = sourcePerformance({...data,leads:[base,other,base]});
  for (const row of [report.total,report.sources[0],report.campaigns[0]]) {
    assert.deepEqual([row.leads,row.quoted,row.won,winRate(row)],[2,1,1,0.5]);
  }
});
test("weekly reports use IST creation day, handle zero leads and keep later outcomes",()=>{
  const empty = sourcePerformance(data,"2026-12-07","2026-12-13");
  assert.equal(winRate(empty.total),0);
  assert.equal(empty.sources.length,0);
  assert.equal(sourcePerformance(data,"2026-12-14","2026-12-20").total.won,1);
});
test("manual sends survive closure and totals use the overall enquiry count",()=>{
  const leads = [base,other,{...other,id:"3",source:"Referral",quoteSentAt:base.created}];
  const report=sourcePerformance({...data,leads});
  assert.equal(report.total.quoted,2);
  assert.equal(winRate(report.total),1/3);
  assert.equal(report.sources.find(row=>row.name==="Referral").quoted,1);
});
test("legacy callback labels remain intact and demos and opt-outs stay separate",()=>{
  const leads=["waiting","revisit","contacted","demo","stop","quoted","new","interested","won","lost"].map((stage,id)=>({id,stage}));
  const groups=groupPipeline(leads);
  assert.deepEqual(groups.map(g=>g.leads.length),[1,3,1,1,1,1,1,1]);
  assert.equal(leads[0].stage,"waiting");
  assert.equal(lossLabel(other,[{leadId:"2",kind:"Lost",note:"Purchase postponed · Next year"}]),"Purchase postponed");
  assert.equal(lossLabel({...other,lostReason:"Budget"},[]),"Budget");
});
