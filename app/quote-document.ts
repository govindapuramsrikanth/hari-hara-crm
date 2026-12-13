import {quoteNumber,showDate,type Quote} from "./crm-model";
import {machines} from "./catalog";
import {currency,pending,termLabels,type Snapshot} from "./pricing";

export function quoteTotal(q:Quote) {
  return q.catalogPrices ? "Prices by model" : currency(q.snapshot?.lines[0].total ?? Math.round(q.quantity*q.unitPrice*100));
}
export type Section={title:string;rows:[string,string][]};
export function pricingSections(s:Snapshot):Section[] {
  const mode=s.inclusive?"inclusive":"exclusive";
  const rate=s.rate===null?"Rate pending":s.rate+"%";
  return s.lines.map(line=>{
    const rows:Section["rows"]=[
      ["Quantity",String(line.quantity)],["Unit price",currency(line.unit)],
      ["Subtotal",currency(line.subtotal)],["Discount",currency(line.discount)],
      ["Taxable value",line.taxable===null?"Pending GST setup":currency(line.taxable)],
      ["GST · "+rate+" · "+mode,line.tax===null?"Pending GST setup":currency(line.tax)]
    ];
    if (line.tax!==null && s.rate) {
      if (s.split==="local") rows.push(["CGST · "+s.rate/2+"%",currency(line.central!)],["SGST · "+s.rate/2+"%",currency(line.state!)]);
      else if (s.split==="interstate") rows.push(["IGST · "+rate,currency(line.tax)]);
      else rows.push(["GST breakdown","Select tax treatment"]);
    }
    rows.push(["Total",currency(line.total)]);
    return {title:line.name,rows};
  });
}
export function documentData(q:Quote) {
  const s=q.snapshot;
  const seller=s?.seller??"Hari Hara Sugarcane Machinery";
  const status=!s?"Historical quotation":s.demo?"Fictional demo · Not for issue":pending(s)?"Draft · Owner setup incomplete":"";
  const sections:Section[]=[{title:"Prepared for",rows:[["Customer",q.customer],["Mobile","+91 "+q.phone]]}];
  if (q.location) sections[0].rows.push(["Location",q.location]);
  if (s) {
    const supplier:Section={title:"Seller details",rows:[["GSTIN",s.gstin||"Pending"],["HSN",s.hsn||"Pending"]]};
    if(s.address) supplier.rows.push(["Address",s.address]);
    if(s.phone) supplier.rows.push(["Contact",s.phone]);
    sections.push(supplier,...pricingSections(s));
    sections.push({title:"Business terms",rows:(Object.keys(termLabels) as (keyof typeof termLabels)[]).map(k=>[termLabels[k],s[k]||"Pending owner confirmation"])});
  } else if(q.catalogPrices) {
    sections.push({title:"Prices per model · GST included",rows:Object.entries(q.catalogPrices).map(([id,value])=>[machines.find(m=>m.id===id)?.name??id,currency(Math.round(value*100))])});
  } else {
    sections.push({title:machines.find(m=>m.id===q.machine)?.name??q.machine,rows:[
      ["Quantity",String(q.quantity)],["Unit price",currency(Math.round(q.unitPrice*100))],["Total · GST included",quoteTotal(q)]
    ]});
  }
  if(q.terms) sections.push({title:"Additional terms",rows:[["Notes",q.terms]]});
  return {seller,status,number:quoteNumber(q.id),date:showDate(q.created),title:q.catalogPrices?"Catalog quotation · alternatives":"Machine quotation",sections};
}
