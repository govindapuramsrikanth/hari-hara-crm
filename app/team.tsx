"use client";
import {useState} from "react";

export type Business={id:string;email:string;name:string|null;active:number;through:string|null};
export type Receipt={id:string;buyer:string;paid:string;paise:number;method:string;voided:number|null};
export type Account={recovery?:boolean;receipts?:Receipt[];businesses?:Business[];today?:string;canInvite?:boolean;code?:string;expires?:number;email?:string;role?:"owner"|"staff";setup?:boolean;staff?:{id:string;email:string;active:number}[]};
export async function accountRequest(body?:object):Promise<Account> {
  const res=await fetch("/api/account",{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const data=await res.json() as Account & {error?:string};
  if(!res.ok) throw Error(data.error||"Please retry.");
  return data;
}
export function Team({account,update,settings}:{account:Account;update:(a:Account)=>void;settings:()=>void}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [editing,setEditing]=useState("");
  async function change(payload:object,success:string,form?:HTMLFormElement) {
    setBusy(true);setError("");setMessage("");
    try {
      await accountRequest(payload);
      form?.reset();setEditing("");
      update(await accountRequest());setMessage(success);
    } catch(e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }
  async function download(){
    setBusy(true);setError("");setMessage("");
    try {
      const res=await fetch("/api/export",{cache:"no-store"});
      if(!res.ok) throw Error("Export unavailable. Check owner access and retry.");
      const url=URL.createObjectURL(await res.blob());
      const link=document.createElement("a");
      link.href=url;link.download="CRM-business-data.xlsx";link.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setMessage("Workbook requested. Check browser downloads.");
    } catch(e){setError((e as Error).message);}
    finally {setBusy(false);}
  }
  return <div className="dialog-body team">
    <div className="capture-tools">
      <button className="button secondary" onClick={settings} disabled={busy}>Business settings</button>
      <button className="button primary" onClick={download} disabled={busy}>Export Excel</button>
    </div>
    <p>Owner · {account.email}</p>
    <ChangePassword/>
    {error && <p role="alert" className="notice error">{error}</p>}
    {message && <p role="status" className="notice success">{message}</p>}
    {account.canInvite && <><BusinessAdmin/><BuyerInvite/></>}
    {account.staff && <>
    <h3>Staff access</h3>
    {account.staff?.map(person=><section key={person.id}>
      <strong>{person.email}</strong> · {person.active?"Active":"Disabled"}
      <div className="contact-actions">
        <button disabled={busy} onClick={()=>setEditing(editing===person.id?"":person.id)}>{editing===person.id?"Cancel":"Reset password"}</button>
        <button disabled={busy} onClick={()=>change({action:"access",id:person.id,active:!person.active},person.active?"Account disabled and signed out.":"Account enabled.")}>{person.active?"Disable access":"Enable access"}</button>
      </div>
      {editing===person.id && <form onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget;
        void change({action:"reset",id:person.id,password:new FormData(form).get("password")},"Password changed. Previous sessions ended.",form);
      }}>
        <label>New password<input name="password" autoComplete="new-password" type="password" minLength={12} maxLength={128} required/></label>
        <button className="button secondary" disabled={busy}>Save password</button>
      </form>}
    </section>)}
    <h3>Add staff</h3>
    <form onSubmit={e=>{
      e.preventDefault();const form=e.currentTarget;
      void change({action:"create",...Object.fromEntries(new FormData(form))},"Staff account created.",form);
    }}>
      <label>Email<input name="email" type="email" required autoComplete="off"/></label>
      <label>Password · 12 characters minimum<input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label>
      <button className="button primary" disabled={busy}>Create staff account</button>
    </form>
    </>}
  </div>;
}

function BuyerInvite(){
  const [email,setEmail]=useState("");
  const [busy,setBusy]=useState(false);
  const [code,setCode]=useState("");
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  async function manage(action:"invite"|"revoke"){
    setBusy(true);setCode("");setStatus("");setError("");
    try{
      const result=await accountRequest({action,email});
      if(result.code && result.expires){
        setCode(result.code);
        setStatus("Valid until "+new Date(result.expires).toLocaleString()+". Copy before closing.");
      }else setStatus("No pending invitation remains for this email.");
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <section>
    <h3>Invite a business owner</h3>
    <p>Buyers get a separate workspace. Send the code privately to the address below. No email is sent automatically.</p>
    <form onSubmit={event=>{event.preventDefault();void manage("invite")}}>
      <label>Buyer email<input type="email" required maxLength={200} disabled={busy} value={email}
        onChange={event=>{setEmail(event.target.value);setCode("");setStatus("");setError("")}}/></label>
      <small>Each code works once for 48 hours. A new code replaces the previous one for this email.</small>
      <button className="button primary" disabled={busy}>Generate invitation code</button>
      <button className="text-button" type="button" disabled={busy || !email.trim()} onClick={()=>void manage("revoke")}>Revoke pending code</button>
    </form>
    {error && <p className="notice error" role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {code && <>
      <label>One-time code<input readOnly value={code} onFocus={event=>event.target.select()}/></label>
      <button type="button" className="button secondary" onClick={async()=>{
        try{
          await navigator.clipboard.writeText("Open "+location.origin+"/ and select Have an invitation? Create business account. Use "+email.trim()+" and code "+code+". Choose your own password. This code expires within 48 hours.");
          setStatus("Invitation copied. Send it privately to the buyer.");
        }catch{setError("Select and copy the code manually.");}
      }}>Copy invitation</button>
    </>}
  </section>;
}

function BusinessAdmin(){
  const [list,setList]=useState<Business[]>();
  const [today,setToday]=useState("");
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function refresh(change?:object){
    setBusy(true);setError("");setNotice("");
    try{
      if(change){await accountRequest(change);setNotice("Business access updated.");}
      const data=await accountRequest({action:"businesses"});
      if(!data.businesses || !data.today) throw Error("Sign in again to manage businesses.");
      setList(data.businesses);setToday(data.today);
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  const status=(b:Business)=>!b.active?"Suspended":b.through && b.through<today?"Expired":"Active";
  const visible=list?.filter(b=>(b.name+" "+b.email).toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="business-admin">
    <button type="button" className="button secondary" disabled={busy} onClick={()=>refresh()}>
      {busy?"Loading…":list?"Refresh businesses":"Manage businesses"}
    </button>
    {error && <p role="alert" className="notice error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {list && <>
      <h3>Business subscriptions</h3>
      <div className="business-totals">{["Active","Expired","Suspended"].map(label=>
        <div key={label}><strong>{list.filter(b=>status(b)===label).length}</strong>{label}</div>)}</div>
      <small>Access lasts through the selected date in India. Clear the date for unlimited access. Renewals do not collect payment or lift a suspension.</small>
      {!!list.length && <label>Find a business<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Business name or email"/></label>}
      {!visible?.length && <p>{list.length?"No matching businesses.":"No buyers have registered yet. Invite a business below."}</p>}
      {visible?.map(b=><section key={b.id+String(b.through)+b.active}>
        <h4>{b.name || b.email}</h4>
        <p>{b.email}</p>
        <strong>{status(b)} · {b.through?"Through "+b.through:"No expiry"}</strong>
        <form onSubmit={e=>{
          e.preventDefault();
          const through=String(new FormData(e.currentTarget).get("through")||"")||null;
          if(through===b.through)return;
          if(through && through<today && !window.confirm("End access immediately for "+b.email+"?"))return;
          void refresh({action:"subscription",id:b.id,through});
        }}>
          <label>Access through<input type="date" name="through" defaultValue={b.through||""} disabled={busy}/></label>
          <div className="capture-tools">
            <button disabled={busy} className="button primary">Save expiry</button>
            <button type="button" disabled={busy} className="button secondary" onClick={()=>{
              const start=b.through && b.through>=today?b.through:today;
              const days=b.through && b.through>=today?30:29;
              const through=new Date(Date.parse(start)+days*86400000).toISOString().slice(0,10);
              if(window.confirm("Set access for "+b.email+" through "+through+"?"))void refresh({action:"subscription",id:b.id,through});
            }}>Renew 30 days</button>
            <button type="button" disabled={busy} className="text-button" onClick={()=>{
              if(window.confirm((b.active?"Suspend access and sign out ":"Remove suspension for ")+b.email+"?"))void refresh({action:"businessAccess",id:b.id,active:!b.active});
            }}>{b.active?"Suspend":"Reactivate"}</button>
          </div>
        </form>
      </section>)}
    </>}
  </div>;
}

function ChangePassword(){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <details>
    <summary style={{cursor:"pointer",fontWeight:600}}>Change password</summary>
    <form onSubmit={async event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      if(fields.get("password")!==fields.get("confirm"))return setError("New passwords do not match.");
      setBusy(true);setError("");
      try{
        await accountRequest({action:"changePassword",current:fields.get("current"),password:fields.get("password")});
        location.replace("/?password=updated");
      }catch(e){setError((e as Error).message);setBusy(false);}
    }}>
      <label>Current password<input required type="password" name="current" autoComplete="current-password" maxLength={128}/></label>
      <label>New password · 12 to 128 characters<input required type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128}/></label>
      <label>Confirm new password<input required type="password" name="confirm" autoComplete="new-password" minLength={12} maxLength={128}/></label>
      <small>Saving signs you out on all devices. Save the new password in your password manager.</small>
      {error && <p role="alert" className="notice error">{error}</p>}
      <button disabled={busy} className="button primary">Save new password</button>
    </form>
  </details>;
}
