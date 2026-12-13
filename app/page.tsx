"use client";
import {useEffect,useState} from "react";
import {Crm,Brand} from "./workspace";
import {accountRequest,type Account} from "./team";

export default function Home() {
  const [account,setAccount]=useState<Account>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    let active=true;
    const check=()=>accountRequest().then(next=>{
      if(active) {setAccount(next);setError("");}
    }).catch(()=>{if(active) {setAccount(undefined);setError("Cannot connect to the workspace. Check the server and try again.");}});
    void check();
    function resume(){if(document.visibilityState==="visible") void check();}
    document.addEventListener("visibilitychange",resume);
    const timer=setInterval(resume,60000);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",resume);};
  },[]);
  if(account?.role) return <Crm key={account.email} account={account} updateAccount={setAccount}/>;
  const setup=account?.setup;
  return <main className="sign-in"><section className="panel login-box">
    <Brand/>
    <h1>{setup?"Set up your team":"Sign in"}</h1>
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!account ? error ? <button className="button secondary" onClick={()=>location.reload()}>Retry</button> : <p>Opening workspace…</p> :
      <form key={String(setup)} onSubmit={async event=>{
        event.preventDefault();
        const values=Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);setError("");
        try {
          await accountRequest({...values,action:setup?"setup":"login"});
          if(setup) setNotice("Accounts created. Sign in with either email.");
          setAccount(await accountRequest());
        } catch(e){setError((e as Error).message);}
        finally{setBusy(false);}
      }}>
        <p>{setup?"Create one Owner and one Staff account. Use different emails and passwords of at least 12 characters. Both share this local CRM.":"Use your Owner or Staff account."}</p>
        <label>{setup?"Owner email":"Email"}<input type="email" required name="email" autoComplete="username"/></label>
        <label>{setup?"Owner password":"Password"}<input type="password" name="password" autoComplete={setup?"new-password":"current-password"} minLength={setup?12:1} maxLength={128} required/></label>
        {setup && <>
          <label>Staff email<input type="email" name="staffEmail" required autoComplete="off"/></label>
          <label>Staff password<input type="password" minLength={12} maxLength={128} required autoComplete="new-password" name="staffPassword"/></label>
        </>}
        <button className="button primary" disabled={busy}>{busy?"Please wait…":setup?"Create accounts":"Sign in"}</button>
      </form>}
  </section></main>;
}
