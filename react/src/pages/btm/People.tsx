import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate, timeAgo } from '../../lib/assets';
import type { Person, SchoolRow } from '../../api/cdr';

// Trainer and trainee registers. Contact and ID details are only shown to
// people who manage the registry (the backend leaves them out for others).
const STATUSES = { trainer: ['pending', 'verified', 'suspended'], trainee: ['active', 'completed', 'withdrawn'] } as const;

export default function People() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const kind = params.get('kind') === 'trainee' ? 'trainee' : 'trainer';
  const status = params.get('status') || '';
  const schoolId = params.get('schoolId') || '';
  const expiring = params.get('expiring') || '';
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Person[] | null>(null);
  const [schools, setSchools] = useState<SchoolRow[]>([]);
  const [meta, setMeta] = useState({ states: [] as string[], canManage: false, canVerify: false });
  const [modal, setModal] = useState<'new' | string | null>(() => params.get('open'));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    cdr.summary().then(s => setMeta({ states: s.options.states, canManage: s.canManage, canVerify: s.canVerify })).catch(() => {});
    cdr.listSchools({ status: 'verified' }).then(setSchools).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(() => { cdr.listPeople({ kind, status, schoolId, q, expiring }).then(setRows).catch(err => toast(errorMessage(err), 'error')); }, 250);
    return () => clearTimeout(t);
  }, [kind, status, schoolId, q, expiring, version, toast]);
  const setFilter = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); if (k === 'kind') p.delete('status'); setParams(p); };

  return (
    <>
      <div className="tab-bar card" role="tablist" style={{ marginBottom: 12 }}>
        <button role="tab" aria-selected={kind === 'trainer'} className={`tab-btn${kind === 'trainer' ? ' active' : ''}`} onClick={() => setFilter('kind', '')}><i className="fa-solid fa-chalkboard-user" /> Trainers</button>
        <button role="tab" aria-selected={kind === 'trainee'} className={`tab-btn${kind === 'trainee' ? ' active' : ''}`} onClick={() => setFilter('kind', 'trainee')}><i className="fa-solid fa-user-graduate" /> Trainees</button>
      </div>
      <div className="filter-bar">
        <div className="search"><i className="fa-solid fa-magnifying-glass" /><input className="form-control" placeholder="Search name or ID…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <select className="filter-input" style={{ maxWidth: 170 }} value={status} onChange={e => setFilter('status', e.target.value)} aria-label="Status">
          <option value="">All statuses</option>{STATUSES[kind].map(s => <option key={s} value={s}>{cdr.statusLabel(s)}</option>)}</select>
        <select className="filter-input" style={{ maxWidth: 240 }} value={schoolId} onChange={e => setFilter('schoolId', e.target.value)} aria-label="School">
          <option value="">All schools</option>{schools.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
        {expiring && <button className="btn btn-ghost btn-sm" onClick={() => setFilter('expiring', '')}>Licences expiring soon <i className="fa-solid fa-xmark" /></button>}
        {meta.canManage && <button className="btn btn-primary btn-sm" onClick={() => setModal('new')}><i className="fa-solid fa-plus" /> Register {kind}</button>}
      </div>
      <div className="card table-wrap">
        {rows === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>
          : rows.length === 0 ? <div className="empty-state"><div className="empty-title">No {kind}s match</div></div> : (
          <table className="data-table">
            <thead><tr><th>ID</th><th>Name</th><th>School</th><th>Trades</th>{kind === 'trainer' ? <th>Licence expiry</th> : <th>Enrolled</th>}<th>Status</th><th>Updated</th></tr></thead>
            <tbody>{rows.map(p => {
              const exp = p.licenceExpiry ? new Date(p.licenceExpiry).getTime() : 0;
              return (
                <tr key={p._id} className="row-link" onClick={() => setModal(p._id)}>
                  <td className="mono" style={{ fontSize: 11 }}>{p.code}</td>
                  <td><strong>{p.name}</strong><div className="cell-sub">{p.state}</div></td>
                  <td>{p.schoolName || '—'}</td>
                  <td className="cell-sub">{p.trades.join(', ') || '—'}</td>
                  {kind === 'trainer'
                    ? <td style={{ color: exp && exp < Date.now() + 30 * 86400000 ? 'var(--danger)' : undefined }}>{p.licenceExpiry ? formatDate(p.licenceExpiry) : '—'}</td>
                    : <td>{p.enrolledAt ? formatDate(p.enrolledAt) : '—'}</td>}
                  <td><Tag tone={cdr.STATUS_TONE[p.status] || 'gray'}>{cdr.statusLabel(p.status)}</Tag></td>
                  <td title={formatDate(p.updatedAt)}>{timeAgo(p.updatedAt)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
      {modal && <PersonModal id={modal === 'new' ? null : modal} kind={kind} states={meta.states} schools={schools} canManage={meta.canManage} canVerify={meta.canVerify}
        onClose={() => { setModal(null); if (params.get('open')) { const p = new URLSearchParams(params); p.delete('open'); setParams(p, { replace: true }); } }} onSaved={() => setVersion(v => v + 1)} />}
    </>
  );
}

function PersonModal({ id, kind, states, schools, canManage, canVerify, onClose, onSaved }: {
  id: string | null; kind: 'trainer' | 'trainee'; states: string[]; schools: SchoolRow[]; canManage: boolean; canVerify: boolean; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [person, setPerson] = useState<Person | null>(null);
  const [trades, setTrades] = useState<{ code: string; name: string }[]>([]);
  const [f, setF] = useState({ name: '', gender: '', phone: '', email: '', idNumber: '', state: '', schoolId: '', trades: [] as string[], licenceNumber: '', licenceExpiry: '', enrolledAt: '', status: kind === 'trainee' ? 'active' : 'pending' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [progress, setProgress] = useState<Awaited<ReturnType<typeof cdr.personProgress>> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const k = person?.kind || kind;
  const day = (d?: string) => (d ? d.slice(0, 10) : '');

  const fill = useCallback((p: Person) => {
    setPerson(p);
    setF({ name: p.name, gender: p.gender || '', phone: p.phone || '', email: p.email || '', idNumber: p.idNumber || '', state: p.state, schoolId: p.schoolId || '',
      trades: p.trades, licenceNumber: p.licenceNumber || '', licenceExpiry: day(p.licenceExpiry), enrolledAt: day(p.enrolledAt), status: p.status });
  }, []);
  useEffect(() => {
    if (id) {
      cdr.getPerson(id).then(r => fill(r.person)).catch(err => toast(errorMessage(err), 'error'));
      cdr.personProgress(id).then(setProgress).catch(() => {});
    }
    cdr.listProgrammes().then(r => setTrades(r.programmes.filter(p => p.status !== 'retired').map(p => ({ code: p.tradeCode, name: p.name })))).catch(() => {});
  }, [id, fill, toast]);
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [key]: e.target.value }));

  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...f };
      if (k === 'trainer') { delete body.status; delete body.enrolledAt; } else { delete body.licenceNumber; delete body.licenceExpiry; }
      if (person) fill((await cdr.updatePerson(person._id, body)).person);
      else { const r = await cdr.createPerson({ ...body, kind, consent }); fill(r.person); }
      toast('Saved'); onSaved();
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const verify = async (status: 'verified' | 'suspended') => {
    if (!person) return;
    try { fill((await cdr.verifyTrainer(person._id, status, verifyNote)).person); setVerifyNote(''); toast(status === 'verified' ? 'Trainer verified' : 'Trainer suspended'); onSaved(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const upload = async (file?: File) => {
    if (!file || !person) return;
    try { const r = await cdr.uploadEvidence(person._id, file, k === 'trainer' ? 'licence' : 'id'); setPerson({ ...person, evidence: r.evidence }); toast('File added'); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const open = async (fileId: string) => { if (person) try { window.open(await cdr.evidenceUrl(person._id, fileId), '_blank', 'noopener'); } catch (err) { toast(errorMessage(err), 'error'); } };

  const ro = !canManage;
  return (
    <Modal wide title={person ? <>{person.name} <span className="mono cell-sub">{person.code}</span></> : `Register ${kind}`} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Close</button>{canManage && <button className="btn btn-primary" disabled={busy || (!person && k === 'trainee' && !consent)} onClick={save}>{person ? 'Save' : 'Register'}</button>}</>}>
      {person && <div className="row" style={{ marginBottom: 10 }}><Tag tone={cdr.STATUS_TONE[person.status] || 'gray'}>{cdr.statusLabel(person.status)}</Tag>
        {person.consent?.given && <span className="cell-sub">Consent recorded {formatDate(person.consent.at)}{person.consent.by ? ` by ${person.consent.by}` : ''}</span>}</div>}
      <fieldset className="plain-fieldset" disabled={ro}>
        <div className="form-grid">
          <div><label className="form-label">Full name *</label><input className="form-control" value={f.name} onChange={set('name')} /></div>
          <div><label className="form-label">State *</label><select className="form-control" value={f.state} onChange={set('state')}><option value="">Choose…</option>{states.map(s => <option key={s}>{s}</option>)}</select></div>
          <div><label className="form-label">School</label><select className="form-control" value={f.schoolId} onChange={set('schoolId')}><option value="">None</option>{schools.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}</select></div>
          <div><label className="form-label">Gender</label><select className="form-control" value={f.gender} onChange={set('gender')}><option value="">—</option>{['Female', 'Male', 'Prefer not to say'].map(g => <option key={g}>{g}</option>)}</select></div>
          {canManage && <>
            <div><label className="form-label">Phone</label><input className="form-control" value={f.phone} onChange={set('phone')} /></div>
            <div><label className="form-label">Email</label><input className="form-control" value={f.email} onChange={set('email')} /></div>
            <div><label className="form-label">ID number (NIN)</label><input className="form-control" value={f.idNumber} onChange={set('idNumber')} /><div className="cell-sub">Staff only; never shown publicly.</div></div>
          </>}
          {k === 'trainer' ? <>
            <div><label className="form-label">Licence number</label><input className="form-control" value={f.licenceNumber} onChange={set('licenceNumber')} /></div>
            <div><label className="form-label">Licence expiry</label><input className="form-control" type="date" value={f.licenceExpiry} onChange={set('licenceExpiry')} /></div>
          </> : <>
            <div><label className="form-label">Enrolled on</label><input className="form-control" type="date" value={f.enrolledAt} onChange={set('enrolledAt')} /></div>
            {person && <div><label className="form-label">Status</label><select className="form-control" value={f.status} onChange={set('status')}>{STATUSES.trainee.map(s => <option key={s} value={s}>{cdr.statusLabel(s)}</option>)}</select></div>}
          </>}
          <div className="full"><label className="form-label">Trades</label>
            <div className="sf-trades">{trades.map(t => (
              <label key={t.code} className="check-label"><input type="checkbox" checked={f.trades.includes(t.code)} onChange={e => setF(p => ({ ...p, trades: e.target.checked ? [...p.trades, t.code] : p.trades.filter(x => x !== t.code) }))} /> {t.name} <span className="cell-sub mono">{t.code}</span></label>
            ))}</div></div>
        </div>
      </fieldset>
      {!person && k === 'trainee' && canManage && (
        <label className="check-label portal-agree" style={{ marginTop: 12 }}><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
          <span>The trainee has been told what personal data FPAM holds and why (privacy notice), and has agreed to it being recorded in the registry (Nigeria Data Protection Act 2023).</span></label>
      )}
      {person && progress && (progress.cohorts.length > 0 || k === 'trainee') && <>
        <h3 className="section-h">Training</h3>
        {k === 'trainee' && <div className="person-progress">
          <div><span>Attendance</span><b>{progress.attendance?.rate == null ? '—' : `${progress.attendance.rate}%`}</b>
            {progress.attendance && <small>{progress.attendance.present + progress.attendance.late} of {progress.attendance.present + progress.attendance.late + progress.attendance.absent} sessions</small>}</div>
          <div><span>Competencies</span><b>{progress.competencies?.competent ?? 0} of {progress.competencies?.total ?? 0}</b><small>signed competent</small></div>
          <div><span>Cohorts</span><b>{progress.cohorts.length}</b></div>
        </div>}
        <ul className="cdr-simple-list">{progress.cohorts.map(c => (
          <li key={c._id}><Link to={`/btm/assessment/cohorts/${c._id}`}>{c.name}</Link> <span className="mono cell-sub">{c.code}</span> <Tag tone={cdr.STATUS_TONE[c.status] || 'gray'}>{c.status === 'published' ? 'Running' : cdr.statusLabel(c.status)}</Tag>
            <span className="cell-sub"> {c.programmeName} · {c.schoolName}</span></li>
        ))}{!progress.cohorts.length && <li className="cell-sub">Not in any cohort yet.</li>}</ul>
      </>}
      {person && k === 'trainee' && canManage && <PassportPanel personId={person._id} consent={!!person.consent?.given} />}
      {person && canManage && <>
        <h3 className="section-h">{k === 'trainer' ? 'Licence and evidence' : 'Documents'}</h3>
        <ul className="sf-docs">{(person.evidence || []).map(d => (
          <li key={d.fileId}><i className="fa-solid fa-file" /><button type="button" className="link-btn" onClick={() => open(d.fileId)}>{d.name}</button><span className="cell-sub">{formatDate(d.at)}</span></li>
        ))}{!(person.evidence || []).length && <li className="cell-sub">No files yet.</li>}</ul>
        <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}><i className="fa-solid fa-upload" /> Add file</button>
        <input ref={fileRef} type="file" hidden accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      </>}
      {person && k === 'trainer' && canVerify && (
        <div className="report-actions" style={{ marginTop: 14 }}>
          <label className="form-label">Verification (not by the person who registered this trainer)</label>
          <input className="form-control" value={verifyNote} onChange={e => setVerifyNote(e.target.value)} placeholder="Note (required to suspend)" />
          <div className="row" style={{ marginTop: 8 }}>
            {person.status !== 'verified' && <button className="btn btn-primary btn-sm" onClick={() => verify('verified')}><i className="fa-solid fa-circle-check" /> Verify trainer</button>}
            {person.status !== 'suspended' && <button className="btn btn-ghost btn-sm" onClick={() => verify('suspended')}>Suspend</button>}
          </div>
        </div>
      )}
      {person?.history && person.history.length > 0 && <>
        <h3 className="section-h">History</h3>
        <ul className="report-history">{[...person.history].reverse().map((h, i) => (
          <li key={i}><Tag tone={cdr.STATUS_TONE[h.status] || 'gray'}>{cdr.statusLabel(h.status)}</Tag> <span className="cell-sub">{formatDate(h.at)} · {h.by}</span>{h.note && <div>{h.note}</div>}</li>
        ))}</ul>
      </>}
    </Modal>
  );
}

// Skills passport share link: a public summary employers can open. The link is
// shown once when created (only a fingerprint is stored); making a new one or
// withdrawing it stops the old link working.
function PassportPanel({ personId, consent }: { personId: string; consent: boolean }) {
  const toast = useToast();
  const [st, setSt] = useState<cdr.PassportStatus | null>(null);
  const [link, setLink] = useState('');
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { cdr.passportStatus(personId).then(setSt).catch(() => {}); }, [personId]);
  useEffect(() => {
    if (!link) { setQr(''); return; }
    import('qrcode').then(({ default: Q }) => Q.toDataURL(link, { margin: 1, width: 220 })).then(setQr).catch(() => {});
  }, [link]);
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); } };
  const create = () => {
    if (st?.active && !confirm('Make a new link? The current link will stop working.')) return;
    run(async () => { const r = await cdr.createPassportLink(personId); setSt(r.passport); setLink(cdr.passportUrl(r.token)); toast('Passport link created'); });
  };
  const revoke = () => { if (confirm('Withdraw the passport link? Anyone holding it will no longer see the passport.')) run(async () => { setSt(await cdr.revokePassportLink(personId)); setLink(''); toast('Link withdrawn'); }); };
  const detail = (on: boolean) => run(async () => { setSt(await cdr.setPassportDetail(personId, on)); });
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast('Copy failed: select the link and copy it', 'error'); } };
  if (!st) return null;
  return (
    <>
      <h3 className="section-h">Digital skills passport</h3>
      <div className="passport-panel">
        <div className="cell-sub">{st.active ? <>Link active since {formatDate(st.createdAt)}{st.createdBy ? ` (made by ${st.createdBy})` : ''}.</>
          : st.revokedAt ? <>Link withdrawn {formatDate(st.revokedAt)} by {st.revokedBy}.</> : 'No passport link yet.'}{' '}
          The passport shows the trainee's name, certificates and the number of verified competencies.</div>
        <label className="check-label portal-agree" style={{ margin: '8px 0' }}>
          <input type="checkbox" checked={st.detail} disabled={busy} onChange={e => detail(e.target.checked)} />
          <span>The trainee agrees to also show their competency list and training history (schools and years) on the passport.{st.detailConsent ? <span className="cell-sub"> Recorded {formatDate(st.detailConsent.at)} by {st.detailConsent.by}.</span> : null}</span>
        </label>
        {link && <div className="portal-link">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            {qr && <img src={qr} alt="QR code for the passport link" width={110} height={110} />}
            <div style={{ flex: '1 1 220px', minWidth: 0 }}><strong>Copy this link now.</strong> For privacy it is not stored and cannot be shown again; make a new link if it is lost.
              <div className="mono" style={{ wordBreak: 'break-all', margin: '6px 0', fontSize: 12 }}>{link}</div>
              <button className="btn btn-ghost btn-sm" onClick={copy}><i className="fa-solid fa-copy" /> Copy</button></div>
          </div>
        </div>}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-ghost btn-sm" disabled={busy || !consent} onClick={create}><i className="fa-solid fa-link" /> {st.active ? 'Make a new link' : 'Create passport link'}</button>
          {st.active && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={revoke}>Withdraw link</button>}
        </div>
      </div>
    </>
  );
}
