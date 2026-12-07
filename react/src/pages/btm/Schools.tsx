import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate, timeAgo } from '../../lib/assets';
import SchoolForm, { toFields } from './SchoolForm';
import type { School, SchoolFields, SchoolRow } from '../../api/cdr';

/** Trades for the form: published and draft programmes (not retired). */
function useTradeOptions() {
  const [trades, setTrades] = useState<{ code: string; name: string }[]>([]);
  useEffect(() => {
    cdr.listProgrammes().then(r => setTrades(r.programmes.filter(p => p.status !== 'retired')
      .map(p => ({ code: p.tradeCode, name: `${p.name}${p.level ? ` (${p.level})` : ''}${p.status === 'draft' ? ' · draft' : ''}` })))).catch(() => {});
  }, []);
  return trades;
}

// ── Registry list ────────────────────────────────────────────────────────────
export function SchoolsList() {
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<SchoolRow[] | null>(null);
  const [meta, setMeta] = useState<{ states: string[]; canManage: boolean }>({ states: [], canManage: false });
  const [q, setQ] = useState('');
  const status = params.get('status') || '';
  const state = params.get('state') || '';

  useEffect(() => { cdr.summary().then(s => setMeta({ states: s.options.states, canManage: s.canManage })).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => { cdr.listSchools({ status, state, q }).then(setRows).catch(err => toast(errorMessage(err), 'error')); }, 250);
    return () => clearTimeout(t);
  }, [status, state, q, toast]);
  const setFilter = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p); };
  const register = async () => {
    try { const { school } = await cdr.createSchool({ name: 'New training school' }); navigate(`/btm/schools/${school._id}`); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };

  return (
    <>
      <div className="filter-bar">
        <div className="search"><i className="fa-solid fa-magnifying-glass" /><input className="form-control" placeholder="Search name, code or LGA…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <select className="filter-input" style={{ maxWidth: 180 }} value={state} onChange={e => setFilter('state', e.target.value)} aria-label="State">
          <option value="">All states</option>{meta.states.map(s => <option key={s}>{s}</option>)}</select>
        <select className="filter-input" style={{ maxWidth: 180 }} value={status} onChange={e => setFilter('status', e.target.value)} aria-label="Status">
          <option value="">All statuses</option>{cdr.SCHOOL_STATUSES.map(s => <option key={s} value={s}>{cdr.statusLabel(s)}</option>)}</select>
        <a className="btn btn-ghost btn-sm" href="/app/school-portal" target="_blank" rel="noreferrer" title="Link to share with training schools"><i className="fa-solid fa-share-nodes" /> School portal</a>
        {meta.canManage && <button className="btn btn-primary btn-sm" onClick={register}><i className="fa-solid fa-plus" /> Register a school</button>}
      </div>
      <div className="card table-wrap">
        {rows === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>
          : rows.length === 0 ? <div className="empty-state"><div className="empty-icon"><i className="fa-solid fa-school" /></div><div className="empty-title">No schools{status ? ` with status "${status}"` : ''}</div>
              <div className="empty-sub">Schools apply through the school portal, or staff register them here.</div></div> : (
          <table className="data-table">
            <thead><tr><th>Code</th><th>School</th><th>Location</th><th>Capacity</th><th>Trades</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>{rows.map(s => (
              <tr key={s._id} className="row-link" onClick={() => navigate(`/btm/schools/${s._id}`)}>
                <td className="mono" style={{ fontSize: 11 }}>{s.code || '—'}</td>
                <td><strong>{s.name || 'Untitled'}</strong><div className="cell-sub">{s.ownership || '—'}{s.source === 'portal' ? ' · via portal' : ''}</div></td>
                <td>{[s.lga, s.state].filter(Boolean).join(', ') || '—'}</td>
                <td>{s.traineeCapacity ?? '—'}<div className="cell-sub">{s.workshopCount ?? 0} workshops</div></td>
                <td className="cell-sub">{s.trades.join(', ') || '—'}</td>
                <td><Tag tone={cdr.STATUS_TONE[s.status]}>{cdr.statusLabel(s.status)}</Tag>{s.lastVerifiedAt && <div className="cell-sub">verified {formatDate(s.lastVerifiedAt)}</div>}</td>
                <td title={formatDate(s.updatedAt)}>{timeAgo(s.updatedAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}

// ── School record ────────────────────────────────────────────────────────────
export function SchoolDetail() {
  const { id = '' } = useParams();
  const toast = useToast();
  const trades = useTradeOptions();
  const [data, setData] = useState<{ school: School; counts: { trainers: number; trainees: number }; canManage: boolean; canVerify: boolean } | null>(null);
  const [fields, setFields] = useState<SchoolFields | null>(null);
  const [states, setStates] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [decision, setDecision] = useState<'verified' | 'rejected' | 'suspend' | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { const d = await cdr.getSchool(id); setData(d); setFields(toFields(d.school)); } catch (err) { setError(errorMessage(err)); }
  }, [id]);
  useEffect(() => { load(); cdr.summary().then(s => setStates(s.options.states)).catch(() => {}); }, [load]);

  if (error) return <div className="card empty-state"><div className="empty-title">{error}</div><Link to="/btm/schools">Back to schools</Link></div>;
  if (!data || !fields) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;
  const s = data.school;
  const editable = data.canManage && ['draft', 'rejected', 'verified', 'suspended'].includes(s.status);
  const missing = missingOf(fields);

  const save = async (v: SchoolFields) => {
    if (!editable) return;
    setSaving(true);
    try { const r = await cdr.updateSchool(id, cleanFields(v)); setData(d => d && { ...d, school: r.school }); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  };
  const submit = async () => {
    try { await save(fields); const r = await cdr.submitSchool(id); setData(d => d && { ...d, school: r.school }); toast(`Submitted for verification as ${r.school.code}`); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const openDoc = async (fileId: string) => {
    try { const url = await cdr.schoolDocUrl(id, fileId); window.open(url, '_blank', 'noopener'); } catch (err) { toast(errorMessage(err), 'error'); }
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <Link to="/btm/schools" className="cell-sub"><i className="fa-solid fa-arrow-left" /> All schools</Link>
      </div>
      <div className="cdr-detail-head card">
        <div>
          <div className="row" style={{ gap: 8 }}><span className="mono cell-sub">{s.code || 'No code yet'}</span><Tag tone={cdr.STATUS_TONE[s.status]}>{cdr.statusLabel(s.status)}</Tag>{s.source === 'portal' && <Tag tone="blue">Applied via portal</Tag>}</div>
          <h2 className="cdr-detail-title">{s.name || 'Untitled school'}</h2>
          <div className="cell-sub">{[s.lga, s.state].filter(Boolean).join(', ')} · {data.counts.trainers} trainers · {data.counts.trainees} active trainees{s.lastVerifiedAt ? ` · last verified ${formatDate(s.lastVerifiedAt)}` : ''}</div>
        </div>
        <div className="row">
          {data.canVerify && s.status === 'pending' && <>
            <button className="btn btn-primary btn-sm" onClick={() => setDecision('verified')}><i className="fa-solid fa-circle-check" /> Verify</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setDecision('rejected')}>Reject</button></>}
          {data.canVerify && ['verified', 'suspended'].includes(s.status) && <button className="btn btn-ghost btn-sm" onClick={() => setDecision('suspend')}>{s.status === 'suspended' ? 'Reinstate' : 'Suspend'}</button>}
          <Link className="btn btn-ghost btn-sm" to={`/btm/people?schoolId=${s._id}`}><i className="fa-solid fa-users" /> People</Link>
        </div>
      </div>
      {s.verification?.note && <div className="alert alert-info"><i className="fa-solid fa-comment" /><div><b>{s.status === 'rejected' ? 'Rejected' : 'Verification note'}</b> ({s.verification.byName}, {formatDate(s.verification.at)}): {s.verification.note}</div></div>}
      <div className="cdr-detail-grid">
        <div className="card" style={{ padding: 18 }}>
          <SchoolForm value={fields} onChange={setFields} onSave={save} states={states} trades={trades} documents={s.documents}
            missing={missing} readOnly={!editable} saving={saving} onOpenDoc={openDoc}
            onUpload={async (f, kind) => { try { const r = await cdr.uploadSchoolDoc(id, f, kind); setData(d => d && { ...d, school: { ...d.school, documents: r.documents } }); } catch (err) { toast(errorMessage(err), 'error'); } }}
            onRemoveDoc={async fid => { try { const r = await cdr.removeSchoolDoc(id, fid); setData(d => d && { ...d, school: { ...d.school, documents: r.documents } }); } catch (err) { toast(errorMessage(err), 'error'); } }}
            finalStep={data.canManage && ['draft', 'rejected'].includes(s.status) ? (
              <div className="scan-actions"><button className="btn btn-primary" disabled={missing.length > 0} onClick={submit}><i className="fa-solid fa-paper-plane" /> Submit for verification</button>
                <span className="cell-sub">Someone other than you must verify it.</span></div>
            ) : s.declaration ? <p className="cell-sub">Declaration by {s.declaration.name} on {formatDate(s.declaration.at)}.</p> : null} />
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="card-title" style={{ marginBottom: 8 }}><i className="fa-solid fa-clock-rotate-left" /> History</div>
          <ul className="report-history">{[...s.history].reverse().map((h, i) => (
            <li key={i}><Tag tone={cdr.STATUS_TONE[h.status] || 'gray'}>{cdr.statusLabel(h.status)}</Tag> <span className="cell-sub">{formatDate(h.at)} · {h.by}</span>{h.note && <div>{h.note}</div>}</li>
          ))}</ul>
        </div>
      </div>
      {decision && <DecisionModal school={s} decision={decision} onClose={() => setDecision(null)} onDone={r => { setDecision(null); setData(d => d && { ...d, school: r }); }} />}
    </>
  );
}

function DecisionModal({ school, decision, onClose, onDone }: { school: School; decision: 'verified' | 'rejected' | 'suspend'; onClose: () => void; onDone: (s: School) => void }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const needsNote = decision !== 'verified';
  const title = decision === 'verified' ? `Verify ${school.name}` : decision === 'rejected' ? `Reject ${school.name}` : `${school.status === 'suspended' ? 'Reinstate' : 'Suspend'} ${school.name}`;
  const go = async () => {
    if (needsNote && !note.trim()) { toast('Give a reason', 'error'); return; }
    setBusy(true);
    try {
      const r = decision === 'suspend' ? await cdr.suspendSchool(school._id, note.trim()) : await cdr.verifySchool(school._id, decision, note.trim());
      toast('Saved'); onDone(r.school);
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy} onClick={go}>Confirm</button></>}>
      {decision === 'verified' && <p style={{ marginTop: 0, fontSize: 13 }}>Confirm the school's details and documents have been checked (and the site visited, if required). The school will appear as verified in the registry.</p>}
      {decision === 'rejected' && <p style={{ marginTop: 0, fontSize: 13 }}>The note is shown to the school on its portal link so it can correct and resubmit.</p>}
      <label className="form-label">{needsNote ? 'Reason *' : 'Note (optional)'}</label>
      <textarea className="form-control" value={note} onChange={e => setNote(e.target.value)} maxLength={500} />
    </Modal>
  );
}

// Same rules as the backend's missingForSubmit (services/cdrService.js), for live feedback.
function missingOf(s: SchoolFields): string[] {
  const m: string[] = [];
  if (!s.name) m.push('school name');
  if (!s.ownership) m.push('ownership');
  if (!s.state) m.push('state');
  if (!s.lga) m.push('LGA');
  if (!s.address) m.push('address');
  if (s.workshopCount === '' || s.workshopCount === undefined) m.push('number of workshops');
  if (!s.condition) m.push('condition rating');
  if (!s.traineeCapacity) m.push('trainee capacity');
  if (!s.trades.length) m.push('at least one trade offered');
  if (!s.contact.headName) m.push("head of school's name");
  if (!s.contact.phone && !s.contact.email) m.push('a phone number or email');
  return m;
}
function cleanFields(v: SchoolFields): Partial<SchoolFields> {
  return { ...v, location: v.location && Number.isFinite(v.location.lat) && Number.isFinite(v.location.lng) ? v.location : null };
}
