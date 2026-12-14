"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ChartNoAxesCombined, Columns3, CalendarClock, Check, ChevronRight, ClipboardList, Clock3,
  FileText, LockKeyhole, MessageSquareText, Pencil, Plus, Search, Sprout, Phone, UsersRound, X,
} from "lucide-react";
import type {CallDraft} from "./call-notes";
import { normalizePhone } from "./capture";
import {Payback} from "./payback-panel";
import { LeadImport } from "./lead-import";
import {QuoteForm,QuoteSettings,QuoteDocument,QuoteTools} from "./quotation";
import {defaults} from "./quote-defaults";
import {currency,pending,type Settings} from "./pricing";
import {quoteTotal as quotationAmount} from "./quote-document";
import {Subscriptions} from "./subscriptions";
import {Team,accountRequest,type Account} from "./team";
import { machines } from "./catalog";
import { Pipeline, Reports } from "./sales";
import {
  lossLabel, buckets, dailyQueue, callbackAt, callbackLabel, timing, afterDays, closed, indiaDay, languages, outcomes, quoteNumber,
  reasons, scheduleParts, showDate, showSchedule, sources, stages,
  type Lead, type Quote, type ScheduledFollowup, type Stage, type Workspace,
} from "./crm-model";

type View = "Today" | "Leads" | "Follow-ups" | "Quotations" | "Pipeline" | "Reports" | "Subscriptions";
type Modal =
  | { type: "team" | "settings" | "import" | "lead" | "details" | "followup" | "draft" | "quote"; lead?: Lead }
  | { type: "schedule"; lead: Lead; quoteId?: string; scheduled?: ScheduledFollowup }
  | { type: "scheduled"; lead: Lead; scheduled: ScheduledFollowup }
  | { type: "preview"; quote: Quote; scheduled?: ScheduledFollowup };

const navigation = [
  {name:"Today", icon:Clock3}, {name: "Leads", icon: UsersRound}, {name: "Follow-ups", icon: CalendarClock},
  {name:"Pipeline",icon:Columns3}, {name: "Quotations", icon: FileText}, {name: "Reports", icon: ChartNoAxesCombined}, {name:"Subscriptions",icon:CalendarClock},
] as const;
const emptyWorkspace: Workspace = {leads: [], quotes: [], activity: [], scheduled: []};
const findMachine = (id?: string) => machines.find(machine => machine.id === id);
const quotationTitle = (quote: Quote) => quote.catalogPrices ? "All machines" : quote.snapshot?.lines[0].name ?? findMachine(quote.machine)?.name ?? "Machine quotation";

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toUpperCase();
function ContactActions({lead, navigate, scheduled}: {lead:Lead; navigate:(modal:Modal)=>void; scheduled?:ScheduledFollowup}) {
  const phone = normalizePhone(lead.phone || "");
  if (closed(lead.stage)) return null;
  return <div className="contact-actions">
    {/^[6-9]\d{9}$/.test(phone) ? <>
      <a href={"tel:+91"+phone}><Phone size={14}/>Call</a>
      <button onClick={()=>navigate(scheduled ? {type:"scheduled",lead,scheduled} : {type:"draft",lead})}><WhatsAppIcon/>WhatsApp</button>
    </> : <button onClick={()=>navigate({type:"lead",lead})}>{phone?"Fix invalid number":"Add phone"}</button>}
    <button onClick={()=>navigate({type:"followup",lead})}>Log outcome</button>
  </div>;
}

