import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readdirSync,readFileSync} from "node:fs";
import {trainingSQL} from "../scripts/training.mjs";

test("training fixture covers overdue, untouched and closed leads at IST midnight",()=>{
  const db=new DatabaseSync(":memory:");
  for(const f of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort()) db.exec(readFileSync("drizzle/"+f,"utf8"));
  db.exec(trainingSQL(Date.parse("2026-12-31T18:30:00Z")));
  const rows=db.prepare("SELECT * FROM leads").all();
  assert.equal(rows.length,15);
  assert.equal(new Set(rows.map(r=>r.source)).size,4);
  assert(rows.some(r=>r.stage==="new" && !r.first_reply));
  assert(rows.some(r=>r.stage==="won"));
  assert(rows.some(r=>r.stage==="lost" && r.lost_reason));
  assert(rows.some(r=>r.language==="Telugu" && r.due==="2026-12-30"));
  assert(rows.some(r=>r.due==="2027-01-01"));
  assert.equal(db.prepare("SELECT count(*) AS n FROM accounts").get().n,0);
  db.close();
});
