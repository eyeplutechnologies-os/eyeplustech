import { useCallback, useEffect, useMemo, useState } from 'react';
import './admin.css';
import manifest from '../manifest.json';

const TOKEN = 'eyeplus-admin-token';
const getToken = () => { try { return sessionStorage.getItem(TOKEN); } catch { return null; } };

async function api(path, { method = 'GET', body, onAuthFail } = {}) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getToken() }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { onAuthFail?.(); throw new Error(data.error || 'Signed out'); }
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const download = (name, text, type = 'text/csv') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };
const csv = (rows) => rows.map((r) => r.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
const fmt = (n) => Number(n || 0).toLocaleString();

function Login({ onDone }) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('');
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.get('email'), password: f.get('password') }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || (r.status === 429 ? 'Too many attempts. Try again later.' : 'Sign-in failed'));
      sessionStorage.setItem(TOKEN, d.token); sessionStorage.setItem(TOKEN + '-email', d.email); onDone(d.email);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <div className="ad-login"><form className="ad-box" onSubmit={submit}>
      <h1>Eyeplus Admin</h1><p className="ad-sub">Sign in to manage content, enquiries and reports.</p>
      <label htmlFor="e">Email</label><input id="e" name="email" type="email" autoComplete="username" required />
      <label htmlFor="p">Password</label><input id="p" name="password" type="password" autoComplete="current-password" required />
      <p className="ad-err" role="alert">{err}</p>
      <button className="ad-btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form></div>
  );
}

function BarChart({ rows, days }) {
  const data = useMemo(() => {
    const map = new Map(rows.map((r) => [r.day, r])); const out = []; const now = new Date();
    for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)).toISOString().slice(0, 10); out.push({ day: d, views: map.get(d)?.views || 0, visitors: map.get(d)?.visitors || 0 }); }
    return out;
  }, [rows, days]);
  const max = Math.max(1, ...data.map((d) => d.views)), W = 700, H = 170, bw = W / data.length;
  return (<>
    <svg className="ad-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Daily page views and visitors">
      {[0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1="0" x2={W} y1={H - H * g} y2={H - H * g} stroke="#E4DDCF" strokeWidth="1" />)}
      {data.map((d, i) => (
        <g key={d.day}><title>{`${d.day}: ${d.views} views, ${d.visitors} visitors`}</title>
          <rect x={i * bw + bw * 0.12} width={bw * 0.76} y={H - (d.views / max) * H} height={(d.views / max) * H} fill="#C9A96B" rx="2" />
          <rect x={i * bw + bw * 0.28} width={bw * 0.44} y={H - (d.visitors / max) * H} height={(d.visitors / max) * H} fill="#8A6530" rx="2" /></g>
      ))}
    </svg>
    <div className="ad-legend" style={{ justifyContent: 'space-between' }}><span>{data[0]?.day}</span><span>{data[data.length - 1]?.day}</span></div>
    <div className="ad-legend"><span><i style={{ background: '#C9A96B' }} />Page views</span><span><i style={{ background: '#8A6530' }} />Visitors</span><span>Peak day: {fmt(max)} views</span></div>
  </>);
}

function Rank({ title, rows, empty = 'No data yet.' }) {
  const max = Math.max(1, ...rows.map((r) => r.count)), total = rows.reduce((a, r) => a + r.count, 0) || 1;
  return (
    <div className="ad-panel"><h3>{title}</h3>
      {rows.length ? <table className="ad-table"><thead><tr><th>Item</th><th className="n">Count</th><th className="n">Share</th></tr></thead><tbody>
        {rows.map((r) => <tr key={r.label}><td>{r.label}<div className="ad-bar" style={{ width: `${(r.count / max) * 100}%` }} /></td><td className="n">{fmt(r.count)}</td><td className="n">{Math.round((r.count / total) * 100)}%</td></tr>)}
      </tbody></table> : <p className="ad-empty">{empty}</p>}
    </div>
  );
}

