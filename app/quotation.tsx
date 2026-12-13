"use client";
import {useState,type ReactNode} from "react";
import type {Lead,Quote} from "./crm-model";
import {defaults} from "./quote-defaults";
import {currency,pending,snapshot,termLabels,type Settings,type TaxSplit} from "./pricing";
import {documentData,pricingSections,type Section} from "./quote-document";
import {normalizePhone} from "./capture";

type Props={settings:Settings;actions:(label:string)=>ReactNode};
const keys=Object.keys(termLabels) as (keyof typeof termLabels)[];
const sample:Partial<Settings>={
  demo:true,seller:"Hari Hara Machinery · Demo",address:"Demo premises, Hyderabad",phone:"Demo contact",
  gstin:"DEMO00000000000",hsn:"0000",rate:18,inclusive:true,validity:"15 days from issue",
  warranty:"12 months for manufacturing defects",delivery:"10 business days after advance",
  advance:"30% with order",balance:"70% before dispatch",service:"Service by appointment. Spares quoted separately."
};
export function QuoteSettings({settings,actions,save}:Props & {save:(s:Settings)=>void}) {
  const [s,set]=useState(settings);
  const [logoError,setLogoError]=useState("");
  const templates=s.templates??{Telugu:"",Hindi:"",English:""};
  const fields={seller:"Seller name",address:"Seller address",phone:"Business contact",gstin:"Seller GSTIN",hsn:"HSN"};
  return <form onSubmit={e=>{e.preventDefault();save(s);}}>
    <div className="dialog-body form-grid pricing">
      <p className="span-full form-context">Only new quotations use these settings. Confirm the tax rate, classification, model names and terms before issuing.</p>
      <button type="button" className="button secondary span-full" onClick={()=>set({...s,...sample})}>Fill fictional demo terms & tax</button>
      {s.demo && <div className="span-full notice error">Fictional demo settings. Quotes are marked as samples.
        <button className="text-button" type="button" onClick={()=>set({...defaults,models:s.models,logo:s.logo,templates:s.templates})}>Clear demo fields</button></div>}
      {(Object.keys(fields) as (keyof typeof fields)[]).map(k=><label key={k}>{fields[k]}<input value={s[k]} required={k==="seller"} maxLength={k==="gstin"?15:k==="hsn"?8:k==="phone"?80:k==="seller"?120:300} onChange={e=>set({...s,[k]:e.target.value})}/></label>)}
      <div className="span-full">
        <label>Business logo · PNG or JPEG up to 24 KB<input type="file" accept="image/png,image/jpeg" onChange={e=>{
          const file=e.target.files?.[0];
          if(!file) return;
          if(file.size>24576 || !["image/png","image/jpeg"].includes(file.type)) {setLogoError("Choose a PNG or JPEG up to 24 KB.");return;}
          const reader=new FileReader();
          reader.onload=()=>{set(prev=>({...prev,logo:String(reader.result)}));setLogoError("");};
          reader.onerror=()=>setLogoError("Could not read the logo.");
          reader.readAsDataURL(file);
        }}/></label>
        {logoError && <p role="alert">{logoError}</p>}
        {s.logo && <><img width={52} height={52} alt="Logo preview" src={s.logo}/><button className="text-button" type="button" onClick={()=>set({...s,logo:""})}>Remove logo</button></>}
      </div>
      <details className="span-full"><summary>First-reply templates</summary>
        <p>Use {"{name}"} and {"{business}"}. Leave blank for the standard reply. Selected machine details are appended.</p>
        {(["English","Telugu","Hindi"] as const).map(lang=><label key={lang}>{lang} reply<textarea maxLength={500} value={templates[lang]}
          onChange={e=>set({...s,templates:{...templates,[lang]:e.target.value}})}/></label>)}
      </details>
      <label>GST rate (%)<input type="number" min="0" max="100" step="0.01" required={!s.inclusive} value={s.rate??""} onChange={e=>set({...s,rate:e.target.value===""?null:Number(e.target.value)})}/></label>
      <label className="span-full">Catalog prices<select value={s.inclusive?"included":"extra"} onChange={e=>set({...s,inclusive:e.target.value==="included"})}>
        <option value="included">GST included in price</option><option value="extra">GST added to price</option>
      </select></label>
      <h3 className="span-full">Models and prices</h3>
      {s.models.map((m,i)=><div className="span-full price-edit" key={m.id}>
        <label>Model · {m.id}<input required maxLength={90} value={m.name} onChange={e=>set({...s,models:s.models.map((v,j)=>i===j?{...v,name:e.target.value}:v)})}/></label>
        <label>Price (₹)<input required type="number" min=".01" step=".01" max={10000000} defaultValue={m.price} onChange={e=>set({...s,models:s.models.map((v,j)=>i===j?{...v,price:Number(e.target.value)}:v)})}/></label>
      </div>)}
      <h3 className="span-full">Standard terms</h3>
      {keys.map(k=><label key={k}>{termLabels[k]}<textarea rows={2} maxLength={k==="service"||k==="warranty"?300:160} value={s[k]} onChange={e=>set({...s,[k]:e.target.value})}/></label>)}
    </div>{actions("Save settings")}
  </form>;
}

