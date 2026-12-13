import { useState } from "react";
import type { Settings } from "./pricing";
import { languages, sources, type Lead } from "./crm-model";
import { csvLeads, invalidReason, normalizePhone, pastedLeads, type Candidate } from "./capture";

function prepare(row: Candidate, machines:Settings["models"]) {
  const match = (options: readonly string[], value: string) =>
    options.find(v => v.toLowerCase() === value.toLowerCase()) ?? value;
  const product = machines.find(m => [m.name,m.id].some(v => v.toLowerCase() === row.interest.toLowerCase()));
  return {...row, source:match(sources,row.source), language:match(languages,row.language),
    interest:product?.id ?? "", notes:!product && row.interest ? [row.notes,"Product: "+row.interest].filter(Boolean).join("\n") : row.notes};
}

export function LeadImport({leads,open,create,refresh,busy,setBusy,close,models:machines}: {
  models:Settings["models"];
  leads: Lead[]; open: (lead:Lead)=>void; create:(row:Candidate)=>Promise<unknown>;
  refresh:()=>Promise<unknown>; busy:boolean; setBusy:(value:boolean)=>void; close:()=>void;
}) {
  const [text,setText] = useState("");
  const [rows,setRows] = useState<Candidate[]>([]);
  const [skip,setSkip] = useState<number[]>([]);
  const [error,setError] = useState("");
  const [report,setReport] = useState("");
  const [progress,setProgress] = useState("");
  const [failed,setFailed] = useState<Record<number,string>>({});
  const existing = new Map(leads.map(lead=>[normalizePhone(lead.phone),lead]));
  const seen = new Map<string,number>();
  const preview = rows.map((row,i)=>{
    const phone = normalizePhone(row.phone);
    const duplicate = existing.get(phone);
    const previous = seen.get(phone);
    const reason = invalidReason(row,sources,languages);
    const skipped = skip.includes(i) || Boolean(duplicate) || previous !== undefined;
    if (!reason && !skipped) seen.set(phone,i);
    return {row,duplicate,reason,skipped,previous};
  });
  const ready = preview.filter(item=>!item.skipped && !item.reason).length;

  function parse(input:string,csv:boolean) {
    setError("");
    try {
      if (input.length > 500000) throw Error("Limit each file to 500 KB.");
      const values = csv ? csvLeads(input) : pastedLeads(input);
      if (!values.length) throw Error("Paste a lead or choose a CSV file.");
      if (values.length>200) throw Error("Split the import into batches of up to 200 leads.");
      setRows(values.map(row=>prepare(row,machines)));
      setSkip([]);
    } catch (e) {setError((e as Error).message);}
  }

  async function save() {
    setBusy(true);
    setError("");
    let created=0, skipped=0, invalid=0;
    const failures: Record<number,string> = {};
    for (const [i,item] of preview.entries()) {
      if (item.skipped) {skipped++; continue;}
      if (item.reason) {invalid++; continue;}
      setProgress("Saving "+(i+1)+" of "+rows.length);
      try {await create(item.row); created++;}
      catch(e) {
        const failure = e as Error & {existingId?:string};
        if (failure.existingId) skipped++;
        else failures[i] = failure.message;
      }
    }
    setFailed(failures);
    setProgress("");
    setReport(created+" created · "+skipped+" skipped · "+invalid+" invalid · "+Object.keys(failures).length+" failed");
    try {await refresh();}
    catch {setError("Could not refresh the inbox. Reload before retrying.");}
    finally {setBusy(false); setProgress("");}
  }

  return <>
    <div className="dialog-body capture">
      {report && <strong role="status">{report}</strong>}
      {error && <div role="alert" className="notice error">{error}</div>}
      {!rows.length ? <>
        <label>Paste JustDial enquiries<textarea rows={6} value={text} onChange={e=>setText(e.target.value)}
          placeholder={"Name: Demo Asha\nMobile: +91 90000 00001\nCity: Hyderabad\nRequirement: Machine demo"}/></label>
        <button className="button primary" disabled={!text.trim() || busy} onClick={()=>parse(text,false)}>Review pasted leads</button>
        <label>Or upload a UTF-8 CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={async e=>{
          const file=e.target.files?.[0]; e.target.value="";
          if (!file) return;
          if (file.size>500000) {setError("Limit each file to 500 KB.");return;}
          setBusy(true);
          try {parse(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()),true);}
          catch {setError("Unable to read this file. Save it as UTF-8 CSV.");}
          finally {setBusy(false);}
        }}/></label>
        <small>Use name, phone and source. Optional columns include city, language, product and notes. Other columns are ignored. Up to 200 leads.</small>
        <a className="text-button" href="/sample-leads.csv" download>Download fictional sample CSV</a>
      </> : !report ? <>
        <p>{ready} of {rows.length} ready. Duplicates and invalid rows will be skipped. Opening a saved lead leaves this preview.</p>
        {preview.map(({row,reason,duplicate,previous},i)=>{
          const edit = (key:keyof Candidate,value:string)=>setRows(rows.map((r,j)=>i===j?{...r,[key]:value}:r));
          const select = (key:"language"|"source",options:readonly string[]) =>
            <select value={row[key]} onChange={e=>edit(key,e.target.value)}>
              {!options.includes(row[key]) && <option value={row[key]}>{row[key] || "Select…"}</option>}
              {options.map(v=><option key={v}>{v}</option>)}
            </select>;
          return <fieldset key={i} disabled={busy}>
            <legend>Lead {i+1}</legend>
            <div className="form-grid">
              <label>Name<input value={row.name} onChange={e=>edit("name",e.target.value)}/></label>
              <label>Phone<input type="tel" value={row.phone} onChange={e=>edit("phone",e.target.value)}/></label>
              <label>Source{select("source",sources)}</label>
              <label>City<input value={row.location} onChange={e=>edit("location",e.target.value)}/></label>
              <details className="span-full" open={Boolean(row.notes || row.interest || reason.includes("language"))}>
                <summary>{row.language} · Machine & notes</summary>
                <label>Language{select("language",languages)}</label>
                <label>Machine<select value={row.interest} onChange={e=>edit("interest",e.target.value)}>
                  <option value="">Undecided</option>{machines.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
                </select></label>
                <label>Notes<textarea value={row.notes} onChange={e=>edit("notes",e.target.value)}/></label>
              </details>
            </div>
            {reason && <p className="capture-warning">{reason}</p>}
            {duplicate ? <p>Duplicate · <button className="text-button" onClick={()=>open(duplicate)}>Open existing lead · {duplicate.name}</button></p>
              : previous!==undefined ? <p className="capture-warning">Duplicate of lead {previous+1}</p>
              : <button className="text-button" onClick={()=>setSkip(skip.includes(i)?skip.filter(n=>n!==i):[...skip,i])}>{skip.includes(i)?"Skipped · Undo":"Skip this lead"}</button>}
          </fieldset>;
        })}
      </> : <>
        {Object.entries(failed).map(([i,message])=><p key={i}>Lead {Number(i)+1}: {message}</p>)}
        <p>Review skipped or incomplete rows before retrying. Saved numbers will be identified as duplicates.</p>
      </>}
    </div>
    {rows.length>0 && <div className="form-actions capture-actions"><div>
      <button className="button secondary" disabled={busy} onClick={()=>{if(report) setReport(""); else {setRows([]);setError("");}}}>{report?"Review rows":"Back"}</button>
      {report?<button className="button primary" onClick={close} disabled={busy}>Done</button>:
        <button className="button primary" disabled={busy} onClick={save}>{progress || (ready?"Import "+ready+(ready===1?" lead":" leads"):"Show summary")}</button>}
    </div></div>}
  </>;
}
