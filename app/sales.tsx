"use client";

import {useState} from "react";
import {afterDays, callbackLabel, groupPipeline, lossLabel, showDate, sourcePerformance, stages, winRate,
  type Lead, type SourceTotal, type Workspace} from "./crm-model";
import {monday} from "./market-model";

export function Pipeline({data,open,update}:{data:Workspace;open:(lead:Lead)=>void;update:(lead:Lead)=>void}) {
  const groups = groupPipeline(data.leads);
  return <div className="pipeline">
    {groups.map(({stage,leads})=><section key={stage} className="panel lane">
      <h2><span className={"status status-"+stage}>{stages[stage]}</span>{leads.length}</h2>
      {!leads.length && <p>No leads</p>}
      {leads.map(lead=><article key={lead.id}>
        <button className="text-button" onClick={()=>open(lead)}>{lead.name}</button>
        <small>{lead.source} · {showDate(lead.created)}</small>
        {lead.stage!==stage && <small>{stages[lead.stage]}</small>}
        {lead.due && <small>{callbackLabel(lead)}</small>}
        {stage==="lost" && <small>Reason · {lossLabel(lead,data.activity)}</small>}
        <button className="button secondary small" onClick={()=>update(lead)}>Update outcome</button>
      </article>)}
    </section>)}
  </div>;
}

const percent = new Intl.NumberFormat("en-IN",{style:"percent",maximumFractionDigits:1});
function ResultsTable({title,rows,total}:{title:string;rows:SourceTotal[];total?:SourceTotal}) {
  function cells(item:SourceTotal) {
    return <>
      <th scope="row">{item.url?<a href={item.url} target="_blank" rel="noreferrer">{item.name}</a>:item.name}
        {item.source && <small>{item.source}</small>}</th>
      <td>{item.leads}</td><td>{item.quoted}</td><td>{item.won}</td>
      <td>{percent.format(winRate(item))}</td>
    </>;
  }
  return <div className="table-wrap"><table className="source-table">
    <thead><tr><th>{title}</th><th>Enquiries</th><th>Quoted</th><th>Won</th><th>Win rate</th></tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{cells(row)}</tr>)}</tbody>
    {total && <tfoot><tr>{cells(total)}</tr></tfoot>}
  </table></div>;
}

export function SourceResults({data,week,end,ready}:{data:Workspace;week?:string;end?:string;ready:boolean}) {
  const report = sourcePerformance(data,week,end);
  return <section className="panel source-panel">
    <div className="panel-heading"><div><h2>{week && end ? showDate(week)+" – "+showDate(end) : "All enquiries"}</h2>
      <p>Quoted counts buyers with a saved or manually reported quote once. Win rate is wins divided by enquiries.</p></div></div>
    {ready && (report.total.leads ? <>
      <ResultsTable title="Source" rows={report.sources} total={report.total}/>
      {!!report.campaigns.length && <><h3 className="market-subheading">Posts, videos and campaigns</h3>
        <ResultsTable title="Content" rows={report.campaigns}/></>}
    </> : <p className="loading">No enquiries for this period. Win rate 0%.</p>)}
  </section>;
}

export function Reports({data,today}:{data:Workspace;today:string}) {
  const [week,setWeek] = useState("");
  return <>
    <div className="report-period">
      <button className={"button small "+(!week?"primary":"secondary")} onClick={()=>setWeek("")}>All time</button>
      <button className={"button small "+(week===monday(today)?"primary":"secondary")} onClick={()=>setWeek(monday(today))}>This week</button>
      <label>Week containing<input type="date" max={today} value={week} onChange={e=>{
        if (e.target.validity.valid) setWeek(e.target.value ? monday(e.target.value) : "");
      }}/></label>
    </div>
    <SourceResults data={data} week={week} end={week?afterDays(week,6):undefined} ready/>
  </>;
}