function Breakdown({sections}:{sections:Section[]}) {
  return <>{sections.map((section,i)=><section className="price-section" key={i}>
    <h3>{section.title}</h3>
    <dl>{section.rows.map(([k,v])=><div key={k} className={k.startsWith("Total")?"price-final":""}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </section>)}</>;
}

export function QuoteForm({owner,lead,settings:s,actions,save}:Props & {owner:boolean;lead:Lead;save:(action:string,values:object)=>void}) {
  const [full,setFull]=useState(false);
  const [id,select]=useState(lead.interest||s.models[0].id);
  const model=s.models.find(m=>m.id===id)??s.models[0];
  const [units,setUnits]=useState("1");
  const [discount,setDiscount]=useState("0");
  const [price,setPrice]=useState(String(model.price));
  const [split,setSplit]=useState<TaxSplit>("pending");
  const [prices,setPrices]=useState(s.models.map(m=>String(m.price)));
  const input={machine:model.id,quantity:Number(units),unitPrice:Number(price),discount:Number(discount),split};
  let review:ReturnType<typeof snapshot>|undefined,problem="";
  try {review=snapshot(s,input,full?prices.map(Number):undefined);}
  catch(e) {problem=(e as Error).message;}
  return <form onSubmit={e=>{
    e.preventDefault();
    if(!review) return;
    const terms=new FormData(e.currentTarget).get("terms");
    if(full) save("catalogQuote",{prices:prices.map(Number),split,terms});
    else save("quote",{...input,terms});
  }}>
    <div className="dialog-body form-grid pricing">
      <p className="form-context span-full">{lead.name} · {s.inclusive?"GST included":"GST extra"} · {s.rate===null?"Rate pending":s.rate+"% GST"}</p>
      <label>Quotation type<select value={full?"catalog":"machine"} onChange={e=>setFull(e.target.value==="catalog")}>
        <option value="machine">One machine</option><option value="catalog">All machines</option>
      </select></label>
      <label>Tax treatment<select value={split} onChange={e=>setSplit(e.target.value as TaxSplit)}>
        <option value="pending">Pending review</option><option value="local">CGST + SGST</option><option value="interstate">IGST</option>
      </select></label>
      {full ? s.models.map((m,i)=><label key={m.id}>{m.name} (₹)<input type="number" min=".01" max={10000000} step=".01" required readOnly={!owner} value={prices[i]} onChange={e=>setPrices(prices.map((v,j)=>i===j?e.target.value:v))}/></label>) : <>
        <label className="span-full">Machine model<select value={model.id} onChange={e=>{
          select(e.target.value);setPrice(String(s.models.find(m=>m.id===e.target.value)!.price));
        }}>{s.models.map(m=><option key={m.id} value={m.id}>{m.name} · {currency(Math.round(m.price*100))}</option>)}</select></label>
        <label>Quantity<input type="number" min={1} max={100} step={1} required value={units} onChange={e=>setUnits(e.target.value)}/></label>
        <label>Unit price (₹)<input type="number" min=".01" max={10000000} step=".01" required readOnly={!owner} value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <label>Line discount (₹)<input type="number" min="0" step=".01" required value={discount} onChange={e=>setDiscount(e.target.value)}/></label>
      </>}
      {problem && <p role="alert" className="notice error span-full">{problem}</p>}
      {review && <div className="span-full">
        {(s.demo || pending(review)) && <p className="notice error">{s.demo?"Fictional demo · Not for issue.":"Draft · Complete Quote settings and tax treatment before issuing."}</p>}
        <Breakdown sections={pricingSections(review)}/>
        <details><summary>Seller and terms</summary><p>{s.seller} · GSTIN {s.gstin||"pending"} · HSN {s.hsn||"pending"}</p>
          {keys.map(k=><p key={k}>{termLabels[k]} · {s[k]||"Pending"}</p>)}
        </details>
      </div>}
      <label className="span-full">Additional terms<textarea rows={2} name="terms" maxLength={600}/></label>
    </div>{actions("Save quotation")}
  </form>;
}

export function QuoteDocument({quote}:{quote:Quote}) {
  const info=documentData(quote);
  return <article className="quote-document">
    <div className="quote-head">{quote.snapshot?.logo && <img width={46} height={46} src={quote.snapshot.logo} alt=""/>}<strong>{info.seller}</strong><span>{info.number}</span></div>
    <h2>{info.title}</h2><p>{info.date}</p>
    {info.status && <p className="quote-state">{info.status}</p>}
    <Breakdown sections={info.sections}/>
  </article>;
}

export function QuoteTools({quote,lead,draft}:{quote:Quote;lead?:Lead;draft:string}) {
  const [message,setMessage]=useState(draft);
  const [status,setStatus]=useState("");
  const [working,setWorking]=useState(false);
  const phone=normalizePhone(quote.phone);
  const allow=lead && lead.stage!=="stop" && /^[6-9]\d{9}$/.test(phone) && phone===normalizePhone(lead.phone);
  return <div className="quote-tools">
    <button className="button primary" disabled={working} onClick={async()=>{
      setWorking(true);setStatus("");
      try {await (await import("./quote-pdf")).downloadQuote(quote);setStatus("PDF download requested. Check browser downloads.");}
      catch {setStatus("Could not create the PDF. Use Print and choose Save as PDF.");}
      finally {setWorking(false);}
    }}>{working?"Preparing PDF…":"Download PDF"}</button>
    <button className="button secondary" onClick={()=>window.print()}>Print</button>
    {status && <p role="status">{status}</p>}
    <details>
      <summary>Share on WhatsApp</summary>
      <p>No public link. Download the PDF, check the message, then attach the file manually in WhatsApp. Opening a draft does not record a send.</p>
      <label>Message for +91 {quote.phone}<textarea rows={4} value={message} onChange={e=>setMessage(e.target.value)}/></label>
      {allow && message.trim()?<a className="button whatsapp" target="_blank" rel="noreferrer" href={"https://wa.me/91"+phone+"?text="+encodeURIComponent(message.trim())}>Open WhatsApp draft</a>:
        <p>Check contact permission, matching phone numbers and message.</p>}
    </details>
  </div>;
}
