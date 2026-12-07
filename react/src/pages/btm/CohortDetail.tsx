import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate } from '../../lib/assets';
import { Rate } from './Assessment';
import { CertificateModal } from './Certificates';
import type { CohortDetail as Detail, Eligibility, Person } from '../../api/cdr';

// One cohort: the spec's setup flow (create → trainer → trainees → sessions →
// publish), then sessions with attendance and the way into assessment.
const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);   // WAT date

export default function CohortDetail() {
  const { id = '' } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'trainers' | 'trainees' | 'sessions' | 'cancel' | null>(null);
  const load = useCallback(() => cdr.getCohort(id).then(setD).catch(err => setError(errorMessage(err))), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="card empty-state"><div className="empty-title">Could not load the cohort</div><div className="empty-sub">{error}</div></div>;
  if (!d) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;
  const { cohort: c } = d;
  const planning = c.status === 'planning', running = c.status === 'published', locked = c.status === 'completed' || c.status === 'cancelled';
  const can = d.canManage && !locked;
  const steps: [string, boolean][] = [
    ['Create cohort', true], ['Assign trainer', d.trainers.length > 0], ['Enrol trainees', d.trainees.length > 0],
    ['Schedule sessions', d.sessions.length > 0], ['Publish', !planning],
  ];
  const setStatus = async (status: cdr.CohortStatus, note = '') => {
    try { await cdr.setCohortStatus(c._id, status, note); toast(status === 'published' ? 'Cohort published' : status === 'completed' ? 'Cohort completed' : 'Cohort cancelled'); setModal(null); load(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const remove = async (sid: string) => {
    if (!confirm('Remove this session?')) return;
    try { await cdr.removeSession(sid); load(); } catch (err) { toast(errorMessage(err), 'error'); }
  };
  const live = d.sessions.find(s => s.status === 'live');

  return (
    <>
      <div className="card cdr-detail-head">
        <div>
          <div className="cell-sub"><Link to="/btm/assessment">Cohorts</Link> / <span className="mono">{c.code}</span></div>
          <h2 style={{ margin: '4px 0' }}>{c.name}</h2>
          <div className="cell-sub">{d.programme?.name} <span className="mono">{d.programme?.tradeCode}</span>{c.curriculumVersion ? ` · curriculum v${c.curriculumVersion}` : ''} · {d.school?.name}, {c.state}
            {' '}· {c.startDate ? formatDate(c.startDate) : '—'} → {c.endDate ? formatDate(c.endDate) : '—'}</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Tag tone={cdr.STATUS_TONE[c.status] || 'gray'}>{running ? 'Running' : cdr.statusLabel(c.status)}</Tag>
          {!planning && <Link className="btn btn-primary btn-sm" to={`/btm/assessment/cohorts/${c._id}/assess`}><i className="fa-solid fa-clipboard-check" /> Assessment</Link>}
          {d.trainees.length > 0 && <Link className="btn btn-ghost btn-sm" to={`/btm/assessment/cohorts/${c._id}/cards`}><i className="fa-solid fa-qrcode" /> Trainee QR cards</Link>}
          {can && planning && <button className="btn btn-primary btn-sm" onClick={() => setStatus('published')}><i className="fa-solid fa-paper-plane" /> Publish</button>}
          {can && running && <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm('Mark this cohort as completed? Trainees competent in every competency will be marked as completed, and the cohort can no longer change.')) setStatus('completed'); }}>Complete cohort</button>}
          {can && <button className="btn btn-ghost btn-sm" onClick={() => setModal('cancel')}>Cancel cohort</button>}
        </div>
      </div>

      {planning && (
        <ol className="cdr-steps card">{steps.map(([label, done], i) => (
          <li key={label} className={done ? 'done' : ''}><span>{done ? <i className="fa-solid fa-check" /> : i + 1}</span>{label}</li>
        ))}</ol>
      )}
      {planning && d.programme?.status !== 'published' && <div className="alert alert-warn"><i className="fa-solid fa-triangle-exclamation" /><div>The programme is not published yet. Publish it in <Link to="/btm/programmes">Programmes</Link> before publishing the cohort.</div></div>}
      {live && <div className="alert alert-info"><i className="fa-solid fa-tower-broadcast" /><div>A session is live now ({live.date}, {live.start}–{live.end}). <Link to={`/btm/assessment/sessions/${live._id}`}>Open the attendance screen</Link></div></div>}

      <div className="btm-two">
        <div className="card">
          <div className="card-header"><div className="card-title"><i className="fa-solid fa-chalkboard-user" /> Trainers</div>
            {can && <button className="btn btn-ghost btn-sm" onClick={() => setModal('trainers')}>Assign</button>}</div>
          <ul className="cdr-simple-list">{d.trainers.map(t => <li key={t._id}><strong>{t.name}</strong> <span className="mono cell-sub">{t.code}</span></li>)}
            {!d.trainers.length && <li className="cell-sub">No trainer assigned.</li>}</ul>
          <div className="card-header" style={{ borderTop: '1px solid var(--border)' }}><div className="card-title"><i className="fa-solid fa-list-check" /> Competencies assessed</div></div>
          <ul className="cdr-simple-list">{d.competencies.map(x => <li key={x.code}><span className="mono">{x.code}</span> {x.title}</li>)}
            {!d.competencies.length && <li className="cell-sub">The programme's curriculum has no competencies yet.</li>}</ul>
        </div>
        <div className="card">
          <div className="card-header"><div className="card-title"><i className="fa-solid fa-calendar-days" /> Sessions</div>
            {can && <button className="btn btn-ghost btn-sm" onClick={() => setModal('sessions')}><i className="fa-solid fa-plus" /> Schedule</button>}</div>
          <div className="table-wrap">
            {d.sessions.length === 0 ? <div className="cell-sub" style={{ padding: 16 }}>No sessions scheduled.</div> : (
              <table className="data-table">
                <thead><tr><th>Date</th><th>Topic</th><th>Attendance</th><th>Status</th><th /></tr></thead>
                <tbody>{d.sessions.map(s => {
                  const n = s.counts, held = (n.present || 0) + (n.late || 0), denom = held + (n.absent || 0);
                  return (
                    <tr key={s._id}>
                      <td>{formatDate(s.date)}<div className="cell-sub">{s.start}–{s.end}</div></td>
                      <td>{s.topic || '—'}</td>
                      <td className="cell-sub">{s.status === 'scheduled' ? '—' : <>{held} in · {n.absent || 0} absent{n.excused ? ` · ${n.excused} excused` : ''}{s.status === 'closed' && denom > 0 && <> · <Rate value={Math.round((held / denom) * 100)} /></>}</>}</td>
                      <td><Tag tone={cdr.STATUS_TONE[s.status] || 'gray'}>{cdr.statusLabel(s.status)}</Tag></td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {running && s.status !== 'closed' && d.canManage && <Link className="btn btn-sm btn-primary" to={`/btm/assessment/sessions/${s._id}`}>{s.status === 'live' ? 'Continue' : s.date <= today() ? 'Take attendance' : 'Open'}</Link>}
                        {s.status === 'closed' && <Link className="btn btn-sm btn-ghost" to={`/btm/assessment/sessions/${s._id}`}>View</Link>}
                        {can && s.status === 'scheduled' && <button className="btn btn-sm btn-ghost" aria-label="Remove session" onClick={() => remove(s._id)}><i className="fa-solid fa-trash" /></button>}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div className="card table-wrap" style={{ marginTop: 12 }}>
        <div className="card-header"><div className="card-title"><i className="fa-solid fa-user-graduate" /> Trainees ({d.trainees.length})</div>
          {can && <button className="btn btn-ghost btn-sm" onClick={() => setModal('trainees')}>Enrol trainees</button>}</div>
        {d.trainees.length === 0 ? <div className="cell-sub" style={{ padding: 16 }}>No trainees enrolled.</div> : (
          <table className="data-table">
            <thead><tr><th>ID</th><th>Name</th><th>Attendance</th><th>Competencies</th><th>Status</th></tr></thead>
            <tbody>{d.trainees.map(t => (
              <tr key={t._id} className="row-link" onClick={() => navigate(`/btm/people?kind=trainee&open=${t._id}`)}>
                <td className="mono" style={{ fontSize: 11 }}>{t.code}</td>
                <td><strong>{t.name}</strong></td>
                <td><Rate value={t.attendance?.rate} />{t.attendance && <div className="cell-sub">{t.attendance.present + t.attendance.late} of {t.attendance.present + t.attendance.late + t.attendance.absent} sessions{t.attendance.late ? ` · ${t.attendance.late} late` : ''}{t.attendance.excused ? ` · ${t.attendance.excused} excused` : ''}</div>}</td>
                <td>{t.competent} of {d.competencies.length}</td>
                <td><Tag tone={cdr.STATUS_TONE[t.status || ''] || 'gray'}>{cdr.statusLabel(t.status || '')}</Tag></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      {!planning && c.status !== 'cancelled' && d.trainees.length > 0 && <Certification cohortId={c._id} />}

      {c.history?.length > 0 && <div className="card" style={{ marginTop: 12, padding: '4px 16px 12px' }}>
        <h3 className="section-h">History</h3>
        <ul className="report-history">{[...c.history].reverse().map((h, i) => (
          <li key={i}><Tag tone={cdr.STATUS_TONE[h.status] || 'gray'}>{h.status === 'published' ? 'Published' : cdr.statusLabel(h.status)}</Tag> <span className="cell-sub">{formatDate(h.at)} · {h.by}</span>{h.note && <div>{h.note}</div>}</li>
        ))}</ul></div>}

      {modal === 'trainers' && <PickPeople kind="trainer" title="Assign trainers" chosen={c.trainerIds} schoolId={c.schoolId} onClose={() => setModal(null)}
        onSave={async idsOut => { await cdr.updateCohort(c._id, { trainerIds: idsOut }); load(); }} />}
      {modal === 'trainees' && <PickPeople kind="trainee" title="Enrol trainees" chosen={c.traineeIds} schoolId={c.schoolId} onClose={() => setModal(null)}
        onSave={async idsOut => { await cdr.updateCohort(c._id, { traineeIds: idsOut }); load(); }} />}
      {modal === 'sessions' && <ScheduleModal cohortId={c._id} onClose={() => setModal(null)} onSaved={load} />}
      {modal === 'cancel' && <CancelModal onClose={() => setModal(null)} onConfirm={note => setStatus('cancelled', note)} />}
    </>
  );
}

function PickPeople({ kind, title, chosen, schoolId, onClose, onSave }: {
  kind: 'trainer' | 'trainee'; title: string; chosen: string[]; schoolId: string; onClose: () => void; onSave: (ids: string[]) => Promise<void>;
}) {
  const toast = useToast();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set(chosen));
  const [q, setQ] = useState('');
  const [onlySchool, setOnlySchool] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    cdr.listPeople({ kind }).then(setPeople).catch(err => toast(errorMessage(err), 'error'));
  }, [kind, toast]);
  const eligible = (p: Person) => (kind === 'trainer' ? p.status === 'verified' : p.status === 'active') || chosen.includes(p._id);
  const shown = useMemo(() => (people || []).filter(p => eligible(p) && (!onlySchool || p.schoolId === schoolId || sel.has(p._id))
    && (!q || `${p.name} ${p.code}`.toLowerCase().includes(q.toLowerCase()))), [people, onlySchool, schoolId, q, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = (people || []).filter(p => !eligible(p)).length;
  const toggle = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const save = async () => {
    setBusy(true);
    try { await onSave([...sel]); toast('Saved'); onClose(); } catch (err) { toast(errorMessage(err), 'error'); setBusy(false); }
  };
  return (
    <Modal wide title={title} onClose={onClose}
      footer={<><span className="cell-sub" style={{ marginRight: 'auto' }}>{sel.size} selected</span><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy} onClick={save}>Save</button></>}>
      <div className="filter-bar" style={{ marginBottom: 8 }}>
        <div className="search"><i className="fa-solid fa-magnifying-glass" /><input className="form-control" placeholder="Search name or ID…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <label className="check-label"><input type="checkbox" checked={onlySchool} onChange={e => setOnlySchool(e.target.checked)} /> This school only</label>
        {kind === 'trainee' && <button className="btn btn-ghost btn-sm" onClick={() => setSel(s => new Set([...s, ...shown.map(p => p._id)]))}>Select all shown</button>}
      </div>
      {people === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div> : (
        <ul className="cdr-pick">{shown.map(p => (
          <li key={p._id}><label className="check-label"><input type="checkbox" checked={sel.has(p._id)} onChange={() => toggle(p._id)} /> <strong>{p.name}</strong> <span className="mono cell-sub">{p.code}</span> <span className="cell-sub">{p.schoolName}</span></label></li>
        ))}{!shown.length && <li className="cell-sub">Nobody matches.{onlySchool ? ' Untick "This school only" to see everyone.' : ''}</li>}</ul>
      )}
      {hidden > 0 && <div className="cell-sub" style={{ marginTop: 8 }}>{hidden} {kind}{hidden === 1 ? ' is' : 's are'} hidden because only {kind === 'trainer' ? 'verified trainers' : 'active trainees'} can be added.</div>}
    </Modal>
  );
}

function ScheduleModal({ cohortId, onClose, onSaved }: { cohortId: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ date: today(), start: '09:00', end: '13:00', topic: '', lateAfter: 15, weeks: 1 });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: ['lateAfter', 'weeks'].includes(k) ? Number(e.target.value) : e.target.value }));
  const save = async () => {
    setBusy(true);
    try { const r = await cdr.addSessions(cohortId, f); toast(`${r.sessions.length} session${r.sessions.length === 1 ? '' : 's'} scheduled`); onSaved(); onClose(); }
    catch (err) { toast(errorMessage(err), 'error'); setBusy(false); }
  };
  return (
    <Modal title="Schedule sessions" onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy || !f.date} onClick={save}>Schedule</button></>}>
      <div className="form-grid">
        <div><label className="form-label" htmlFor="ss-date">First date *</label><input id="ss-date" type="date" className="form-control" value={f.date} onChange={set('date')} /></div>
        <div><label className="form-label" htmlFor="ss-weeks">Repeat weekly for</label>
          <select id="ss-weeks" className="form-control" value={f.weeks} onChange={set('weeks')}>{[1, 2, 4, 6, 8, 10, 12, 16, 20, 24].map(n => <option key={n} value={n}>{n === 1 ? 'Just this date' : `${n} weeks`}</option>)}</select></div>
        <div><label className="form-label" htmlFor="ss-start">Starts</label><input id="ss-start" type="time" className="form-control" value={f.start} onChange={set('start')} /></div>
        <div><label className="form-label" htmlFor="ss-end">Ends</label><input id="ss-end" type="time" className="form-control" value={f.end} onChange={set('end')} /></div>
        <div className="full"><label className="form-label" htmlFor="ss-topic">Topic</label><input id="ss-topic" className="form-control" value={f.topic} onChange={set('topic')} placeholder="e.g. Safety induction" /></div>
        <div><label className="form-label" htmlFor="ss-late">Late after (minutes)</label><input id="ss-late" type="number" min={0} max={240} className="form-control" value={f.lateAfter} onChange={set('lateAfter')} /></div>
      </div>
      <div className="cell-sub" style={{ marginTop: 8 }}>Times are Nigerian time (WAT). Trainees scanned after the start time plus the late allowance are marked late.</div>
    </Modal>
  );
}

function CancelModal({ onClose, onConfirm }: { onClose: () => void; onConfirm: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <Modal title="Cancel cohort" onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Back</button><button className="btn btn-danger" disabled={!note.trim()} onClick={() => onConfirm(note)}>Cancel cohort</button></>}>
      <label className="form-label" htmlFor="cc-note">Reason *</label>
      <textarea id="cc-note" className="form-control" rows={3} value={note} onChange={e => setNote(e.target.value)} />
      <div className="cell-sub" style={{ marginTop: 6 }}>A cancelled cohort is kept on record but can no longer change.</div>
    </Modal>
  );
}

// Certification: who is eligible, why not, and requesting certificates.
function Certification({ cohortId }: { cohortId: string }) {
  const toast = useToast();
  const [d, setD] = useState<{ trainees: Eligibility[]; minAttendance: number; canManage: boolean } | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => cdr.cohortEligibility(cohortId).then(r => { setD(r); setSel(new Set(r.trainees.filter(t => t.eligible).map(t => t.personId))); }).catch(err => toast(errorMessage(err), 'error')), [cohortId, toast]);
  useEffect(() => { load(); }, [load]);
  if (!d) return null;
  const eligible = d.trainees.filter(t => t.eligible);
  const request = async () => {
    setBusy(true);
    try {
      const r = await cdr.requestCertificates(cohortId, [...sel]);
      toast(`${r.created} certificate${r.created === 1 ? '' : 's'} sent for approval${r.skipped.length ? `; ${r.skipped.length} skipped` : ''}`);
      load();
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="card table-wrap" style={{ marginTop: 12 }}>
      <div className="card-header"><div className="card-title"><i className="fa-solid fa-certificate" /> Certification</div>
        {d.canManage && eligible.length > 0 && <button className="btn btn-primary btn-sm" disabled={busy || !sel.size} onClick={request}><i className="fa-solid fa-paper-plane" /> Request certificates ({sel.size})</button>}</div>
      <div className="cell-sub" style={{ padding: '0 16px 8px' }}>Eligible when signed off Competent in every competency, with no amendment waiting, and attendance of at least {d.minAttendance}% of the cohort's closed sessions.</div>
      <table className="data-table">
        <thead><tr><th style={{ width: 30 }} /><th>Trainee</th><th>Attendance</th><th>Certificate</th></tr></thead>
        <tbody>{d.trainees.map(t => (
          <tr key={t.personId}>
            <td>{t.eligible && d.canManage && <input type="checkbox" aria-label={`Select ${t.name}`} checked={sel.has(t.personId)} onChange={() => setSel(s => { const n = new Set(s); if (n.has(t.personId)) n.delete(t.personId); else n.add(t.personId); return n; })} />}</td>
            <td><strong>{t.name}</strong><div className="cell-sub mono">{t.code}</div></td>
            <td><Rate value={t.attendanceRate} /></td>
            <td>{t.certificate
              ? <button className="link-btn" onClick={() => setOpen(t.certificate!._id)}><Tag tone={cdr.STATUS_TONE[t.certificate.status] || 'gray'}>{cdr.CERT_LABEL[t.certificate.status]}</Tag> {t.certificate.number && <span className="mono">{t.certificate.number}</span>}</button>
              : t.eligible ? <Tag tone="green">Eligible</Tag>
              : <span className="cell-sub">{t.reasons.join('; ')}</span>}</td>
          </tr>
        ))}</tbody>
      </table>
      {open && <CertificateModal id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}
