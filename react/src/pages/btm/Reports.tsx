import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate, timeAgo } from '../../lib/assets';
import { exportCsv, exportPdf, exportXlsx } from './reportExport';
import type { Kpi, ReportFull, ReportRun, ReportType } from '../../api/cdr';

// Reports, M&E & analytics (spec): the report centre with governed KPI
// definitions and a Draft → Review → Approved trail, graduate outcomes and
// skills gaps, and the national skills map.
const Outcomes = lazy(() => import('./Outcomes'));
const SkillsMap = lazy(() => import('./SkillsMap'));
const TABS: [string, string, string][] = [['centre', 'Report centre', 'fa-file-lines'], ['outcomes', 'Outcomes & skills gaps', 'fa-briefcase'], ['map', 'Skills map', 'fa-map-location-dot']];

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab')! : 'centre';
  const setTab = (t: string) => { const p = new URLSearchParams(); if (t !== 'centre') p.set('tab', t); setParams(p); };
  return (
    <>
      <div className="tab-bar card" role="tablist" style={{ marginBottom: 12 }}>
        {TABS.map(([k, label, icon]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab-btn${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}><i className={`fa-solid ${icon}`} /> {label}</button>)}
      </div>
      <Suspense fallback={<div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>}>
        {tab === 'centre' ? <ReportCentre /> : tab === 'outcomes' ? <Outcomes /> : <SkillsMap />}
      </Suspense>
    </>
  );
}

// ── Periods ─────────────────────────────────────────────────────────────────
function periods() {
  const now = new Date(Date.now() + 3600000), y = now.getUTCFullYear(), q = Math.floor(now.getUTCMonth() / 3);
  const out: { label: string; from: string; to: string }[] = [];
  for (let i = 0; i < 6; i++) {
    const idx = y * 4 + q - i, year = Math.floor(idx / 4), qq = idx % 4;
    const from = new Date(Date.UTC(year, qq * 3, 1)), to = new Date(Date.UTC(year, qq * 3 + 3, 0));
    out.push({ label: `Q${qq + 1} ${year}`, from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) });
  }
  out.push({ label: `${y}`, from: `${y}-01-01`, to: `${y}-12-31` }, { label: `${y - 1}`, from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }, { label: 'All time', from: '', to: '' });
  return out;
}
const STEPS: [cdr.ReportStatus, string][] = [['draft', 'Draft'], ['review', 'Review'], ['approved', 'Approved']];

