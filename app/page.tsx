"use client";
import {useEffect,useState} from "react";
import {Crm} from "./workspace";
import {accountRequest,type Account} from "./team";

import {ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Sprout} from "lucide-react";
import "./signin.css";

function Credential({label,name,setup=false}:{label:string;name:string;setup?:boolean}) {
  const [visible,setVisible]=useState(false);
  const password=name.toLowerCase().includes("password");
  const Icon=password?LockKeyhole:Mail;
  const Toggle=visible?EyeOff:Eye;
  return <div className="credential">
    <label htmlFor={name}>{label}</label>
    <div>
      <Icon size={18} aria-hidden/>
      <input id={name} name={name} required
        type={password?(visible?"text":"password"):"email"}
        placeholder={password?(setup?"At least 12 characters":"Enter your password"):"name@company.com"}
        autoComplete={password?(setup?"new-password":"current-password"):(setup?"off":"username")}
        minLength={password&&setup?12:1} maxLength={password?128:200}/>
      {password && <button type="button" aria-controls={name}
        aria-label={(visible?"Hide ":"Show ")+label.toLowerCase()}
        title={visible?"Hide password":"Show password"}
        onClick={()=>setVisible(value=>!value)}><Toggle size={20} aria-hidden/></button>}
    </div>
  </div>;
}

function Farm(){
  return <svg className="farm" viewBox="0 0 440 300" aria-hidden="true">
    <circle cx="307" cy="140" r="66" fill="#ffda88"/>
    <path fill="#88ab70" d="M0 195Q90 120 200 170T440 125V300H0Z"/>
    <path fill="#55895c" d="M0 162Q150 156 440 284V300H0Z"/>
    <path fill="#23654e" d="M0 293Q240 168 440 166V300H0Z"/>
    {Array.from({length:10},(_,i)=><path key={i} d={`M${i*61-80} 310 Q${i*32+96} 215 440 166`} stroke="#92be70" strokeWidth="4" fill="none"/>)}
    {[0,1,2].map(i=><g key={i} transform={`translate(${34+i*52} ${[102,46,135][i]}) rotate(${i*12-12})`} fill="#103e34">
      <path d="M-6 250L-3 25H3L7 250Z M0 44Q-53 -22 -98 30Q-52 3 0 54 M0 48Q30 -8 88 24Q49 17 0 61 M0 49Q-2 -11 -43 -34Q-13 3 0 58 M0 43Q8 -18 39 -27Q15 2 0 58 M0 61Q55 20 97 81Q53 42 0 69"/>
      {[85,129,173,217].map(y=><path key={y} d={"M-7 "+y+"h14"} stroke="#46745a" strokeWidth="3"/>)}
    </g>)}
    <path fill="#103e34" d="M0 220Q165 232 310 300H0Z"/>
  </svg>;
}

export default function Home() {
  const [account,setAccount]=useState<Account>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [register,setRegister]=useState(false);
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
  return <main className="sign-in"><div className="auth-shell">
    <aside className="auth-story">
      <div className="auth-brand"><Sprout size={38} aria-hidden/><div>Hari Hara<small>Machinery CRM</small></div></div>
      <div className="auth-copy">From first enquiry<br/>to final sale.</div>
      <Farm/>
    </aside>
    <section className="login-box">
    <div className="auth-kicker">Sales workspace</div>
    <h1>{register?"Activate your business":setup?"Create owner account":"Owner sign-in"}</h1>
    <p>{register?"Enter your invitation and choose a password of at least 12 characters. Your business starts with a private workspace.":setup?"Use your email and a password of at least 12 characters.":"Sign in to manage your leads and follow-ups."}</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!account ? error ? <button className="button secondary" onClick={()=>location.reload()}>Retry</button> : <p>Opening workspace…</p> :
      <form key={register?"register":String(setup)} onSubmit={async event=>{
        event.preventDefault();
        const values=Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);setError("");
        try {
          await accountRequest({...values,action:register?"register":setup?"setup":"login"});
          if(register){setRegister(false);setNotice("Business account created. Sign in with your email and new password.");}
          else if(setup) setNotice("Owner account created. Sign in to continue.");
          setAccount(await accountRequest());
        } catch(e){setError((e as Error).message);}
        finally{setBusy(false);}
      }}>
        {register && <>
          <label>Business name<input name="business" autoComplete="organization" required maxLength={120}/></label>
          <label>Invitation code<input name="code" autoComplete="off" required maxLength={64} spellCheck={false}/></label>
        </>}
        <Credential name="email" label={register?"Invited email":"Owner email"}/>
        <Credential name="password" label={register?"New password":setup?"Owner password":"Password"} setup={setup || register}/>
        <button className="button primary" disabled={busy}>{busy?"Please wait…":register?"Create business account":setup?"Create owner account":"Sign in"} <ArrowRight size={19} aria-hidden/></button>
      </form>}
      {account && !setup && <button type="button" className="text-button" style={{marginTop:20}} disabled={busy}
        onClick={()=>{setRegister(!register);setNotice("");setError("")}}>
        {register?"Back to sign-in":"Have an invitation? Create business account"}
      </button>}
  </section></div></main>;
}
