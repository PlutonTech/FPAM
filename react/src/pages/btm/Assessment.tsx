import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate, timeAgo } from '../../lib/assets';
import type { AmendmentRow, CohortRow, Programme, SchoolRow } from '../../api/cdr';

// Assessment section: cohorts (plan → publish → sessions → results) and the
// queue of result amendments waiting for a supervisor.
export default function Assessment() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'amendments' ? 'amendments' : 'cohorts';
  const [pending, setPending] = useState(0);
  const setTab = (t: string) => { const p = new URLSearchParams(params); if (t === 'cohorts') p.delete('tab'); else p.set('tab', t); setParams(p); };
  return (
    <>
      <div className="tab-bar card" role="tablist" style={{ marginBottom: 12 }}>
        <button role="tab" aria-selected={tab === 'cohorts'} className={`tab-btn${tab === 'cohorts' ? ' active' : ''}`} onClick={() => setTab('cohorts')}><i className="fa-solid fa-people-group" /> Cohorts</button>
        <button role="tab" aria-selected={tab === 'amendments'} className={`tab-btn${tab === 'amendments' ? ' active' : ''}`} onClick={() => setTab('amendments')}>
          <i className="fa-solid fa-pen-to-square" /> Amendments {pending > 0 && <span className="nav-badge">{pending}</span>}</button>
      </div>
      {tab === 'cohorts' ? <Cohorts onPending={setPending} /> : <Amendments onPending={setPending} />}
    </>
  );
}

