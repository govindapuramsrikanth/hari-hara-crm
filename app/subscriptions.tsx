"use client";
import {useEffect,useState} from "react";
import {accountRequest,type Receipt} from "./team";

const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2}).format(paise/100);
const day=(value:string)=>new Date(value).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
async function read(){
  const [directory,ledger]=await Promise.all([accountRequest({action:"businesses"}),accountRequest({action:"ledger"})]);
  if(!directory.businesses || !ledger.receipts || !directory.today)throw Error("Sign in again to view subscriptions.");
  return {buyers:directory.businesses,rows:ledger.receipts,today:directory.today};
}
export function Subscriptions({today}:{today:string}){
  const [data,setData]=useState<Awaited<ReturnType<typeof read>>>();
  const [filter,setFilter]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [requestId,setRequestId]=useState("");
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let active=true;
    read().then(result=>{if(active){setData(result);setError("");}}).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false};
  },[today,reload]);
  async function save(body:object,message:string,form?:HTMLFormElement){
    setBusy(true);setError("");setNotice("");
    try{
      await accountRequest(body);
      setNotice(message);
      if(form){form.reset();setRequestId("");}
      setData(await read());
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  const buyers=data?.buyers??[], rows=data?.rows??[];
  const current=data?.today??today;
  const due=buyers.filter(b=>b.active && b.through).map(b=>({...b,days:(Date.parse(b.through!)-Date.parse(current))/86400000}))
    .filter(b=>b.days<=7).sort((a,b)=>a.days-b.days);
  const received=rows.filter(r=>!r.voided);
  const sum=(items:Receipt[])=>money(items.reduce((n,r)=>n+r.paise,0));
  const visible=rows.filter(r=>!filter || r.buyer===filter);
  const names=new Map(buyers.map(b=>[b.id,b.name||b.email]));
  return <div className="subscriptions">
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p className="notice success" role="status">{notice}</p>}
    {!data && !error && <p>Loading subscriptions…</p>}
    {data && <>
      <div className="sub-metrics">
        <div><small>Received this month</small><strong>{sum(received.filter(r=>r.paid.slice(0,7)===current.slice(0,7)))}</strong></div>
        <div><small>All payments received</small><strong>{sum(received)}</strong></div>
        <div><small>Due within 7 days</small><strong>{due.filter(b=>b.days>=0).length}</strong></div>
        <div><small>Expired</small><strong>{due.filter(b=>b.days<0).length}</strong></div>
      </div>
      <div className="sub-columns">
        <section className="panel">
          <h2>Renewal reminders</h2>
          <p>Use Owner tools → Manage businesses to renew access. Suspended accounts are excluded.</p>
          {!due.length && <p>No overdue or upcoming renewals.</p>}
          {due.map(b=><div className="sub-item" key={b.id}><div><strong>{b.name}</strong><small>{b.email}</small></div>
            <div><strong>{b.days<0?"Expired":b.days===0?"Ends today":"Ends in "+b.days+(b.days===1?" day":" days")}</strong><small>{day(b.through!)}</small></div></div>)}
        </section>
        <section className="panel">
          <h2>Record payment</h2>
          <p>Log money you already received. Access dates stay unchanged.</p>
          {!buyers.length?<p>Invite your first business in Owner tools to start recording payments.</p>:
          <form onSubmit={e=>{
            e.preventDefault();
            const fields=new FormData(e.currentTarget);
            const id=requestId||crypto.randomUUID();
            setRequestId(id);
            void save({action:"receipt",id,buyer:fields.get("buyer"),paise:Math.round(Number(fields.get("amount"))*100),paid:fields.get("paid"),method:fields.get("method")},"Payment recorded.",e.currentTarget);
          }}>
            <label>Business<select required name="buyer" defaultValue=""><option disabled value="">Select business</option>{buyers.map(b=><option key={b.id} value={b.id}>{b.name} · {b.email}</option>)}</select></label>
            <label>Amount (₹)<input required name="amount" type="number" inputMode="decimal" min=".01" max="10000000" step=".01"/></label>
            <label>Payment date<input required name="paid" type="date" defaultValue={current} max={current}/></label>
            <label>Payment method<select name="method"><option>UPI</option><option>Bank transfer</option><option>Cash</option><option>Other</option></select></label>
            <button disabled={busy} className="button primary">Save payment</button>
          </form>}
        </section>
      </div>
      <section className="panel">
        <h2>Payment history</h2>
        <label>Filter by business<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All businesses</option>{buyers.map(b=><option key={b.id} value={b.id}>{b.name} · {b.email}</option>)}</select></label>
        <p>Recorded total · {sum(visible.filter(r=>!r.voided))}</p>
        {!visible.length && <p>No payments recorded.</p>}
        {visible.map(r=><div className="sub-item" key={r.id}>
          <div><strong>{names.get(r.buyer)}</strong><small>{day(r.paid)} · {r.method}</small></div>
          <div><strong>{money(r.paise)}</strong>{r.voided?<small>Voided</small>:<button type="button" className="text-button" disabled={busy} onClick={()=>{
            if(window.confirm("Void "+money(r.paise)+" for "+names.get(r.buyer)+"? This excludes it from totals and does not refund money."))void save({action:"voidReceipt",id:r.id},"Payment voided.");
          }}>Void entry</button>}</div>
        </div>)}
      </section>
    </>}
    <button className="button secondary" disabled={busy} onClick={()=>setReload(n=>n+1)}>Refresh subscriptions</button>
  </div>;
}