function WhatsAppIcon({size = 16}: {size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M12 2a9.9 9.9 0 0 0-8.6 14.8L2 22l5.4-1.4A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.2-1.2l-.4-.2-2.6.7.7-2.6-.2-.4A8 8 0 1 1 12 20Z" />
    <path d="M9 7.4c-.3-.5-.5-.5-.7-.5h-.5c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.1 0 1.3.9 2.5 1 2.7.2.2 1.9 3 4.6 4 .6.3 1.1.4 1.5.5.6.2 1.2.2 1.6.1.6-.1 1.8-.7 2-1.4.3-.6.3-1.2.2-1.3-.1-.2-.3-.2-.6-.4l-1.8-.9c-.3-.1-.5-.2-.7.1l-.9 1c-.2.2-.4.3-.7.1-.3-.1-1.2-.4-2.2-1.3-.8-.7-1.3-1.5-1.4-1.8-.2-.3 0-.4.1-.6l.4-.5c.2-.1.2-.3.3-.5.1-.2 0-.4 0-.5L9 7.4Z" />
  </svg>;
}

const approved = (entry: ScheduledFollowup, lead: Lead) => Boolean(entry.approvedAt && entry.approvedPhone === lead.phone);
function followupStatus(entry: ScheduledFollowup, lead: Lead, now: string) {
  if (entry.scheduledAt < now) return approved(entry, lead) ? "Overdue · approved" : "Overdue · review needed";
  return approved(entry, lead) ? "Approved" : "Needs approval";
}

export function Brand({settings}:{settings?:Settings}) {
  return <div className="brand">
    {settings?.logo ? <img alt="" width={42} height={42} src={settings.logo}/> : <span className="brand-mark"><Sprout size={23} strokeWidth={2.15} aria-hidden /></span>}
    <span><strong>{settings?.seller || "Sales CRM"}</strong><small>SALES WORKSPACE</small></span>
  </div>;
}

function Status({stage}: {stage: Stage}) {
  return <span className={`status status-${stage}`}><i />{stages[stage]}</span>;
}

function Empty({icon, title, copy, action}: {icon: ReactNode; title: string; copy: string; action?: ReactNode}) {
  return <div className="empty">
    <span className="empty-icon">{icon}</span><strong>{title}</strong><p>{copy}</p>{action}
  </div>;
}

async function request<T>(method = "GET", body?: object): Promise<T> {
  const response = await fetch("/api/crm", {
    method, cache: "no-store", headers: body ? {"Content-Type": "application/json"} : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json() as T & {error?: string; existingId?: string};
  if (!response.ok) throw Object.assign(new Error(result.error || "Please try again."), {existingId: result.existingId});
  return result;
}

type Access={account:Account;updateAccount:(a:Account)=>void};
export function Crm({account,updateAccount}:Access) {
  const owner=account.role==="owner";
  const [data, setData] = useState(emptyWorkspace);
  const [view, setView] = useState<View>("Today");
  const [modal, setModal] = useState<Modal | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Stage | "all">("all");
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [clock, setClock] = useState(() => new Date());

  async function refresh() {
    const result = await request<Workspace>();
    setData(result);
    setLoadError("");
    return result;
  }

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    request<Workspace>().then(result => {
      if (active) {setData(result); setLoadError("");}
    }).catch((error: Error) => {
      if (active) setLoadError(error.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {active = false;};
  }, [attempt]);

  function load() {
    setLoading(true);
    setAttempt(previous => previous + 1);
  }

  useEffect(() => {
    const tick = () => setClock(new Date());
    const timer = window.setInterval(tick, 15_000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);

  const settings=data.settings??defaults;
  const today = indiaDay(clock);
  const now = clock.toISOString();
  const worklist = data.leads.filter(lead => lead.due && !closed(lead.stage))
    .sort((a, b) => callbackAt(a).localeCompare(callbackAt(b)) || a.name.localeCompare(b.name));
  const queue = view === "Today" ? dailyQueue(data,clock) : [];
  const scheduled = data.scheduled.flatMap(entry => {
    const lead = data.leads.find(item => item.id === entry.leadId);
    const quote = data.quotes.find(item => item.id === entry.quoteId);
    return lead && !closed(lead.stage) && quote && entry.status === "scheduled" ? [{entry, lead, quote}] : [];
  });
  const visibleLeads = data.leads.filter(lead => {
    const query = search.trim().toLocaleLowerCase();
    const numbers = query.replace(/[\s()+-]/g, "");
    const matches = [lead.name, lead.location, lead.source, lead.campaign, settings.models.find(m=>m.id===lead.interest)?.name].some(field => field?.toLocaleLowerCase().includes(query))
      || (!!numbers && /^[0-9]+$/.test(numbers) && (`91${lead.phone}`).includes(numbers));
    return matches && (filter === "all" || filter === lead.stage);
  });

  function changeView(next: View) {
    setView(next);
    setNotice("");
  }

  const openLead = (lead: Lead) => setModal({type: "details", lead});
  const addLead = () => setModal({type: "lead"});
  const pageCopy = {
    Today: {title:"Today", subtitle:"Start with overdue work. Each buyer appears once, with their earliest task first."},
    Leads: {title: "Lead inbox", subtitle: "Manage enquiries from first contact to sale."},
    "Follow-ups": {title: "Follow-up worklist", subtitle: "See which quotes are due to send and track upcoming calls."},
    Quotations: {title: "Quotations", subtitle: "Review full-catalog and individual machine quotations."},
    Pipeline: {title:"Sales pipeline", subtitle:"Open a buyer or record an outcome. Awaiting callback and Call later appear under Contacted."},
    Subscriptions: {title:"Subscriptions",subtitle:"Track payments and upcoming renewals in India time."},
    Reports: {title:"Lead Source Performance", subtitle:"Compare current outcomes by the date each enquiry arrived, in India time."},
  }[view];

  return <>
    <div className="shell">
      <aside className="sidebar">
        <Brand settings={settings} />
        <nav aria-label="CRM navigation">
          {navigation.filter(item=>item.name!=="Subscriptions" || account.canInvite).map(({name, icon: Icon}) => <button key={name} type="button" onClick={() => changeView(name)}
            aria-current={view === name ? "page" : undefined} className={view === name ? "nav-active" : ""}>
            <Icon size={18} aria-hidden />{name}{view === name && <ChevronRight className="nav-chevron" size={16} aria-hidden />}
          </button>)}
        </nav>
        <div className="sidebar-footer"><LockKeyhole size={16} aria-hidden /><span>Private workspace</span></div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="session-tools">
            {owner?<button className="text-button" onClick={()=>setModal({type:"team"})}>Owner tools</button>:<strong>Staff</strong>}
            <button className="text-button" onClick={async()=>{
              try {await accountRequest({action:"logout"});updateAccount({});location.replace("/");}
              catch {setLoadError("Sign out failed. Check your connection and try again.");}
            }}>Sign out</button>
          </div>
          <span className="header-date"><Clock3 size={15} aria-hidden /> {showDate(today)} <span>IST</span></span>
        </header>
        <main className="main-content">
          <div className="title-row">
            <div><h1>{pageCopy.title}</h1><p>{pageCopy.subtitle}</p></div>
            {view==="Subscriptions"?<button className="button secondary" onClick={()=>setModal({type:"team"})}>Owner tools</button>:<div className="capture-tools">
              <button className="button primary" onClick={addLead}><Plus size={18} aria-hidden /> Quick Add</button>
              <button className="button secondary" onClick={()=>setModal({type:"import"})}>Import leads</button>
            </div>}
          </div>
          {view==="Subscriptions" && account.canInvite && <Subscriptions today={today}/>}
          {notice && <p className="notice success" role="status"><Check size={17} aria-hidden />{notice}<button className="icon-button" aria-label="Dismiss status" onClick={() => setNotice("")}><X size={16} /></button></p>}
          {loadError && <p className="notice error" role="alert">{loadError}<button className="button secondary small" onClick={load}>Retry</button></p>}

          {(view === "Pipeline" || view === "Reports") && (loading ? <p className="loading">Loading sales data…</p> :
            !loadError && (view==="Pipeline" ? <Pipeline data={data} open={openLead} update={lead=>setModal({type:"followup",lead})}/> :
              <Reports data={data} today={today}/>))}

          {view === "Today" && (loading ? <p className="loading">Loading today’s work…</p> : !loadError &&
            <div className="daily">
              {buckets.map(group=>{
                const items = queue.filter(row=>row.group===group);
                return <section key={group} className="panel day-section">
                  <h2><span className={group==="Overdue"?"due-label overdue":"due-label"}>{group}</span> {items.length}</h2>
                  {!items.length && <p className="day-empty">{group==="Overdue"?"Nothing overdue.":group==="Due Today"?"No more tasks due today.":"No buyers waiting for first contact."}</p>}
                  {items.map(({lead,age,tasks,untouched})=><article key={lead.id}>
                    <div>
                      <button className="text-button" onClick={()=>openLead(lead)}>{lead.name}</button>
                      <small>{lead.source} · {age} · {stages[lead.stage]}</small>
                      {untouched && <p>No contact attempt recorded</p>}
                      {tasks.map(task=>task.scheduled ?
                        <button className="text-button task-link" key={task.scheduled.id} onClick={()=>setModal({type:"scheduled",lead,scheduled:task.scheduled!})}>Review {task.label}</button>
                        : <p key="callback">{task.label}</p>)}
                    </div>
                    <ContactActions lead={lead} navigate={setModal} scheduled={tasks[0]?.scheduled}/>
                  </article>)}
                </section>;
              })}
            </div>)}

          {view === "Leads" && <div className="lead-grid">
            <section className="panel inbox">
              <div className="panel-heading"><div><h2>Customer leads</h2><p>Open a lead to view details, create a quote or log an outcome.</p></div></div>
              <div className="filters">
                <label className="search"><Search size={17} aria-hidden /><input aria-label="Search leads" placeholder="Search name, phone or location" value={search} onChange={event => setSearch(event.target.value)} /></label>
                <select aria-label="Filter leads by status" value={filter} onChange={event => setFilter(event.target.value as Stage | "all")}>
                  <option value="all">All statuses</option>
                  {Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </div>
              {loading ? <p className="loading" role="status">Loading customer leads…</p> : !loadError && (
                <div className="table-wrap">
                  <table><thead><tr><th>Customer</th><th>Source</th><th>Status</th><th>Next action</th><th><span className="sr-only">Details</span></th></tr></thead>
                    <tbody>{visibleLeads.map(lead => <tr key={lead.id}>
                      <td><button type="button" className="customer-link" onClick={() => openLead(lead)}><span className="avatar">{initials(lead.name)}</span><span><strong>{lead.name}</strong><small>{lead.phone ? "+91 "+lead.phone : "Missing number"}</small></span></button><ContactActions lead={lead} navigate={setModal}/></td>
                      <td>{lead.source}</td><td><Status stage={lead.stage} /></td>
                      <td>{lead.due ? callbackLabel(lead) : "—"}</td>
                      <td><button className="icon-button" aria-label={`Open details for ${lead.name}`} onClick={() => openLead(lead)}><ChevronRight size={18} /></button></td>
                    </tr>)}</tbody>
                  </table>
                  {!visibleLeads.length && (data.leads.length ?
                    <Empty icon={<Search size={23} />} title="No matching leads" copy="Try another search or clear your filters."
                      action={<button className="button secondary small" onClick={() => {setSearch(""); setFilter("all");}}>Clear filters</button>} /> :
                    <Empty icon={<UsersRound size={24} />} title="No leads yet" copy="Use Quick Add or import enquiries to start your customer list." />)}
                </div>
              )}
            </section>
            <div className="right-rail">
              <section className="panel follow-card">
                <div className="panel-heading"><div><h2>Next follow-ups</h2><p>Quotation messages and callbacks</p></div><span className="metric-icon amber"><CalendarClock size={18} /></span></div>
                {!!scheduled.length && <ul className="mini-list">{scheduled.slice(0, 3).map(({entry, lead}) => <li key={entry.id}>
                  <button onClick={() => setModal({type: "scheduled", lead, scheduled: entry})}><span><strong>{lead.name}</strong><small>{showSchedule(entry.scheduledAt)}</small></span><span className={`due-label ${entry.scheduledAt < now ? "overdue" : ""}`}>{followupStatus(entry, lead, now)}</span></button>
                </li>)}</ul>}
                {worklist.length ? <ul className="mini-list">{worklist.slice(0, Math.max(0, 3 - scheduled.length)).map(lead => <li key={lead.id}>
                  <button onClick={() => setModal({type: "followup", lead})}><span><strong>{lead.name}</strong><small>{callbackLabel(lead)}</small></span><span className={`due-label ${callbackAt(lead) < now ? "overdue" : ""}`}>{timing(callbackAt(lead),clock)}</span></button>
                </li>)}</ul> : !scheduled.length && <p className="rail-message">{loading ? "Loading follow-ups…" : "No follow-ups scheduled."}</p>}
                <button className="text-button rail-link" onClick={() => changeView("Follow-ups")}>View follow-up worklist <ChevronRight size={16} /></button>
              </section>
              <section className="panel catalog-card">
                <div className="panel-heading"><div><h2>Machine catalog</h2><p>Models available for quotations</p></div><span className="metric-icon green"><ClipboardList size={18} /></span></div>
                <ul className="catalog-list">{settings.models.map(machine => <li key={machine.id}>
                  <img alt="" src="/machine.svg" width={35} height={35} /><span>{machine.name}</span><strong>{currency(Math.round(machine.price*100))}</strong>
                </li>)}</ul>
              </section>
            </div>
          </div>}

          {view === "Follow-ups" && <div className="followup-panels"><section className="panel">
            <div className="panel-heading"><div><h2>Quotation follow-ups</h2><p>Review and approve each follow-up before opening WhatsApp.</p></div></div>
            {loading ? <p className="loading">Loading quotation follow-ups…</p> : !loadError && (scheduled.length ?
              <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Quotation</th><th>Scheduled time</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead>
                <tbody>{scheduled.map(({entry, lead, quote}) => <tr key={entry.id}>
                  <td><button className="customer-link" onClick={() => openLead(lead)}><strong>{lead.name}</strong></button><ContactActions lead={lead} navigate={setModal} scheduled={entry}/></td>
                  <td>{quotationTitle(quote)}</td><td>{showSchedule(entry.scheduledAt)}</td>
                  <td><span className={`due-label ${entry.scheduledAt < now ? "overdue" : ""}`}>{followupStatus(entry, lead, now)}</span></td>
                  <td><button className="button secondary small" onClick={() => setModal({type: "scheduled", lead, scheduled: entry})}><WhatsAppIcon /> Review follow-up</button></td>
                </tr>)}</tbody></table></div> : <Empty icon={<MessageSquareText size={24} />} title="No quotation follow-ups" copy="Save a quotation and select Schedule follow-up." />)}
          </section><section className="panel">
            <div className="panel-heading"><div><h2>Scheduled callbacks</h2><p>Earliest next action first, in India time.</p></div></div>
            {loading ? <p className="loading">Loading callbacks…</p> : !loadError && (worklist.length ?
              <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Next action</th><th>Timing</th><th>Outcome</th></tr></thead>
                <tbody>{worklist.map(lead => <tr key={lead.id}>
                  <td><button className="customer-link" onClick={() => openLead(lead)}><span><strong>{lead.name}</strong><small>{lead.phone ? "+91 "+lead.phone : "Missing number"}</small></span></button><ContactActions lead={lead} navigate={setModal}/></td>
                  <td>{callbackLabel(lead)}</td><td><span className={`due-label ${callbackAt(lead) < now ? "overdue" : ""}`}>{timing(callbackAt(lead),clock)}</span></td>
                  <td><Status stage={lead.stage} /></td>
                </tr>)}</tbody></table></div> : <Empty icon={<CalendarClock size={24} />} title="No callbacks scheduled" copy="Open a lead to record a first reply or choose a next action date." />)}
          </section></div>}

          {view === "Quotations" && <section className="panel">
            <div className="panel-heading"><div><h2>Saved quotations</h2><p>Select a quotation to preview, download or print.</p></div>
              {owner && <button className="button secondary small" disabled={loading || !!loadError} onClick={()=>setModal({type:"settings"})}>Quote settings</button>}</div>
            {loading ? <p className="loading">Loading quotations…</p> : !loadError && (data.quotes.length ?
              <div className="table-wrap"><table><thead><tr><th>Quotation</th><th>Customer</th><th>Model selection</th><th>Pricing</th><th>Date</th><th><span className="sr-only">Action</span></th></tr></thead>
                <tbody>{data.quotes.map(quote => <tr key={quote.id}>
                  <td><button className="text-button" onClick={() => setModal({type: "preview", quote})}>{quoteNumber(quote.id)}</button></td>
                  <td>{quote.customer}</td><td>{quotationTitle(quote)}</td><td>{quotationAmount(quote)}</td>
                  <td>{showDate(quote.created)}</td><td><button className="button secondary small" onClick={() => setModal({type: "preview", quote})}>View quote</button></td>
                </tr>)}</tbody></table></div> : <Empty icon={<FileText size={24} />} title="No quotations yet" copy="Open a customer lead and select New quotation." />)}
          </section>}
        </main>
      </div>
    </div>

    {modal && <CrmDialog key={modal.type + (modal.type === "preview" ? modal.quote.id : modal.lead?.id ?? "")}
      account={account} updateAccount={updateAccount} modal={modal} data={data} refresh={refresh} close={() => setModal(null)} navigate={setModal}
      saved={async (message, result, action) => {
        let latest: Workspace;
        try {
          latest = await refresh();
        } catch (error) {
          setModal(null);
          setNotice(message);
          setLoadError((error as Error).message);
          return;
        }
        setNotice(message);
        if (action === "quote" || action === "catalogQuote") {
          const quote = latest.quotes.find(item => item.id === result.id);
          setModal(quote ? {type: "preview", quote} : null);
        } else {
          const lead = latest.leads.find(item => item.id === result.id);
          const followup = latest.scheduled.find(item => item.id === result.scheduleId);
          setModal(lead && followup ? {type: "scheduled", lead, scheduled: followup} : lead ? {type: "details", lead} : null);
        }
      }} />}
    {modal?.type === "preview" && <div className="printed-quote"><QuoteDocument quote={modal.quote} /></div>}
  </>;
}

type DialogProps = Access & {
  modal: Modal; data: Workspace; refresh: () => Promise<Workspace>; close: () => void; navigate: (modal: Modal) => void;
  saved: (message: string, result: {id: string; scheduleId?: string}, action: string) => Promise<void>;
};

function CrmDialog({account,updateAccount,modal, data, refresh, close, navigate, saved}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastQuoteRequest = useRef<{ values: string; id: string }>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState<Lead>();
  const lead = "lead" in modal ? modal.lead : undefined;
  const leadQuotes = data.quotes.filter(quote => quote.leadId === lead?.id);
  const leadScheduled = data.scheduled.filter(entry => entry.leadId === lead?.id && entry.status === "scheduled");
  const quoteLead = modal.type === "preview" ? data.leads.find(item => item.id === modal.quote.leadId) : undefined;
  const title = {
    team:"Owner tools", settings:"Business & quote settings", import: "Import leads", lead: lead ? "Edit customer details" : "Quick Add",
    details: "Customer details", followup: "Log outcome", draft: "Customer reply draft",
    quote: "New quotation", preview: "Quotation preview", schedule: "Schedule follow-up", scheduled: "Scheduled quotation follow-up",
  }[modal.type];

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(action: string, values: object, message: string) {
    setBusy(true);
    setError("");
    setDuplicate(undefined);
    try {
      const creatingQuote = action === "quote" || action === "catalogQuote";
      if (creatingQuote) {
        const serialized = JSON.stringify(values);
        if (lastQuoteRequest.current?.values !== serialized) {
          lastQuoteRequest.current = { values: serialized, id: crypto.randomUUID() };
        }
      }
      const result = await request<{id: string; scheduleId?: string}>("POST", {action, id: lead?.id, revision: lead?.revision,
        operationId: creatingQuote ? lastQuoteRequest.current?.id : undefined, ...values});
      await saved(message, result, action);
    } catch (failure) {
      const result = failure as Error & { existingId?: string };
      setError(result.message);
      if (result.existingId) {
        const latest = await refresh().catch(()=>data);
        setDuplicate(latest.leads.find(item => item.id === result.existingId));
      }
    } finally {
      setBusy(false);
    }
  }

  const feedback = (error || duplicate) && <div className="notice error dialog-notice" role="alert">
    {error}{duplicate && <button className="text-button" type="button" onClick={() => navigate({type: "details", lead: duplicate})}>Open existing lead</button>}
  </div>;
  const actions = (label: string) => <div className="form-actions">{feedback}
    <div><button className="button secondary" type="button" onClick={close} disabled={busy}>Cancel</button>
      <button className="button primary" type="submit" disabled={busy}>{busy ? "Saving…" : label}</button></div>
  </div>;
  const settings=data.settings??defaults;
  const machineOptions = settings.models.map(machine => <option key={machine.id} value={machine.id}>{machine.name}</option>);

  return <dialog ref={dialog} className={`dialog ${modal.type === "preview" ? "wide-dialog" : ""}`} aria-labelledby="dialog-title"
    onCancel={event => {event.preventDefault(); if (!busy) close();}} onClick={event => {
      if (event.target !== event.currentTarget || busy) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    }}>
    <div className="dialog-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={close}><X size={21} /></button></div>
    {modal.type === "import" && <LeadImport models={settings.models} leads={data.leads} open={item=>navigate({type:"details",lead:item})}
      create={row=>request("POST",{action:"lead",...row})} refresh={refresh} busy={busy} setBusy={setBusy} close={close}/>}
    {modal.type === "lead" && <form onSubmit={event => {
      event.preventDefault();
      submit("lead", Object.fromEntries(new FormData(event.currentTarget)), lead ? "Customer details updated." : "Lead saved.");
    }}>
      <div className="dialog-body form-grid">
        <label>Customer name<input name="name" autoComplete="off" required maxLength={100} defaultValue={lead?.name} placeholder="Name in Telugu or English" autoFocus /></label>
        <label>Mobile number<input name="phone" type="tel" required maxLength={32} defaultValue={lead?.phone} placeholder="10-digit Indian mobile" /></label>
        <label>Lead source<select name="source" defaultValue={lead?.source ?? "Justdial"}>{sources.map(value => <option key={value}>{value}</option>)}</select></label>
        <details className="span-full capture-more" open={Boolean(lead)}>
          <summary>More details · City, language, machine & notes</summary>
          <div className="form-grid">
        <label>Location<input name="location" maxLength={160} defaultValue={lead?.location} placeholder="Village, city or district" /></label>
        <label>Preferred language<select name="language" defaultValue={lead?.language ?? "English"}>{languages.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Machine interest<select name="interest" defaultValue={lead?.interest ?? ""}><option value="">Undecided</option>{machineOptions}</select></label>
        <label>Post, video or campaign<input name="campaign" maxLength={120} defaultValue={lead?.campaign ?? ""} placeholder="Optional, e.g. 1 HP Telugu demo" /></label>
        <label>Source link<input name="contentUrl" type="url" maxLength={500} defaultValue={lead?.contentUrl ?? ""} placeholder="Optional HTTPS link" /></label>
        <label className="span-full">Customer notes<textarea name="notes" rows={3} maxLength={1500} defaultValue={lead?.notes} placeholder="Requirements, buyer type, budget or conversation notes" /></label>
          </div>
        </details>
      </div>
      {actions(lead ? "Save changes" : "Save lead")}
    </form>}

    {modal.type === "details" && lead && <div className="dialog-body">
      <div className="profile"><span className="avatar">{initials(lead.name)}</span><div><h3>{lead.name}</h3><p>+91 {lead.phone}</p></div><Status stage={lead.stage} /></div>
      <dl className="facts">
        {lead.stage==="lost" && <div><dt>Lost reason</dt><dd>{lossLabel(lead,data.activity)}</dd></div>}
        {lead.quoteSentAt && <div><dt>Quote sent · recorded</dt><dd>{showSchedule(lead.quoteSentAt)}</dd></div>}
        <div><dt>Location</dt><dd>{lead.location || "—"}</dd></div>
        <div><dt>Lead source</dt><dd>{lead.source}</dd></div>
        {(lead.campaign || lead.contentUrl) && <div><dt>Post, video or campaign</dt><dd>
          {lead.contentUrl ? <a href={lead.contentUrl} target="_blank" rel="noreferrer">{lead.campaign || "Open source post"}</a> : lead.campaign}
        </dd></div>}
        <div><dt>Preferred language</dt><dd>{lead.language}</dd></div>
        <div><dt>Machine interest</dt><dd>{settings.models.find(m=>m.id===lead.interest)?.name ?? "Undecided"}</dd></div>
        <div><dt>Next action</dt><dd>{lead.due ? callbackLabel(lead) : "None scheduled"}</dd></div>
        <div><dt>First reply</dt><dd>{lead.firstReply ? showDate(lead.firstReply) : "Not recorded"}</dd></div>
      </dl>
      {lead.notes && <div className="text-panel"><h3>Customer notes</h3><p>{lead.notes}</p></div>}
      <div className="profile-actions">
        <button className="button secondary small" onClick={() => navigate({type: "lead", lead})}><Pencil size={15} /> Edit details</button>
        <ContactActions lead={lead} navigate={navigate}/>
        {closed(lead.stage) && <button className="button secondary small" onClick={()=>navigate({type:"followup",lead})}>Update outcome</button>}
        {!closed(lead.stage) && !!leadQuotes.length && <button className="button secondary small" onClick={() => navigate({type: "schedule", lead})}><WhatsAppIcon /> Schedule WhatsApp follow-up</button>}
        {lead.stage !== "stop" && <button className="button primary small" onClick={() => navigate({type: "quote", lead})}><Plus size={16} /> New quotation</button>}
      </div>
      <div className="detail-history">
        <h3>Saved quotations</h3>
        {leadQuotes.length ? <ul className="history">{leadQuotes.map(quote =>
          <li key={quote.id}><button className="text-button" onClick={() => navigate({type: "preview", quote})}>{quoteNumber(quote.id)}</button> <span>{quotationTitle(quote)} · {quotationAmount(quote)}</span></li>
        )}</ul> : <p>No quotations for this lead yet.</p>}
        {!!leadScheduled.length && <><h3>Scheduled quotation follow-ups</h3><ul className="history">{leadScheduled.map(entry => {
          const quote = leadQuotes.find(item => item.id === entry.quoteId);
          return <li key={entry.id}><button className="text-button" onClick={() => navigate({type: "scheduled", lead, scheduled: entry})}>{showSchedule(entry.scheduledAt)}</button> <span>{quote && quotationTitle(quote)}</span></li>;
        })}</ul></>}
        <Payback key={lead.id}/>
        <h3>Timeline</h3>
        <ul className="history">{[
          {id:lead.id,created:lead.created,title:"Enquiry · "+lead.source,note:""},
          ...leadQuotes.map(q=>({id:q.id,created:q.created,title:"Quotation "+quoteNumber(q.id),note:quotationTitle(q)+" · "+quotationAmount(q)})),
          ...data.activity.filter(a=>a.leadId===lead.id).map(a=>({id:a.id,created:a.created,title:a.kind,
            note:[a.note,a.due && "Next action "+showDate(a.due)].filter(Boolean).join(" · ")}))
        ].sort((a,b)=>b.created.localeCompare(a.created)).map(event=>
          <li key={event.id}><strong>{event.title}</strong><small>{showSchedule(event.created)}</small>{event.note && <p style={{whiteSpace:"pre-wrap"}}>{event.note}</p>}</li>
        )}</ul>
      </div>
    </div>}

    {modal.type === "followup" && lead && <FollowupForm settings={settings} lead={lead}
      save={values => submit("followup", values, "Follow-up recorded.")} actions={actions} />}
    {modal.type === "draft" && lead && <DraftForm settings={settings} lead={lead} quotes={leadQuotes}
      record={() => submit("reply", {}, "First reply recorded. The callback is on the worklist.")} busy={busy} feedback={feedback} />}
    {modal.type==="team" && account.role==="owner" && <Team account={account} update={updateAccount} settings={()=>navigate({type:"settings"})}/>}
    {modal.type === "settings" && account.role==="owner" && <QuoteSettings settings={settings} actions={actions}
      save={values=>submit("settings",{settings:values,settingsRevision:data.settingsRevision??""},"Quote settings saved.")}/>}
    {modal.type === "quote" && lead && <QuoteForm owner={account.role==="owner"} lead={lead} settings={settings}
      save={(action, values) => submit(action, {...values,settingsRevision:data.settingsRevision??""}, "Quotation saved.")} actions={actions} />}
    {modal.type === "schedule" && <ScheduleForm lead={modal.lead} quotes={leadQuotes} selected={modal.quoteId} existing={modal.scheduled}
      save={values => submit("schedule", values, modal.scheduled ? "Follow-up rescheduled." : "Follow-up added to the worklist.")} actions={actions} />}
    {modal.type === "scheduled" && <ScheduledDetails owner={account.role==="owner"} lead={modal.lead} entry={modal.scheduled}
      quote={leadQuotes.find(item => item.id === modal.scheduled.quoteId)} busy={busy} feedback={feedback} navigate={navigate}
      approve={() => submit("approveSchedule", {scheduleId: modal.scheduled.id, scheduleRevision: modal.scheduled.revision, phone: modal.lead.phone},
        "Follow-up approved for manual sending.")}
      finish={status => submit("finishSchedule", {scheduleId: modal.scheduled.id, scheduleRevision: modal.scheduled.revision, status},
        status === "sent" ? "Manual send recorded." : "Follow-up cancelled.")} />}
    {modal.type === "preview" && <>
      <div className="dialog-body quote-preview"><QuoteDocument quote={modal.quote} />
        <QuoteTools quote={modal.quote} lead={quoteLead} draft={draftText(modal.quote.customer,quoteLead?.language??"English",modal.quote)}/></div>
      <div className="form-actions"><div>
        {quoteLead && modal.scheduled ? <button className="button secondary" onClick={() => navigate({type: "scheduled", lead: quoteLead, scheduled: modal.scheduled!})}>Back to follow-up</button> :
          <button className="button secondary" onClick={close}>Close preview</button>}
        {quoteLead && !closed(quoteLead.stage) && !modal.scheduled && <button className="button secondary" onClick={() => navigate({type: "schedule", lead: quoteLead, quoteId: modal.quote.id})}><WhatsAppIcon /> Schedule follow-up</button>}
      </div></div>
    </>}
  </dialog>;
}

type FormActions = (label: string) => ReactNode;
type Save = (values: object) => void;

function FollowupForm({settings,lead, save, actions}: {settings:Settings; lead: Lead; save: Save; actions: FormActions}) {
  const [date,setDate] = useState(lead.due && lead.due >= indiaDay() ? lead.due : "");
  const [stage, setStage] = useState<Exclude<Stage, "new">>(lead.stage === "new" ? "contacted" : lead.stage);
  const [notes,setNotes]=useState("");
  const [method,setMethod]=useState<string>(lead.nextAction || "Call");
  const [draft,setDraft]=useState<CallDraft|null>(null);
  const [reviewed,setReviewed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState("");
  const sequence=useRef(0);
  function resetDraft(){
    sequence.current++;
    setBusy(false);
    setDraft(null);
    setProblem("");
    setReviewed(false);
  }
  async function summarize(){
    resetDraft();
    const version=sequence.current;
    setBusy(true);
    try {
      const response=await fetch("/api/call-notes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:lead.id,notes})});
      const result=await response.json() as {draft?:CallDraft;error?:string};
      if(version!==sequence.current) return;
      if(response.ok && result.draft) setDraft(result.draft);
      else setProblem(result.error || "Draft unavailable. You can save your notes manually.");
    } catch {
      if(version===sequence.current) setProblem("Could not connect. Your notes are still here.");
    } finally {
      if(version===sequence.current) setBusy(false);
    }
  }
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if(draft && !reviewed) return;
    save({reviewed:draft ? {summary:draft.summary,suggestion:draft.suggestion,message:draft.message}:undefined,stage, channel:fields.get("channel"),nextAction:fields.get("nextAction") ?? "Call",dueTime:fields.get("dueTime") ?? "", due: fields.get("due") ?? "", reason: fields.get("reason") ?? "", note: fields.get("note")});
  }
  return <form onSubmit={handleSubmit}>
    <div className="dialog-body form-grid">
      <p className="form-context span-full">{lead.name} · +91 {lead.phone}</p>
      <label>Contact method<select name="channel"><option>Call</option><option>WhatsApp</option></select></label>
      <label>Customer outcome<select value={stage} onChange={event => setStage(event.target.value as typeof stage)}>{outcomes.map(value => <option key={value} value={value}>{stages[value]}</option>)}</select></label>
      {!closed(stage) && <label>Next action<select name="nextAction" value={method} onChange={e=>setMethod(e.target.value)}><option>Call</option><option>WhatsApp</option><option>Demo</option><option>Prepare quotation</option></select></label>}
      <label>Next action date<input name="due" type="date" value={date} onChange={event=>setDate(event.target.value)} min="1900-01-01" max="2199-12-31"
        disabled={closed(stage)} required={stage === "revisit" || stage === "demo"} /></label>
      {!closed(stage) && <label>Time (IST, optional)<input type="time" name="dueTime" disabled={!date} defaultValue={lead.due && callbackAt(lead)>new Date().toISOString() ? lead.dueTime ?? "" : ""}/></label>}
      {!closed(stage) && <small className="span-full">Leave the date and time empty to clear the callback. Date-only tasks stay due until midnight IST.</small>}
      {stage==="quoted" && <p className="span-full form-context">Choose Quote Sent only after sharing a quotation with this buyer. This records your confirmation.</p>}
      {stage === "lost" && <label className="span-full">Lost reason<select name="reason" required defaultValue={lead.lostReason || ""}><option value="">Choose a reason</option>{reasons.map(reason => <option key={reason}>{reason}</option>)}</select></label>}
      <label className="span-full">{stage==="lost"?"Loss note (optional)":"Outcome notes"}<textarea name="note" value={notes} onChange={e=>{setNotes(e.target.value);resetDraft()}} rows={3} maxLength={1500} placeholder="What did the customer say?" /></label>
      <section className="span-full call-assist" aria-label="Call notes assistant">
        <small>Summarizing sends filtered notes and the preferred language to OpenAI. Remove private details first. Editing notes clears the AI draft.</small>
        {!draft && <button className="button secondary" type="button" disabled={busy || !notes.trim()} onClick={summarize}>{busy?"Summarizing…":"Summarize call notes"}</button>}
        {problem && <p role="alert">{problem}</p>}
        {draft && <>
          <strong>AI draft · check each detail before saving</strong>
          <label>Summary<textarea required maxLength={450} value={draft.summary} onChange={e=>{setDraft({...draft,summary:e.target.value});setReviewed(false)}}/></label>
          <label>Suggested next action<textarea required maxLength={200} value={draft.suggestion} onChange={e=>{setDraft({...draft,suggestion:e.target.value});setReviewed(false)}}/></label>
          {!closed(stage) && <button className="button secondary" type="button" onClick={()=>{setMethod(draft.method);if(draft.date)setDate(draft.date);setReviewed(false)}}>
            Use {draft.method} {draft.date?"on "+draft.date:"· keep current date"}
          </button>}
          <label>Unsent follow-up · {lead.language}<textarea required rows={4} maxLength={700} value={draft.message} onChange={e=>{setDraft({...draft,message:e.target.value});setReviewed(false)}}/></label>
          <label className="call-review"><input type="checkbox" required checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>I reviewed the draft and schedule. Include these texts when I save the outcome.</label>
          <button type="button" className="button secondary" onClick={resetDraft}>Discard draft</button>
        </>}
        <details><summary>Template draft · {lead.language}</summary>
          <label>Editable message · copy manually, not saved<textarea rows={4} defaultValue={draftText(lead.name,lead.language,undefined,lead.interest,settings)}/></label>
        </details>
      </section>
    </div>
    {actions("Save outcome")}
  </form>;
}

function draftText(name:string,language:string,quote?:Quote,machineId?:string,settings=defaults) {
  const model=settings.models.find(m=>m.id===machineId);
  const item=quote ? quotationTitle(quote) : model?.name;
  const amount=quote ? quotationAmount(quote) : model ? currency(Math.round(model.price*100)) : "";
  const detail=quote?.catalogPrices ? quoteNumber(quote.id) :
    item ? (quote ? quoteNumber(quote.id)+" · " : "")+item+" · "+amount : "";
  const extra=!quote && model ? (settings.inclusive?" (GST included)":" + GST") : "";
  const template=settings.templates?.[language==="Hindi"?"Hindi":language==="Telugu"?"Telugu":"English"];
  if(!quote && template) {
    const text=template.replaceAll("{name}",()=>name).replaceAll("{business}",()=>settings.seller);
    return [settings.demo?"Fictional demo · Not for issue":"",text,detail+extra].filter(Boolean).join("\n");
  }
  const seller=quote?.snapshot?.seller??settings.seller;
  const greeting=language==="Telugu" ? "నమస్తే "+name+" గారు! "+seller+" కి స్వాగతం." :
    language==="Hindi" ? "नमस्ते "+name+" जी! "+seller+" में आपका स्वागत है।" :
    "Hello "+name+", thank you for contacting "+seller+".";
  const body=quote ? language==="Telugu" ? "దయచేసి జత చేసిన కొటేషన్ చూడండి." :
    language==="Hindi" ? "कृपया संलग्न कोटेशन देखें।" : "Please review the attached quotation." :
    language==="Telugu" ? "మీకు ఏ చెరకు జ్యూస్ మెషిన్ గురించి వివరాలు కావాలి?" :
    language==="Hindi" ? "आप किस गन्ने की जूस मशीन की जानकारी चाहते हैं?" :
    "Which sugarcane juice machine would you like to discuss?";
  const flag=quote?.snapshot?.demo || (!quote && model && settings.demo) ? "Fictional demo · Not for issue" :
    quote?.snapshot && pending(quote.snapshot) ? "Draft · Pending owner review" : "";
  return [flag,greeting,body,detail+extra].filter(Boolean).join("\n");
}

function DraftForm({lead, quotes, record, busy, feedback, settings}: {
  settings:Settings;
  lead: Lead; quotes: Quote[]; record: () => void; busy: boolean; feedback: ReactNode;
}) {
  const [language, setLanguage] = useState(["Hindi","Telugu"].includes(lead.language) ? lead.language : "English");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState(() => draftText(lead.name, language, undefined, lead.interest,settings));
  const [copied, setCopied] = useState("");
  const locationLink = settings.address;
  const [location, setLocation] = useState(() => (language === "Telugu" ? "మా ఫ్యాక్టరీ లొకేషన్" : "Our factory location") + "\n" + locationLink);

  function updateDraft(nextLanguage: string, nextReference: string) {
    setLanguage(nextLanguage);
    setReference(nextReference);
    setMessage(draftText(lead.name, nextLanguage, quotes.find(quote => quote.id === nextReference), lead.interest,settings));
    if (nextLanguage !== language) setLocation((nextLanguage === "Telugu" ? "మా ఫ్యాక్టరీ లొకేషన్" : "Our factory location") + "\n" + locationLink);
    setCopied("");
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label + " copied.");
    } catch {
      setCopied("Select the draft text and copy it manually.");
    }
  }

  return <>
    <div className="dialog-body form-grid">
      <p className="form-context span-full">Prepare a message for {lead.name}. Record the first reply after you send it yourself.</p>
      <label>Draft language<select value={language} onChange={event => updateDraft(event.target.value, reference)}><option>Telugu</option><option>Hindi</option><option>English</option></select></label>
      <label>Quotation reference<select value={reference} onChange={event => updateDraft(language, event.target.value)}>
        <option value="">{lead.interest ? "Use machine interest" : "General inquiry"}</option>
        {quotes.map(quote => <option key={quote.id} value={quote.id}>{quoteNumber(quote.id)} · {quotationTitle(quote)}</option>)}
      </select></label>
      <label className="span-full">Template draft · greeting and machine details<textarea lang={language === "Telugu" ? "te" : language === "Hindi" ? "hi" : "en"} rows={4} value={message} onChange={event => setMessage(event.target.value)} /></label>
      <button className="button secondary small field-button span-full" onClick={() => copy(message, "Greeting")}>Copy greeting</button>
      <p className="span-full form-context">Review the message before opening WhatsApp. Opening a draft does not record a send.</p>
      {message.trim() && /^[6-9]\d{9}$/.test(normalizePhone(lead.phone)) &&
        <a className="button whatsapp span-full" href={"https://wa.me/91"+normalizePhone(lead.phone)+"?text="+encodeURIComponent(message.trim())} target="_blank" rel="noreferrer"><WhatsAppIcon/>Open WhatsApp draft</a>}
      {locationLink && !locationLink.startsWith("[") && <>
      <label className="span-full">Factory location<textarea lang={language === "Telugu" ? "te" : language === "Hindi" ? "hi" : "en"} rows={3} value={location} onChange={event => setLocation(event.target.value)} /></label>
      <button className="button secondary small field-button span-full" onClick={() => copy(location, "Factory location")}>Copy location</button></>}
      {copied && <p className="copy-status span-full" role="status">{copied}</p>}
    </div>
    <div className="form-actions">{feedback}<div>
      <span className="form-tip">{lead.firstReply ? `First reply recorded on ${showDate(lead.firstReply)}` : "Keeps the existing callback or schedules one in two days."}</span>
      <button className="button primary" type="button" onClick={record} disabled={busy || !!lead.firstReply}>{busy ? "Recording…" : "I sent the first reply"}</button>
    </div></div>
  </>;
}

function scheduledMessage(lead: Lead, quote: Quote) {
  return draftText(lead.name, lead.language, quote);
}

function ScheduleForm({lead, quotes, selected, existing, save, actions}: {
  lead: Lead; quotes: Quote[]; selected?: string; existing?: ScheduledFollowup; save: Save; actions: FormActions;
}) {
  const initial = quotes.find(quote => quote.id === (existing?.quoteId ?? selected))
    ?? (lead.firstReply ? quotes.find(quote => quote.machine === lead.interest) : quotes.find(quote => quote.catalogPrices))
    ?? quotes[0];
  const [quoteId, setQuoteId] = useState(initial?.id ?? "");
  const [message, setMessage] = useState(() => existing?.message ?? (initial ? scheduledMessage(lead, initial) : ""));
  const opId = useRef<string>(null);
  const local = existing ? scheduleParts(existing.scheduledAt) : {date: afterDays(indiaDay(), 1), time: "11:00"};
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    opId.current ??= crypto.randomUUID();
    save({scheduleId: existing?.id ?? opId.current, scheduleRevision: existing?.revision, quoteId,
      date: fields.get("date"), time: fields.get("time"), message});
  }

  return <form onSubmit={handleSubmit}>
    <div className="dialog-body form-grid">
      <div className="text-panel span-full"><h3>Review required before sending</h3>
        <p>The owner reviews this message and quotation, then sends it manually in WhatsApp.</p></div>
      <p className="form-context span-full">{lead.name} · +91 {lead.phone}</p>
      <label className="span-full">Quotation<select value={quoteId} required onChange={event => {
        const quote = quotes.find(item => item.id === event.target.value);
        if (quote) {setQuoteId(quote.id); setMessage(scheduledMessage(lead, quote));}
      }}>{quotes.map(quote => <option key={quote.id} value={quote.id}>{quoteNumber(quote.id)} · {quotationTitle(quote)}</option>)}</select></label>
      <label>Follow-up date<input type="date" name="date" required min={indiaDay()} max="2199-12-31" defaultValue={local.date} /></label>
      <label>Follow-up time (IST)<input type="time" name="time" required defaultValue={local.time} /></label>
      <label className="span-full">Follow-up message<textarea name="message" rows={5} required maxLength={1500}
        value={message} onChange={event => setMessage(event.target.value)} /></label>
    </div>
    {actions(existing ? "Save new time" : "Save follow-up")}
  </form>;
}

function ScheduledDetails({owner,lead, entry, quote, busy, feedback, navigate, approve, finish}: {
  owner:boolean; lead: Lead; entry: ScheduledFollowup; quote?: Quote; busy: boolean; feedback: ReactNode;
  navigate: (modal: Modal) => void; approve: () => void; finish: (status: "sent" | "cancelled") => void;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  const canSend = /^[6-9]\d{9}$/.test(lead.phone) && approved(entry, lead);
  async function copy() {
    try {
      await navigator.clipboard.writeText(entry.message);
      setCopyStatus("Message copied.");
    } catch {
      setCopyStatus("Select and copy the message manually.");
    }
  }
  return <>
    <div className="dialog-body form-grid">
      <div className="form-context span-full"><strong>{lead.name}</strong> · +91 {lead.phone}<br />{showSchedule(entry.scheduledAt)}</div>
      {quote && <div className="text-panel span-full"><h3>{quotationTitle(quote)} · {quoteNumber(quote.id)}</h3>
        <p>{canSend ? "Save the quotation as a PDF and attach it in WhatsApp." : "Review the quotation, recipient and message before approving."}</p>
        <button className="text-button" type="button" onClick={() => navigate({type: "preview", quote, scheduled: entry})}>Open quotation</button>
      </div>}
      <label className="span-full">Follow-up message<textarea rows={5} readOnly value={entry.message} /></label>
      {canSend ? <div className="scheduled-actions span-full">
        <p className="form-context"><Check size={16} aria-hidden /> Approved by owner · {showSchedule(entry.approvedAt!)}</p>
        <button className="button secondary small" type="button" onClick={copy}>Copy message</button>
        <a className="button whatsapp small" href={`/api/crm/whatsapp?followup=${entry.id}`} target="_blank" rel="noreferrer"><WhatsAppIcon /> Open WhatsApp chat</a>
      </div> : <p className="form-context span-full">Owner approval is needed before opening WhatsApp.</p>}
      {copyStatus && <p className="copy-status span-full" role="status">{copyStatus}</p>}
    </div>
    <div className="form-actions">{feedback}<div>
      <button className="button secondary" type="button" disabled={busy} onClick={() => finish("cancelled")}>Cancel follow-up</button>
      <button className="button secondary" type="button" disabled={busy} onClick={() => navigate({type: "schedule", lead, scheduled: entry})}>Reschedule</button>
      {canSend ? <button className="button primary" type="button" disabled={busy} onClick={() => finish("sent")}>Confirm quote sent</button> :
        owner && <button className="button primary" type="button" disabled={busy} onClick={approve}><Check size={16} aria-hidden /> Approve follow-up</button>}
    </div></div>
  </>;
}
