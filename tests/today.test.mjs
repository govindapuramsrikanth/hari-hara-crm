import test from "node:test";
import assert from "node:assert/strict";
import {dailyQueue, timing, indiaDay} from "../app/crm-model.ts";

const now = new Date("2026-12-12T19:00:00Z"); // 00:30 IST
const lead = {id:"a",stage:"new",created:"2026-12-12T18:00:00Z"};
const task = {leadId:"a",quoteId:"12345678",status:"scheduled",scheduledAt:"2026-12-12T18:45:00Z"};
const queue = (leads=[lead],activity=[],scheduled=[])=>dailyQueue({leads,activity,scheduled,quotes:[]},now);

test("IST midnight and exact follow-up times",()=>{
  assert.equal(indiaDay(now),"2026-12-13");
  assert.equal(timing("2026-12-12T19:00:00Z",now),"Due Today");
  assert.equal(timing("2026-12-12T18:59:59Z",now),"Overdue");
  assert.equal(timing("2026-12-13T18:30:00Z",now),"Upcoming");
});
test("date-only callbacks, timed callbacks and first contact",()=>{
  const rows=queue([lead,{...lead,id:"b",due:"2026-12-13"},{...lead,id:"c",due:"2026-12-13",dueTime:"00:05"}]);
  assert.deepEqual(rows.map(r=>r.group),["Overdue","Due Today","Untouched"]);
  assert.equal(rows[2].age,"1 day old");
});
test("planning and cancellation do not imply contact",()=>{
  for(const kind of ["Scheduled follow-up cancelled","Quotation follow-up scheduled","Quotation follow-up rescheduled"])
    assert.equal(queue([lead],[{leadId:"a",kind}])[0].group,"Untouched");
  for(const kind of ["Call · Interested","WhatsApp · Awaiting callback","Call later","First reply recorded"])
    assert.equal(queue([lead],[{leadId:"a",kind}]).length,0);
  assert.equal(queue([{...lead,firstReply:"2026-12-10"}]).length,0);
});
test("multiple open tasks share one card, closed work is excluded",()=>{
  const rows=queue([{...lead,due:"2026-12-13"}],[],[task]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].group,"Overdue");
  assert.equal(rows[0].tasks.length,2);
  for(const stage of ["won","lost","stop"]) assert.equal(queue([{...lead,stage}],[],[task]).length,0);
  for(const status of ["sent","cancelled"]) assert.equal(queue([{...lead,firstReply:"2026-12-10"}],[],[{...task,status}]).length,0);
});
