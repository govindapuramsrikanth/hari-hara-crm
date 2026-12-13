export type Terms = {
  seller:string; address:string; phone:string; gstin:string; hsn:string;
  validity:string; warranty:string; delivery:string; advance:string; balance:string; service:string;
};
export type Settings = Terms & {
  logo?:string; templates?: Record<"English"|"Hindi"|"Telugu",string>;
  demo:boolean; inclusive:boolean; rate:number|null;
  models:{id:string;name:string;price:number}[];
};
export type TaxSplit = "local"|"interstate"|"pending";
export type Pricing = {machine:string;quantity:number;unitPrice:number;discount:number;split:TaxSplit};
export type Snapshot = ReturnType<typeof snapshot>;
export const termLabels = {
  validity:"Quote validity",warranty:"Warranty",delivery:"Delivery estimate",
  advance:"Advance",balance:"Balance",service:"Service & spare parts"
} as const;

export function currency(paise:number) {
  return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2}).format(paise/100);
}

// Rates are percentages with at most two decimals. Round once per line,
// then assign the remaining paise to the second component to reconcile totals.
export function amounts(input:Pricing, inclusive:boolean, rate:number|null) {
  const unit=Math.round(input.unitPrice*100);
  const discount=Math.round(input.discount*100);
  const subtotal=unit*input.quantity;
  if (!Number.isSafeInteger(subtotal) || unit<=0 || input.quantity<1 || input.quantity>100 ||
      !Number.isInteger(input.quantity) || !Number.isSafeInteger(discount) || discount<0 || discount>subtotal)
    throw Error("Check quantity, price and discount. Discount cannot exceed subtotal.");
  if (rate===null && !inclusive) throw Error("Set a GST rate before using exclusive prices.");
  const net=subtotal-discount;
  const bp=Math.round((rate??0)*100);
  const divisor=inclusive?10000+bp:10000;
  const tax=rate===null?null:Math.floor((net*bp+divisor/2)/divisor);
  const total=net+(inclusive?0:tax??0);
  const central=tax===null?null:Math.floor(tax/2);
  return {unit,subtotal,discount,tax,total,taxable:tax===null?null:total-tax,
    central,state:tax===null?null:tax-central!};
}
export function snapshot(settings:Settings,input:Pricing,prices?:number[]) {
  const models=prices?settings.models:settings.models.filter(m=>m.id===input.machine);
  if (!models.length) throw Error("Choose a machine.");
  const lines=models.map((m,i)=>{
    const selection=prices?{...input,unitPrice:prices[i],quantity:1,discount:0}:input;
    return {name:m.name,id:m.id,quantity:selection.quantity,...amounts(selection,settings.inclusive,settings.rate)};
  });
  const {models:catalog,...business}=settings;
  return {...business,lines,split:input.split,version:1,modelCount:catalog.length};
}
export function pending(s:Snapshot) {
  return s.rate===null || (s.rate>0 && s.split==="pending") ||
    [s.gstin,s.hsn,s.phone,s.address,s.validity,s.warranty,s.delivery,s.advance,s.balance,s.service].some(v=>!v);
}
