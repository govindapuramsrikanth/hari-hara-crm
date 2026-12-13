"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, ChartNoAxesCombined, CirclePlay, Link2, MapPin, Plus, X } from "lucide-react";
import { afterDays, indiaDay, rupees, showDate, type Workspace } from "./crm-model";
import {
  insightMetrics, monday, ownProfile, profileLinks, publicMetrics,
  type MarketData, type MarketProfile, type MarketWeek,
} from "./market-model";

type Editor =
  | {kind: "profile"; profile: MarketProfile}
  | {kind: "public"; profile: MarketProfile; week: string; saved?: MarketWeek}
  | {kind: "insights"; week: string; saved?: MarketWeek};

const countFormat = new Intl.NumberFormat("en-IN", {maximumFractionDigits: 1});
const emptyMarket: MarketData = {profiles: [], weeks: []};
const emptyProfile = (): MarketProfile => ({
  id: crypto.randomUUID(), name: "", location: "", website: "", maps: "", instagram: "", youtube: "", hidden: false,
});

async function marketRequest(body?: object) {
  const response = await fetch("/api/market", {
    cache: "no-store",
    ...(body ? {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)} : {}),
  });
  const result = await response.json() as MarketData & {error?: string};
  if (!response.ok) throw new Error(result.error || "Could not load Market & Social.");
  return result;
}