function Report({ view, auth }) {
  const [days, setDays] = useState(30); const [r, setR] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { setR(null); api('/admin/report?days=' + days, { onAuthFail: auth }).then(setR).catch((e) => setErr(e.message)); }, [days, auth]);
  if (err) return <p className="ad-err">{err}</p>; if (!r) return <p className="ad-empty">Loading…</p>;
  const t = r.totals;
  function exportCsv() {
    const sec = (name, rows) => [[name], ['Item', 'Count'], ...rows.map((x) => [x.label, x.count]), []];
    download(`eyeplus-report-${days}d.csv`, csv([['Eyeplus site report', `last ${days} days`], [], ['Metric', 'Value'], ['Page views', t.views], ['Visitors', t.visitors], ['Sessions', t.sessions], ['Navigation clicks', t.navClicks], ['Button clicks', t.ctaClicks], ['Contact clicks', t.contactClicks], ['Chat opens', t.chatOpens], ['Enquiries', t.enquiries], [],
      ['Day', 'Views', 'Visitors', 'Navigation clicks'], ...r.daily.map((d) => [d.day, d.views, d.visitors, d.navClicks]), [], ...sec('Navigation clicks', r.nav), ...sec('Button clicks', r.cta), ...sec('Contact clicks', r.contact), ...sec('Sections viewed', r.sections), ...sec('Scroll depth reached (%)', r.depth), ...sec('Referrers', r.referrers), ...sec('Devices', r.devices)]));
  }
  return (<>
    <div className="ad-head"><h2>{view === 'nav' ? 'Navigation & interaction' : 'Overview'}</h2>
      <div className="row"><select value={days} onChange={(e) => setDays(+e.target.value)} aria-label="Date range"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
        <button className="ad-btn ghost" onClick={exportCsv}>Download report (CSV)</button></div></div>
    <div className="ad-cards">
      {[['Page views', t.views], ['Visitors', t.visitors], ['Sessions', t.sessions], ['Navigation clicks', t.navClicks], ['Button clicks', t.ctaClicks], ['Contact clicks', t.contactClicks], ['Chat opens', t.chatOpens], ['Enquiries', t.enquiries]].map(([l, v]) => <div className="ad-card" key={l}><b>{fmt(v)}</b><span>{l}</span></div>)}
    </div>
    {view === 'overview' ? (<>
      <div className="ad-panel"><h3>Traffic per day</h3><BarChart rows={r.daily} days={days} /></div>
      <div className="ad-grid2"><Rank title="Sections viewed" rows={r.sections} /><Rank title="Scroll depth reached (%)" rows={r.depth} /><Rank title="Devices" rows={r.devices} /><Rank title="Where visitors came from" rows={r.referrers} empty="No external referrers yet." /></div>
    </>) : (
      <div className="ad-grid2"><Rank title="Navigation clicks (menu and in-page links)" rows={r.nav} /><Rank title="Button clicks" rows={r.cta} /><Rank title="Contact clicks (email and phone)" rows={r.contact} /></div>
    )}
  </>);
}

function Enquiries({ auth, onCount }) {
  const [rows, setRows] = useState(null); const [err, setErr] = useState('');
  const load = useCallback(() => api('/admin/enquiries', { onAuthFail: auth }).then((d) => { setRows(d); onCount(d.filter((x) => !x.is_read).length); }).catch((e) => setErr(e.message)), [auth, onCount]);
  useEffect(() => { load(); }, [load]);
  if (err) return <p className="ad-err">{err}</p>; if (!rows) return <p className="ad-empty">Loading…</p>;
  const mark = async (x) => { await api('/admin/enquiries/' + x.id, { method: 'PATCH', body: { is_read: !x.is_read }, onAuthFail: auth }); load(); };
  const del = async (x) => { if (confirm(`Delete the enquiry from ${x.name}?`)) { await api('/admin/enquiries/' + x.id, { method: 'DELETE', onAuthFail: auth }); load(); } };
  return (<>
    <div className="ad-head"><h2>Enquiries</h2><button className="ad-btn ghost" disabled={!rows.length} onClick={() => download('eyeplus-enquiries.csv', csv([['Received', 'Name', 'Email', 'Interest', 'Message', 'Read'], ...rows.map((x) => [x.created_at, x.name, x.email, x.interest, x.message, x.is_read ? 'yes' : 'no'])]))}>Export CSV</button></div>
    {!rows.length && <p className="ad-empty">No enquiries yet. Messages sent from the contact form appear here.</p>}
    {rows.map((x) => (
      <div key={x.id} className={'ad-enq' + (x.is_read ? '' : ' new')}>
        <div className="meta"><b style={{ color: 'var(--ink)' }}>{x.name}</b><a href={'mailto:' + x.email}>{x.email}</a>{x.interest && <span>{x.interest}</span>}<span>{x.created_at} UTC</span></div>
        <p>{x.message}</p>
        <div className="row"><button className="ad-btn ghost sm" onClick={() => mark(x)}>{x.is_read ? 'Mark unread' : 'Mark read'}</button><button className="ad-btn ghost sm" onClick={() => del(x)}>Delete</button></div>
      </div>))}
  </>);
}

const GROUPS = { header: 'Header & menu', 'hero-band': 'Hero', hero: 'Hero', intro: 'Introduction', proof: 'Highlights', services: 'Capabilities', approach: 'Methodology', partners: 'Partners', 'partner-logos': 'Partner logos', work: 'Portfolio', team: 'Team', contact: 'Contact', footer: 'Footer', page: 'Other' };

