import test from "node:test";
import assert from "node:assert/strict";
import {estimate} from "../app/payback.ts";
test("payback rounds up to whole selling days using paise",()=>{
  assert.deepEqual(estimate(["50000","100","20","8.01","200"]),{daily:99900,days:51});
});
test("break-even and losses cannot recover the investment",()=>{
  for(const fixed of ["1200","1300"])assert.equal(estimate(["50000","100","20","8",fixed]).days,null);
});
test("incomplete, fractional glass and negative inputs",()=>{
  for(const count of ["","1.5","-2","0"])assert.equal(estimate(["50000",count,"20","8","0"]),null);
});
