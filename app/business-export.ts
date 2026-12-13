import {strToU8,zipSync} from "fflate";
import {indiaDay,showSchedule,sourcePerformance,stages,winRate,quoteNumber,lossLabel,type Workspace} from "./crm-model";
import {defaults} from "./quote-defaults";
import {machines} from "./catalog";

type Value=string|number|null|undefined;
type Sheet={name:string;rows:Value[][]};
const xml=(value:string)=>value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const relationships="http://schemas.openxmlformats.org/package/2006/relationships";
const mime="application/vnd.openxmlformats-officedocument.spreadsheetml.";
const col=(i:number)=>String.fromCharCode(65+i);

// Use explicit inline strings so phones, Telugu and formula-like text stay literal.
function workbook(sheets:Sheet[]) {
  const files:Record<string,Uint8Array>={};
  const add=(path:string,body:string)=>{files[path]=strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+body);};
  add("_rels/.rels",'<Relationships xmlns="'+relationships+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  add("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="'+mime+'worksheet+xml"/>').join("")+'</Types>');
  add("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>');
  add("xl/_rels/workbook.xml.rels",'<Relationships xmlns="'+relationships+'"><Relationship Id="styles" Type="'+rel+'/styles" Target="styles.xml"/>'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'</Relationships>');
  add("xl/styles.xml",'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF205C43"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  sheets.forEach(({rows},i)=>{
    const columns=rows[0].map((v,j)=>{
      const width=rows.reduce((w,r)=>Math.max(w,Math.min(55,String(r[j]??"").length+5)),15);
      return '<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+width+'" customWidth="1"/>';
    });
    const body=rows.map((row,r)=>'<row r="'+(r+1)+'"'+(!r?' ht="24" customHeight="1"':'')+'>'+row.map((value,j)=>{
      const style=!r?1:rows[0][j]==="Win rate"?2:0;
      const tag='<c r="'+col(j)+(r+1)+'" s="'+style+'"';
      return typeof value==="number"?tag+'><v>'+value+'</v></c>':tag+' t="inlineStr"><is><t xml:space="preserve">'+xml(value??"")+'</t></is></c>';
    }).join("")+'</row>').join("");
    add("xl/worksheets/sheet"+(i+1)+".xml",'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columns.join("")+'</cols><sheetData>'+body+'</sheetData><autoFilter ref="A1:'+col(rows[0].length-1)+rows.length+'"/></worksheet>');
  });
  return zipSync(files,{level:4});
}

export function businessExport(data:Workspace) {
  const settings=data.settings??defaults;
  const lead=new Map(data.leads.map(l=>[l.id,l]));
  const name=(id:string)=>lead.get(id)?.name;
  const phone=(id:string)=>lead.get(id)?.phone;
  const model=(id:string)=>settings.models.find(m=>m.id===id)?.name??id;
  const historical=(id:string)=>machines.find(m=>m.id===id)?.name??id;
  const money=(n?:number|null)=>n==null?null:n/100;
  const report=sourcePerformance(data);
  const lines:Value[][]=[["Quote","Model","Quantity","Unit INR","Subtotal INR","Discount INR","Taxable INR","GST INR","CGST INR","SGST INR","IGST INR","Total INR"]];
  for(const q of data.quotes) {
    const number=quoteNumber(q.id),s=q.snapshot;
    if(s) for(const l of s.lines) lines.push([number,l.name,l.quantity,money(l.unit),money(l.subtotal),money(l.discount),money(l.taxable),money(l.tax),
      s.split==="local"?money(l.central):null,s.split==="local"?money(l.state):null,s.split==="interstate"?money(l.tax):null,money(l.total)]);
    else for(const [id,price] of Object.entries(q.catalogPrices??{[q.machine]:q.unitPrice})) {
      const qty=q.catalogPrices?1:q.quantity;
      lines.push([number,historical(id),qty,price,qty*price,null,null,null,null,null,null,qty*price]);
    }
  }
  return workbook([
    {name:"Leads",rows:[["Name","Mobile","Source","Location","Language","Interest","Status","Loss reason","Notes","Campaign","Source URL","Created IST","Updated IST","First reply IST","Quote sent IST","Next action","Date","Time IST"],
      ...data.leads.map(l=>[l.name,l.phone,l.source,l.location,l.language,model(l.interest),stages[l.stage],l.stage==="lost"?lossLabel(l,data.activity):"",l.notes,l.campaign,l.contentUrl,showSchedule(l.created),showSchedule(l.updated),l.firstReply&&showSchedule(l.firstReply),l.quoteSentAt&&showSchedule(l.quoteSentAt),l.nextAction,l.due,l.dueTime])]},
    {name:"Follow-ups",rows:[["Customer","Mobile","Action","Date","Time IST","Status","Quote","Message","Approved IST"],
      ...data.leads.filter(l=>l.due).map(l=>[l.name,l.phone,l.nextAction||"Call",l.due,l.dueTime,"Open"]),
      ...data.scheduled.map(s=>[name(s.leadId),phone(s.leadId),"WhatsApp",indiaDay(new Date(s.scheduledAt)),new Date(Date.parse(s.scheduledAt)+19800000).toISOString().slice(11,16),s.status,quoteNumber(s.quoteId),s.message,s.approvedAt&&showSchedule(s.approvedAt)])]},
    {name:"Activities",rows:[["Customer","Mobile","Activity","Notes","Next date","Created IST"],...data.activity.map(a=>[name(a.leadId),phone(a.leadId),a.kind,a.note,a.due,showSchedule(a.created)])]},
    {name:"Quotations",rows:[["Quote","Customer","Mobile","Location","Created IST","Type","Total INR","Seller","GSTIN","HSN","GST %","Pricing","Split","Validity","Warranty","Delivery","Advance","Balance","Service","Notes","Demo"],
      ...data.quotes.map(q=>{const s=q.snapshot;return [quoteNumber(q.id),q.customer,q.phone,q.location,showSchedule(q.created),q.catalogPrices?"Alternatives":"Machine",q.catalogPrices?null:s?s.lines[0].total/100:q.unitPrice*q.quantity,s?.seller,s?.gstin,s?.hsn,s?.rate,s?.inclusive===false?"Exclusive":"Inclusive",s?.split,s?.validity,s?.warranty,s?.delivery,s?.advance,s?.balance,s?.service,q.terms,s?.demo?"Yes":""];})]},
    {name:"Line items",rows:lines},
    {name:"Catalog",rows:[["Model","Price INR","HSN","GST %","Pricing"],...settings.models.map(m=>[m.name,m.price,settings.hsn,settings.rate,settings.inclusive?"Inclusive":"Exclusive"])]},
    {name:"Sources",rows:[["Source","Enquiries","Quoted","Won","Win rate"],...report.sources.map(r=>[r.name,r.leads,r.quoted,r.won,winRate(r)])]},
    {name:"Business",rows:[["Field","Value"],...Object.entries(settings).filter(([key])=>["seller","phone","address","gstin","hsn","validity","warranty","delivery","advance","balance","service","demo"].includes(key)).map(([key,v])=>[key,String(v)]),...Object.entries(settings.templates??{}).map(([k,v])=>[k+" reply",v])]}
  ]);
}