function Cohorts({ onPending }: { onPending: (n: number) => void }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const low = params.get('low') === '1';
  const [data, setData] = useState<{ cohorts: CohortRow[]; canManage: boolean } | null>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    cdr.listCohorts({ status }).then(r => { setData(r); onPending(r.pendingAmendments); }).catch(err => toast(errorMessage(err), 'error'));
  }, [status, toast, onPending]);
  const setFilter = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p); };
  const rows = (data?.cohorts || []).filter(c => !low || (c.attendanceRate !== null && c.attendanceRate < 80));
  const navigate = useNavigate();

  return (
    <>
      <div className="filter-bar">
        <select className="filter-input" style={{ maxWidth: 180 }} value={status} onChange={e => setFilter('status', e.target.value)} aria-label="Status">
          <option value="">All statuses</option>{['planning', 'published', 'completed', 'cancelled'].map(s => <option key={s} value={s}>{s === 'published' ? 'Running (published)' : cdr.statusLabel(s)}</option>)}</select>
        <label className="check-label"><input type="checkbox" checked={low} onChange={e => setFilter('low', e.target.checked ? '1' : '')} /> Below 80% attendance</label>
        {data?.canManage && <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><i className="fa-solid fa-plus" /> New cohort</button>}
      </div>
      <div className="card table-wrap">
        {data === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>
          : rows.length === 0 ? <div className="empty-state"><div className="empty-title">No cohorts {low || status ? 'match' : 'yet'}</div>
            {!low && !status && <div className="empty-sub">A cohort is a group of trainees taking one programme at one school. Create one, assign a trainer, enrol trainees, schedule sessions, then publish.</div>}</div> : (
          <table className="data-table">
            <thead><tr><th>Cohort</th><th>Programme</th><th>School</th><th>Trainees</th><th>Dates</th><th>Attendance</th><th>Status</th></tr></thead>
            <tbody>{rows.map(c => (
              <tr key={c._id} className="row-link" onClick={() => navigate(`/btm/assessment/cohorts/${c._id}`)}>
                <td><strong>{c.name}</strong><div className="cell-sub mono">{c.code}</div></td>
                <td>{c.programmeName}<div className="cell-sub mono">{c.tradeCode}</div></td>
                <td>{c.schoolName}<div className="cell-sub">{c.state}</div></td>
                <td>{c.trainees}</td>
                <td className="cell-sub">{c.startDate ? formatDate(c.startDate) : '—'} → {c.endDate ? formatDate(c.endDate) : '—'}</td>
                <td><Rate value={c.attendanceRate} />{c.sessionsHeld > 0 && <div className="cell-sub">{c.sessionsHeld} session{c.sessionsHeld === 1 ? '' : 's'}</div>}</td>
                <td><Tag tone={cdr.STATUS_TONE[c.status] || 'gray'}>{c.status === 'published' ? 'Running' : cdr.statusLabel(c.status)}</Tag></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {creating && <NewCohortModal onClose={() => setCreating(false)} onCreated={id => navigate(`/btm/assessment/cohorts/${id}`)} />}
    </>
  );
}

export function Rate({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="cell-sub">—</span>;
  return <strong style={{ color: value < 80 ? 'var(--danger)' : value < 90 ? '#b7791f' : 'var(--success)' }}>{value}%</strong>;
}

function NewCohortModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [schools, setSchools] = useState<SchoolRow[]>([]);
  const [f, setF] = useState({ name: '', programmeId: '', schoolId: '', startDate: '', endDate: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    cdr.listProgrammes().then(r => setProgrammes(r.programmes.filter(p => p.status !== 'retired'))).catch(() => {});
    cdr.listSchools({ status: 'verified' }).then(setSchools).catch(() => {});
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: e.target.value }));
  const prog = programmes.find(p => p._id === f.programmeId);
  const save = async () => {
    setBusy(true);
    try { const r = await cdr.createCohort(f); toast(`Cohort ${r.cohort.code} created`); onCreated(r.cohort._id); }
    catch (err) { toast(errorMessage(err), 'error'); setBusy(false); }
  };
  return (
    <Modal title="New cohort" onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy || !f.name || !f.programmeId || !f.schoolId} onClick={save}>Create</button></>}>
      <div className="form-grid">
        <div className="full"><label className="form-label" htmlFor="nc-name">Cohort name *</label><input id="nc-name" className="form-control" value={f.name} onChange={set('name')} placeholder="e.g. Solar PV Cohort 05" /></div>
        <div className="full"><label className="form-label" htmlFor="nc-prog">Programme *</label>
          <select id="nc-prog" className="form-control" value={f.programmeId} onChange={set('programmeId')}><option value="">Choose…</option>
            {programmes.map(p => <option key={p._id} value={p._id}>{p.name} ({p.tradeCode}){p.status === 'draft' ? ' — draft' : ''}</option>)}</select>
          {prog?.status === 'draft' && <div className="cell-sub">This programme is still a draft; publish it before the cohort can be published.</div>}</div>
        <div className="full"><label className="form-label" htmlFor="nc-school">School *</label>
          <select id="nc-school" className="form-control" value={f.schoolId} onChange={set('schoolId')}><option value="">Choose…</option>
            {schools.map(s => <option key={s._id} value={s._id}>{s.name} · {s.state}</option>)}</select>
          {schools.length === 0 && <div className="cell-sub">No verified schools yet. Verify a school in <Link to="/btm/schools">Schools</Link> first.</div>}</div>
        <div><label className="form-label" htmlFor="nc-start">Start date</label><input id="nc-start" type="date" className="form-control" value={f.startDate} onChange={set('startDate')} /></div>
        <div><label className="form-label" htmlFor="nc-end">End date</label><input id="nc-end" type="date" className="form-control" value={f.endDate} onChange={set('endDate')} /></div>
      </div>
    </Modal>
  );
}

// ── Amendments waiting for a supervisor ─────────────────────────────────────
function Amendments({ onPending }: { onPending: (n: number) => void }) {
  const toast = useToast();
  const [status, setStatus] = useState('pending');
  const [data, setData] = useState<{ amendments: AmendmentRow[]; canVerify: boolean; me: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => {
    cdr.listAmendments(status).then(r => { setData(r); if (status === 'pending') onPending(r.amendments.length); }).catch(err => toast(errorMessage(err), 'error'));
  }, [status, version, toast, onPending]);
  const decide = async (row: AmendmentRow, decision: 'approved' | 'rejected') => {
    try { await cdr.decideAmendment(row.resultId, row.amendment._id, decision, notes[row.amendment._id] || ''); toast(decision === 'approved' ? 'Amendment approved and applied' : 'Amendment rejected'); setVersion(v => v + 1); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  return (
    <>
      <div className="filter-bar">
        <select className="filter-input" style={{ maxWidth: 200 }} value={status} onChange={e => setStatus(e.target.value)} aria-label="Status">
          <option value="pending">Waiting for approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
        <span className="cell-sub">Signed results are locked. A change needs a written reason and a supervisor's approval; the person who asked cannot approve it.</span>
      </div>
      {data === null ? <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>
        : data.amendments.length === 0 ? <div className="card empty-state"><div className="empty-title">Nothing here</div></div> : (
        <div className="cdr-amend-list">{data.amendments.map(row => {
          const a = row.amendment, mine = a.requestedBy?.id === data.me;
          return (
            <div key={a._id} className="card cdr-amend">
              <div className="cdr-amend-head">
                <div><strong>{row.trainee?.name}</strong> <span className="mono cell-sub">{row.trainee?.code}</span>
                  <div className="cell-sub"><span className="mono">{row.competencyCode}</span> · {row.cohort && <Link to={`/btm/assessment/cohorts/${row.cohort._id}/assess`}>{row.cohort.name}</Link>}</div></div>
                <Tag tone={a.status === 'pending' ? 'warn' : a.status === 'approved' ? 'green' : 'red'}>{a.status === 'pending' ? 'Review' : cdr.statusLabel(a.status)}</Tag>
              </div>
              <table className="data-table cdr-amend-table">
                <thead><tr><th>Criterion</th><th>Signed</th><th>Proposed</th></tr></thead>
                <tbody>{row.current.criteria.map((c, i) => {
                  const before = a.status === 'approved' ? null : row.current.scores[i];
                  const changed = before !== null && before !== a.proposed.scores[i];
                  return <tr key={i}><td>{i + 1}. {c}</td><td>{before ?? '—'}{before !== null && ' / 4'}</td><td style={{ fontWeight: changed ? 700 : undefined }}>{a.proposed.scores[i]} / 4</td></tr>;
                })}
                  <tr><td>Outcome</td><td>{a.status === 'approved' ? '—' : cdr.OUTCOME_LABEL[row.current.outcome]}</td><td><strong>{cdr.OUTCOME_LABEL[a.proposed.outcome]}</strong></td></tr>
                </tbody>
              </table>
              <div className="cdr-amend-reason"><span className="cell-sub">Reason from {a.requestedBy?.name} · {timeAgo(a.requestedBy?.at)}</span><div>{a.reason}</div></div>
              {a.status !== 'pending' && <div className="cell-sub">{cdr.statusLabel(a.status)} by {a.decidedBy?.name} · {formatDate(a.decidedBy?.at)}{a.decisionNote ? ` — ${a.decisionNote}` : ''}</div>}
              {a.status === 'pending' && data.canVerify && (mine
                ? <div className="cell-sub">You asked for this amendment, so another supervisor must decide it.</div>
                : <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <input className="form-control" style={{ flex: '1 1 220px' }} placeholder="Note (required to reject)" value={notes[a._id] || ''} onChange={e => setNotes(n => ({ ...n, [a._id]: e.target.value }))} />
                  <button className="btn btn-primary btn-sm" onClick={() => decide(row, 'approved')}><i className="fa-solid fa-check" /> Approve</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => decide(row, 'rejected')}>Reject</button>
                </div>)}
            </div>
          );
        })}</div>
      )}
    </>
  );
}