function ReportCentre() {
  const toast = useToast();
  const [cat, setCat] = useState<Awaited<ReturnType<typeof cdr.reportCatalogue>> | null>(null);
  const [sel, setSel] = useState('national-performance');
  const [runs, setRuns] = useState<ReportRun[] | null>(null);
  const options = useMemo(periods, []);
  const [pi, setPi] = useState(0);
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showDefs, setShowDefs] = useState(false);
  const loadCat = useCallback(() => cdr.reportCatalogue().then(setCat).catch(err => toast(errorMessage(err), 'error')), [toast]);
  const loadRuns = useCallback(() => cdr.listReports(sel).then(setRuns).catch(() => setRuns([])), [sel]);
  useEffect(() => { loadCat(); }, [loadCat]);
  useEffect(() => { setRuns(null); loadRuns(); }, [loadRuns]);
  if (!cat) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;
  const type = cat.reports.find(r => r.key === sel) as ReportType;
  const isCustom = pi === options.length;
  const per = isCustom ? { ...custom, label: [custom.from, custom.to].filter(Boolean).join(' to ') || 'All time' } : options[pi];
  const generate = async () => {
    setBusy(true);
    try { const r = await cdr.generateReport({ reportKey: sel, from: per.from || undefined, to: per.to || undefined, label: per.label }); toast('Draft report generated'); loadRuns(); loadCat(); setOpen(r._id); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="cdr-md">
      <div className="card cdr-md-list">
        <div className="cdr-md-head"><strong>Report centre</strong>{(cat.counts.review || 0) > 0 && <Tag tone="warn">{cat.counts.review} in review</Tag>}</div>
        <ul>{cat.reports.map(r => (
          <li key={r.key}><button className={r.key === sel ? 'active' : ''} onClick={() => setSel(r.key)}>
            <span>{r.title}</span>
            <span className="cell-sub">{r.latest ? <>{cdr.statusLabel(r.latest.status)} · {r.latest.period.label}</> : 'Not generated yet'}</span>
          </button></li>
        ))}</ul>
        <div style={{ padding: '0 12px 12px' }}><button className="btn btn-ghost btn-sm" onClick={() => setShowDefs(true)}><i className="fa-solid fa-book" /> KPI definitions</button></div>
      </div>
      <div className="card cdr-md-detail">
        <h2 className="cdr-detail-title" style={{ marginTop: 0 }}>{type.title}</h2>
        <div className="cell-sub">{type.description}</div>
        <div className="report-build">
          <div><label className="form-label" htmlFor="rp-period">Period</label>
            <select id="rp-period" className="form-control" value={pi} onChange={e => setPi(Number(e.target.value))}>
              {options.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}<option value={options.length}>Custom dates…</option></select></div>
          {isCustom && <>
            <div><label className="form-label" htmlFor="rp-from">From</label><input id="rp-from" type="date" className="form-control" value={custom.from} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} /></div>
            <div><label className="form-label" htmlFor="rp-to">To</label><input id="rp-to" type="date" className="form-control" value={custom.to} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} /></div>
          </>}
          <div><span className="form-label">Formats</span><div className="cell-sub" style={{ paddingTop: 8 }}>PDF · XLSX · CSV</div></div>
          <div><span className="form-label">Workflow</span><div className="cell-sub" style={{ paddingTop: 8 }}>Draft → Review → Approved</div></div>
        </div>
        {cat.canManage
          ? <button className="btn btn-primary" disabled={busy} onClick={generate}><i className="fa-solid fa-gears" /> {busy ? 'Generating…' : 'Generate report'}</button>
          : <div className="cell-sub">Reports are generated by the Building Training &amp; Maintenance division. You can open and export approved reports below.</div>}
        <h3 className="section-h">Generated reports</h3>
        {runs === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /></div> : runs.length === 0 ? <div className="cell-sub">None yet.</div> : (
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Period</th><th>Status</th><th>Generated</th><th>Approved</th></tr></thead>
            <tbody>{runs.map(r => (
              <tr key={r._id} className="row-link" onClick={() => setOpen(r._id)}>
                <td><strong>{r.period.label}</strong></td>
                <td><Tag tone={cdr.STATUS_TONE[r.status] || 'gray'}>{cdr.statusLabel(r.status)}</Tag></td>
                <td className="cell-sub">{r.generatedBy?.name} · {timeAgo(r.createdAt)}</td>
                <td className="cell-sub">{r.approvedBy?.name ? `${r.approvedBy.name} · ${formatDate(r.approvedBy.at)}` : '—'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      {open && <ReportModal id={open} onClose={() => setOpen(null)} onChanged={() => { loadRuns(); loadCat(); }} />}
      {showDefs && <Modal wide title="KPI definitions" onClose={() => setShowDefs(false)}>
        <div className="cell-sub" style={{ marginBottom: 8 }}>Every report uses these definitions, so a figure means the same thing everywhere. Owner: M&amp;E Directorate · Refresh: daily · Version {cat.definitions[0]?.version}.</div>
        <dl className="kpi-defs">{cat.definitions.map(d => <div key={d.key}><dt>{d.label}{d.unit && d.unit !== '' ? ` (${d.unit})` : ''}</dt><dd>{d.definition}</dd></div>)}</dl>
      </Modal>}
    </div>
  );
}

function KpiCards({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="kpi-row cdr-kpis">{kpis.map(k => (
      <div key={k.key} className="card kpi kpi-navy" title={`${k.definition}. Owner: ${k.owner} · Refresh: ${k.refresh} · Version ${k.version}`}>
        <div className="kpi-label">{k.label}</div><div className="kpi-value">{cdr.fmtKpi(k)}</div>{k.detail && <div className="cell-sub">{k.detail}</div>}
      </div>
    ))}</div>
  );
}
export { KpiCards };

function ReportModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<{ report: ReportFull; canManage: boolean; canApprove: boolean; me: string } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { cdr.getReport(id).then(setD).catch(err => toast(errorMessage(err), 'error')); }, [id, toast]);
  if (!d) return <Modal title="Report" onClose={onClose}><div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div></Modal>;
  const r = d.report;
  const run = async (fn: () => Promise<ReportFull>, msg: string) => {
    setBusy(true);
    try { const next = await fn(); setD({ ...d, report: { ...r, ...next } }); setNote(''); toast(msg); onChanged(); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const mine = [r.generatedBy?.id, r.submittedBy?.id].includes(d.me);
  const del = async () => { if (!confirm('Delete this draft?')) return; try { await cdr.deleteReport(r._id); toast('Draft deleted'); onChanged(); onClose(); } catch (err) { toast(errorMessage(err), 'error'); } };
  const ex = (fn: (x: ReportFull) => unknown) => async () => { try { await fn(r); } catch (err) { toast(errorMessage(err), 'error'); } };
  const at = STEPS.findIndex(([s]) => s === r.status);

  return (
    <Modal wide title={<>{r.title} <span className="cell-sub">· {r.period.label}</span></>} onClose={onClose}
      footer={<>
        {r.status === 'draft' && d.canManage && <button className="btn btn-ghost" style={{ marginRight: 'auto' }} onClick={del}>Delete draft</button>}
        <button className="btn btn-ghost btn-sm" onClick={ex(exportCsv)}><i className="fa-solid fa-file-csv" /> CSV</button>
        <button className="btn btn-ghost btn-sm" onClick={ex(exportXlsx)}><i className="fa-solid fa-file-excel" /> XLSX</button>
        <button className="btn btn-primary btn-sm" onClick={ex(exportPdf)}><i className="fa-solid fa-file-pdf" /> PDF</button></>}>
      <ol className="report-flow">{STEPS.map(([s, label], i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}><span>{i < at ? <i className="fa-solid fa-check" /> : i + 1}</span>{label}</li>)}</ol>
      <div className="cell-sub" style={{ marginBottom: 10 }}>Generated by {r.generatedBy?.name} on {formatDate(r.data.generatedAt)} · KPI definitions v{r.data.definitionsVersion} · figures are fixed as generated
        {r.approvedBy?.name && <> · <strong>approved by {r.approvedBy.name}</strong> on {formatDate(r.approvedBy.at)}</>}</div>
      {r.status !== 'approved' && <div className="alert alert-warn"><i className="fa-solid fa-triangle-exclamation" /><div>{r.status === 'draft' ? 'Draft: not approved.' : 'In review: not approved yet.'} Exports are marked as such.</div></div>}
      <KpiCards kpis={r.data.kpis} />
      {r.data.notes?.map(n => <div key={n} className="cell-sub" style={{ marginBottom: 8 }}>{n}</div>)}
      {r.data.tables.map(t => (
        <div key={t.title} className="report-table">
          <h3 className="section-h">{t.title}</h3>
          {t.rows.length === 0 ? <div className="cell-sub">None in this period.</div> : (
            <div className="table-wrap"><table className="data-table">
              <thead><tr>{t.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{t.rows.slice(0, 200).map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v ?? ''}</td>)}</tr>)}</tbody>
            </table></div>
          )}
          {t.rows.length > 200 && <div className="cell-sub">Showing 200 of {t.rows.length} rows; exports include all.</div>}
        </div>
      ))}
      {r.status === 'draft' && d.canManage && <div className="report-actions" style={{ marginTop: 12 }}>
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(() => cdr.submitReport(r._id), 'Sent for review')}><i className="fa-solid fa-paper-plane" /> Submit for review</button>
      </div>}
      {r.status === 'review' && d.canApprove && (mine
        ? <div className="cell-sub" style={{ marginTop: 12 }}>You generated or submitted this report, so someone else must approve it.</div>
        : <div className="report-actions" style={{ marginTop: 12 }}>
          <label className="form-label" htmlFor="rp-note">Review</label>
          <input id="rp-note" className="form-control" placeholder="Note (required to return)" value={note} onChange={e => setNote(e.target.value)} />
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(() => cdr.decideReport(r._id, 'approved', note), 'Report approved')}><i className="fa-solid fa-check" /> Approve</button>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => cdr.decideReport(r._id, 'returned', note), 'Returned to draft')}>Return with comments</button>
          </div>
        </div>)}
      {r.history?.length > 0 && <>
        <h3 className="section-h">Trail</h3>
        <ul className="report-history">{[...r.history].reverse().map((h, i) => (
          <li key={i}><Tag tone={cdr.STATUS_TONE[h.status] || 'gray'}>{cdr.statusLabel(h.status)}</Tag> <span className="cell-sub">{formatDate(h.at)} · {h.by}</span>{h.note && <div>{h.note}</div>}</li>
        ))}</ul>
      </>}
    </Modal>
  );
}
