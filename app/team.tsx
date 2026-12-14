"use client";
import {useState} from "react";

export type Account={email?:string;role?:"owner"|"staff";setup?:boolean;staff?:{id:string;email:string;active:number}[]};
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
    {error && <p role="alert" className="notice error">{error}</p>}
    {message && <p role="status" className="notice success">{message}</p>}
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
