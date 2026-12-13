import test from "node:test";
import assert from "node:assert/strict";
import {amounts,snapshot,pending} from "../app/pricing.ts";

const item={machine:"a",unitPrice:1180,quantity:2,discount:118,split:"local"};
test("inclusive prices extract GST once after the discount",()=>{
  const line=amounts(item,true,18);
  assert.equal(line.subtotal,236000);
  assert.equal(line.total,224200);
  assert.equal(line.taxable,190000);
  assert.equal(line.tax,34200);
  assert.equal(line.central,17100);
  assert.equal(line.state,17100);
});
test("exclusive price adds tax to net value and rounds to paise",()=>{
  const line=amounts({...item,unitPrice:1000,discount:100},false,18);
  assert.equal(line.taxable,190000);
  assert.equal(line.total,224200);
  const odd=amounts({...item,unitPrice:0.05,discount:0,quantity:1},false,18);
  assert.equal(odd.central+odd.state,1);
  assert.equal(odd.total,6);
});
test("unknown tax differs from zero and invalid discount is rejected",()=>{
  assert.equal(amounts(item,true,null).tax,null);
  assert.equal(amounts(item,true,0).tax,0);
  assert.throws(()=>amounts(item,false,null));
  assert.throws(()=>amounts({...item,discount:2361},true,18));
});
test("machine and catalog snapshots preserve names, totals, tax and terms",()=>{
  const settings={rate:18,inclusive:true,models:[{id:"a",name:"Demo model",price:1180}],warranty:"Sample warranty"};
  const single=snapshot(settings,item);
  const full=snapshot(settings,item,[1180]);
  settings.rate=0;
  settings.models[0].name="Changed";
  settings.models[0].price=100;
  settings.warranty="Changed";
  assert.equal(single.lines[0].name,"Demo model");
  assert.equal(single.lines[0].total,224200);
  assert.equal(single.warranty,"Sample warranty");
  assert.equal(full.lines[0].total,118000);
  assert.equal(full.lines[0].tax,18000);
  assert.equal(full.rate,18);
  assert.equal(pending(single),true);
});