export function MarketDashboard({data, today, crmReady}: {data: Workspace; today: string; crmReady: boolean}) {
  const [market, setMarket] = useState(emptyMarket);
  const [week, setWeek] = useState(() => monday(today));
  const [editor, setEditor] = useState<Editor | null>(null);
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    marketRequest().then(result => {
      if (active) {setMarket(result); setLoadError("");}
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


  const end = afterDays(week, 6);
  const savedWeek = (id: string) => market.weeks.find(item => item.profileId === id && item.week === week);
  const active = market.profiles.filter(profile => !profile.hidden);
  const hidden = market.profiles.filter(profile => profile.hidden);
  const insights = savedWeek(ownProfile)?.insightValues;
  const priorWeek = afterDays(week, -7);
  const previous = market.weeks.find(item => item.profileId === ownProfile && item.week === priorWeek)?.insightValues;
  const periods = [
    {title: "Instagram", icon: Camera, tone: "purple", fields: insightMetrics.slice(0, 2)},
    {title: "YouTube", icon: CirclePlay, tone: "amber", fields: insightMetrics.slice(2, 3)},
    {title: "Google Business", icon: MapPin, tone: "green", fields: insightMetrics.slice(3)},
  ];

  return <div className="market">
    <div className="market-period panel">
      <div className="market-week"><span className="metric-icon green"><ChartNoAxesCombined size={19} aria-hidden /></span>
        <div><strong>{showDate(week)} to {showDate(end)}</strong><p>Weekly reporting period · India time</p></div>
      </div>
      <div className="market-week-actions">
        <button className="button secondary small" onClick={() => setWeek(afterDays(week, -7))} disabled={week <= "2000-01-03"}>Previous week</button>
        <label className="week-input">Pick a date<input aria-label="Pick a date in the reporting week" type="date" value={week} min="2000-01-03"
          max={today} onChange={event => {if (event.target.value && event.target.validity.valid) setWeek(monday(event.target.value));}} /></label>
        <button className="button secondary small" onClick={() => setWeek(monday(today))} disabled={week === monday(today)}>This week</button>
      </div>
    </div>

    {status && <p className="notice success" role="status">{status}<button className="icon-button" aria-label="Dismiss market status" onClick={() => setStatus("")}><X size={16} /></button></p>}
    {loadError && <p className="notice error" role="alert">{loadError}<button className="button secondary small" onClick={load}>Retry</button></p>}
    {loading && <p className="loading" role="status">Loading the market dashboard…</p>}

    {!loading && !loadError && <>
      <section className="panel">
        <div className="panel-heading market-heading">
          <div><h2>Competitor comparison</h2><p>Weekly public figures and advertised offers. A dash means no entry.</p></div>
          <button className="button primary small" onClick={() => setEditor({kind: "profile", profile: emptyProfile()})}><Plus size={15} /> Add competitor</button>
        </div>
        <div className="table-wrap"><table className="comparison-table">
          <thead><tr><th scope="col">Public metric</th>{active.map(profile => <th key={profile.id} scope="col">
            <div className="compare-name">{profile.name}</div>
            <span className="compare-location">{profile.location}</span>
            <div className="profile-links">{profileLinks.filter(link => profile[link.key]).map(link =>
              <a key={link.key} href={profile[link.key]} target="_blank" rel="noreferrer" aria-label={`${profile.name} on ${link.label}`}>{link.label}</a>)}</div>
              <div className="compare-actions">
                <button className="button secondary small" aria-label={`Record public data for ${profile.name}`}
                  onClick={() => setEditor({kind: "public", profile, week, saved: savedWeek(profile.id)})}>Record data</button>
                <button className="text-button" aria-label={`Edit profile for ${profile.name}`}
                  onClick={() => setEditor({kind: "profile", profile})}>Edit profile</button>
              </div>
          </th>)}</tr></thead>
          <tbody>
            {publicMetrics.map(metric => <tr key={metric.key}>
              <th scope="row">{metric.label}</th>
              {active.map(profile => {
                const value = savedWeek(profile.id)?.publicValues?.[metric.key];
                return <td key={profile.id}>{value === undefined ? "—" : metric.key === "listPrice" ? rupees(value) : countFormat.format(value)}</td>;
              })}
            </tr>)}
            <tr><th scope="row">Comparable machine</th>{active.map(profile => <td key={profile.id}>{savedWeek(profile.id)?.publicValues?.model || "—"}</td>)}</tr>
            <tr><th scope="row">Advertised warranty</th>{active.map(profile => <td key={profile.id}>{savedWeek(profile.id)?.publicValues?.warranty || "—"}</td>)}</tr>
            <tr><th scope="row">Reference</th>{active.map(profile => {
              const url = savedWeek(profile.id)?.publicValues?.evidence;
              return <td key={profile.id}>{url ? <a href={url} target="_blank" rel="noreferrer"><Link2 size={14} /> Source</a> : "—"}</td>;
            })}</tr>
          </tbody>
        </table></div>
        {!!hidden.length && <details className="hidden-profiles"><summary>Hidden competitors</summary>
          {hidden.map(profile => <button className="text-button" key={profile.id} onClick={() => setEditor({kind: "profile", profile})}>{profile.name}</button>)}
        </details>}
      </section>

      <section className="panel">
        <div className="panel-heading market-heading"><div><h2>Hari Hara channel performance</h2><p>Record weekly numbers from your account dashboards.</p></div>
          <button className="button secondary small" onClick={() => setEditor({kind: "insights", week, saved: savedWeek(ownProfile)})}>Record channel insights</button>
        </div>
        <div className="channel-grid">{periods.map(({title, fields, icon: Icon, tone}) => <section key={title} className="channel-card">
          <div className="channel-title"><span className={`metric-icon ${tone}`}><Icon size={18} aria-hidden /></span><h3>{title}</h3></div>
          <dl>{fields.map(metric => {
            const current = insights?.[metric.key];
            const before = previous?.[metric.key];
            const change = current !== undefined && before !== undefined ? current - before : null;
            return <div key={metric.key}><dt>{metric.label}</dt><dd>
              {current === undefined ? "—" : countFormat.format(current)}
              {change !== null && <small>{change > 0 ? "+" : ""}{countFormat.format(change)} vs last week</small>}
            </dd></div>;
          })}</dl>
        </section>)}</div>
      </section>
    </>}

    <SourceResults data={data} week={week} end={end} ready={crmReady} />

    {editor && <MarketEditor editor={editor} close={() => setEditor(null)} save={async body => {
      await marketRequest(body);
      setMarket(await marketRequest());
      setStatus(editor.kind === "profile" ? "Business profile saved." : "Weekly figures saved.");
      setEditor(null);
    }} />}
  </div>;
}

function SourceResults({data, week, end, ready}: {data: Workspace; week: string; end: string; ready: boolean}) {
  type Totals = {name: string; source?: string; url?: string; leads: number; quoted: number; won: number};
  const sourceRows = new Map<string, Totals>();
  const campaignRows = new Map<string, Totals>();
  const quoted = new Set(data.quotes.map(quote => quote.leadId));
  for (const lead of data.leads) {
    const day = indiaDay(new Date(lead.created));
    if (day < week || day > end) continue;
    const source = sourceRows.get(lead.source) ?? {name: lead.source, leads: 0, quoted: 0, won: 0};
    source.leads++;
    if (quoted.has(lead.id)) source.quoted++;
    if (lead.stage === "won") source.won++;
    sourceRows.set(lead.source, source);
    if (!lead.campaign && !lead.contentUrl) continue;

    const campaign = lead.campaign || "Source post";
    const key = JSON.stringify([lead.source, campaign.toLowerCase(), lead.campaign ? "" : lead.contentUrl]);
    const content = campaignRows.get(key) ?? {name: campaign, source: lead.source, leads: 0, quoted: 0, won: 0};
    content.url ||= lead.contentUrl || undefined;
    content.leads++;
    if (quoted.has(lead.id)) content.quoted++;
    if (lead.stage === "won") content.won++;
    campaignRows.set(key, content);
  }
  const sort = (list: Map<string, Totals>) => Array.from(list.values()).sort((a, b) => b.won - a.won || b.leads - a.leads || a.name.localeCompare(b.name));
  const rows = (items: Totals[]) => items.map((row, index) => <tr key={JSON.stringify([row.source, row.name, row.url, index])}>
    <td>{row.url ? <a href={row.url} target="_blank" rel="noreferrer">{row.name}</a> : row.name}{row.source && <small className="compare-location">{row.source}</small>}</td>
    <td>{row.leads}</td><td>{row.quoted}</td><td>{row.won}</td>
  </tr>);

  return <section className="panel">
    <div className="panel-heading"><div><h2>Inquiries and sales by source</h2>
      <p>Leads added this week and their quotation and sale outcomes to date.</p></div></div>
    {ready && (sourceRows.size ? <>
      <div className="table-wrap"><table><thead><tr><th>Source</th><th>Inquiries</th><th>With a quotation</th><th>Won</th></tr></thead>
        <tbody>{rows(sort(sourceRows))}</tbody></table></div>
      {campaignRows.size > 0 && <><h3 className="market-subheading">Posts, videos and campaigns</h3>
        <div className="table-wrap"><table><thead><tr><th>Content</th><th>Inquiries</th><th>With a quotation</th><th>Won</th></tr></thead>
          <tbody>{rows(sort(campaignRows))}</tbody></table></div></>}
    </> : <p className="loading">No CRM leads were added during this week.</p>)}
  </section>;
}

function MarketEditor({editor, close, save}: {editor: Editor; close: () => void; save: (data: object) => Promise<void>}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {dialog.current?.showModal();}, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (editor.kind === "profile") {
        await save({action: "profile", id: editor.profile.id, ...Object.fromEntries(form), hidden: form.has("hidden")});
        return;
      }
      const isPublic = editor.kind === "public";
      const fields = isPublic ? publicMetrics : insightMetrics;
      const values = Object.fromEntries(fields.flatMap(field => {
        const val = form.get(field.key);
        return val === null || val === "" ? [] : [[field.key, Number(val)]];
      }));
      if (isPublic) {
        await save({action: "public", profileId: editor.profile.id, week: editor.week,
          values: {...values, model: form.get("model"), warranty: form.get("warranty"), evidence: form.get("evidence")}});
      } else {
        await save({action: "insights", week: editor.week, values});
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const title = editor.kind === "profile" ? (editor.profile.name ? "Edit business profile" : "Add competitor")
    : editor.kind === "public" ? "Record public data" : "Record channel insights";
  return <dialog ref={dialog} className="dialog" aria-labelledby="market-dialog-title"
    onCancel={event => {event.preventDefault(); if (!busy) close();}}>
    <div className="dialog-heading"><h2 id="market-dialog-title">{title}</h2>
      <button className="icon-button" aria-label="Close market dialog" disabled={busy} onClick={close}><X size={21} /></button></div>
    <form onSubmit={submit}>
      <div className="dialog-body form-grid">
        {editor.kind === "profile" && <>
          <label>Business name<input name="name" required maxLength={100} defaultValue={editor.profile.name} autoFocus /></label>
          <label>Location<input name="location" maxLength={100} defaultValue={editor.profile.location} placeholder="City or region" /></label>
          {profileLinks.map(link => <label key={link.key}>{link.label}<input name={link.key} type="url" maxLength={500}
            defaultValue={editor.profile[link.key]} placeholder="Optional HTTPS link" /></label>)}
          {editor.profile.id !== ownProfile && editor.profile.name && <label className="span-full market-checkbox">
            <input name="hidden" type="checkbox" defaultChecked={editor.profile.hidden} /> Hide from comparison
          </label>}
        </>}
        {editor.kind === "public" && <>
          <p className="form-context span-full">{editor.profile.name} · Week of {showDate(editor.week)}</p>
          {publicMetrics.map(metric => <label key={metric.key}>{metric.label}<input name={metric.key} type="number" min={0} max={metric.max}
            step={"step" in metric ? metric.step : "1"} defaultValue={editor.saved?.publicValues?.[metric.key]} placeholder="Not recorded" /></label>)}
          <label>Comparable machine<input name="model" maxLength={100} defaultValue={editor.saved?.publicValues?.model} placeholder="e.g. 1 HP, 3 roller" /></label>
          <label>Advertised warranty<input name="warranty" maxLength={140} defaultValue={editor.saved?.publicValues?.warranty} /></label>
          <label className="span-full">Reference link<input name="evidence" type="url" maxLength={500}
            defaultValue={editor.saved?.publicValues?.evidence} placeholder="Optional HTTPS link to public evidence" /></label>
        </>}
        {editor.kind === "insights" && <>
          <p className="form-context span-full">Week of {showDate(editor.week)}. Leave unavailable metrics blank.</p>
          {insightMetrics.map(metric => <label key={metric.key}>{metric.label}<input name={metric.key} type="number" min={0} max={metric.max}
            step={1} defaultValue={editor.saved?.insightValues?.[metric.key]} placeholder="Not recorded" /></label>)}
        </>}
      </div>
      <div className="form-actions">
        {error && <p className="notice error dialog-notice" role="alert">{error}</p>}
        <div><button type="button" className="button secondary" disabled={busy} onClick={close}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? "Saving…" : editor.kind === "profile" ? "Save profile" : "Save weekly figures"}</button></div>
      </div>
    </form>
  </dialog>;
}