function Content({ auth }) {
  const [saved, setSaved] = useState(null); const [edits, setEdits] = useState({}); const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/admin/content', { onAuthFail: auth }).then(setSaved).catch((e) => setMsg(e.message)); }, [auth]);
  const groups = useMemo(() => { const m = new Map(); manifest.forEach((f) => { (m.get(f.g) || m.set(f.g, []).get(f.g)).push(f); }); return [...m].sort((a, b) => (a[0] === 'page') - (b[0] === 'page')); }, []);
  if (!saved) return <p className="ad-empty">{msg || 'Loading…'}</p>;
  const current = (f) => edits[f.k] ?? saved[f.k] ?? f.d;
  const dirty = Object.keys(edits).filter((k) => { const f = manifest.find((x) => x.k === k); return edits[k] !== (saved[k] ?? f.d); });
  async function save() {
    setBusy(true); setMsg('');
    const changes = {}; dirty.forEach((k) => { const f = manifest.find((x) => x.k === k); changes[k] = edits[k] === f.d ? null : edits[k]; });
    try { await api('/admin/content', { method: 'PUT', body: { changes }, onAuthFail: auth }); setSaved(await api('/admin/content', { onAuthFail: auth })); setEdits({}); setMsg('Saved. The website now shows your changes.'); try { localStorage.removeItem('eyeplus-content'); } catch { /* ignore */ } }
    catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  const match = (f) => !q || (current(f) + ' ' + f.d).toLowerCase().includes(q.toLowerCase());
  return (<>
    <div className="ad-head"><h2>Website content</h2><input style={{ width: 260 }} placeholder="Search text…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search content" /></div>
    <p className="ad-sub">Edit any text on the public site. Fields you change are highlighted; reset a field to bring back the original wording.</p>
    {groups.map(([g, fields]) => { const shown = fields.filter(match); if (!shown.length) return null; return (
      <details className="ad-group" key={g} open={!!q}>
        <summary>{GROUPS[g] || g}<span>{shown.length} fields</span></summary>
        <div className="ad-fields">{shown.map((f) => { const v = current(f), changed = v !== f.d; return (
          <div className={'ad-field' + (changed ? ' chg' : '')} key={f.k}>
            <textarea rows={Math.max(1, Math.ceil(v.length / 70))} value={v} onChange={(e) => setEdits({ ...edits, [f.k]: e.target.value })} aria-label={f.k} />
            <button className="ad-btn ghost sm" disabled={!changed} onClick={() => setEdits({ ...edits, [f.k]: f.d })}>Reset</button>
            {changed && <small>Original: {f.d}</small>}
          </div>); })}</div>
      </details>); })}
    <div className="ad-savebar"><button className="ad-btn gold" disabled={!dirty.length || busy} onClick={save}>{busy ? 'Saving…' : `Save ${dirty.length || ''} change${dirty.length === 1 ? '' : 's'}`}</button>
      {dirty.length > 0 && <button className="ad-btn ghost" onClick={() => setEdits({})}>Discard</button>}<span className={msg.startsWith('Saved') ? 'ad-ok' : 'ad-err'} style={{ margin: 0, minHeight: 0 }}>{msg}</span></div>
  </>);
}

function Account({ email, auth }) {
  const [msg, setMsg] = useState({ t: '', ok: false });
  async function submit(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { await api('/admin/password', { method: 'POST', body: { current: f.get('current'), next: f.get('next') }, onAuthFail: auth }); setMsg({ t: 'Password changed.', ok: true }); e.currentTarget.reset(); }
    catch (x) { setMsg({ t: x.message, ok: false }); }
  }
  return (<><div className="ad-head"><h2>Account</h2></div>
    <form className="ad-panel" onSubmit={submit} style={{ maxWidth: 420 }}><h3>Signed in as {email}</h3>
      <label htmlFor="c">Current password</label><input id="c" name="current" type="password" autoComplete="current-password" required />
      <label htmlFor="n">New password (10+ characters)</label><input id="n" name="next" type="password" autoComplete="new-password" minLength={10} required />
      <p className={msg.ok ? 'ad-ok' : 'ad-err'}>{msg.t}</p><button className="ad-btn">Change password</button></form></>);
}

export default function Admin() {
  const [email, setEmail] = useState(() => (getToken() ? sessionStorage.getItem(TOKEN + '-email') || 'admin' : null)); const [tab, setTab] = useState('overview'); const [unread, setUnread] = useState(0);
  const out = useCallback(() => { try { sessionStorage.removeItem(TOKEN); } catch { /* ignore */ } setEmail(null); }, []);
  useEffect(() => { document.title = 'Eyeplus Admin'; document.documentElement.dataset.theme = 'light'; }, []);
  useEffect(() => { if (email) api('/admin/report?days=1', { onAuthFail: out }).then((r) => setUnread(r.totals.unread)).catch(() => {}); }, [email, out]);
  if (!email) return <div className="ad"><Login onDone={setEmail} /></div>;
  const tabs = [['overview', 'Overview'], ['nav', 'Navigation'], ['enq', 'Enquiries'], ['content', 'Content'], ['account', 'Account']];
  return (
    <div className="ad"><div className="ad-shell">
      <aside className="ad-side"><div className="ad-brand">Eyeplus<span>+</span> Admin</div>
        {tabs.map(([id, label]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}{id === 'enq' && unread > 0 && <span className="ad-badge">{unread}</span>}</button>)}
        <span className="grow" /><a href="/" target="_blank" rel="noreferrer">View website ↗</a><button onClick={out}>Sign out</button></aside>
      <main className="ad-main">
        {(tab === 'overview' || tab === 'nav') && <Report key={tab} view={tab} auth={out} />}
        {tab === 'enq' && <Enquiries auth={out} onCount={setUnread} />}
        {tab === 'content' && <Content auth={out} />}
        {tab === 'account' && <Account email={email} auth={out} />}
      </main>
    </div></div>
  );
}
