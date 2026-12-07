import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate, timeAgo } from '../../lib/assets';
import { downloadCertificatePdf } from './certificatePdf';
import type { Certificate, CertStatus } from '../../api/cdr';

// Certificates (spec: eligibility checked → approver assigned → certificate
// generated → QR published). Requests come from a cohort's Certification card;
// a different approver issues them.
const TABS: [CertStatus, string][] = [['requested', 'Awaiting approval'], ['issued', 'Issued'], ['revoked', 'Revoked'], ['rejected', 'Rejected']];

export default function Certificates() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = (TABS.find(([s]) => s === params.get('status'))?.[0]) || 'requested';
  const [q, setQ] = useState('');
  const [data, setData] = useState<Awaited<ReturnType<typeof cdr.listCertificates>> | null>(null);
  const [open, setOpen] = useState<string | null>(() => params.get('open'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => cdr.listCertificates({ status, q }).then(setData).catch(err => toast(errorMessage(err), 'error')), 250);
    return () => clearTimeout(t);
  }, [status, q, version, toast]);
  const setTab = (s: string) => { const p = new URLSearchParams(params); p.set('status', s); setParams(p); };

  return (
    <>
      <div className="tab-bar card" role="tablist" style={{ marginBottom: 12 }}>
        {TABS.map(([s, label]) => (
          <button key={s} role="tab" aria-selected={status === s} className={`tab-btn${status === s ? ' active' : ''}`} onClick={() => setTab(s)}>
            {label}{data?.counts[s] ? <span className={s === 'requested' ? 'nav-badge' : 'cell-sub'} style={{ marginLeft: 6 }}>{data.counts[s]}</span> : null}</button>
        ))}
      </div>
      <div className="filter-bar">
        <div className="search"><i className="fa-solid fa-magnifying-glass" /><input className="form-control" placeholder="Search holder, certificate number or trainee ID…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <a className="btn btn-ghost btn-sm" href={cdr.publicUrl('/verify')} target="_blank" rel="noreferrer"><i className="fa-solid fa-shield-halved" /> Public verification page</a>
      </div>
      {status === 'requested' && <div className="cell-sub" style={{ margin: '-4px 0 10px' }}>Certificates are requested from a cohort (Assessment → cohort → Certification) once trainees are eligible. A Sub-Head, Supervisor or System Admin who did not request them approves.</div>}
      <div className="card table-wrap">
        {data === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>
          : data.certificates.length === 0 ? <div className="empty-state"><div className="empty-title">No {cdr.CERT_LABEL[status].toLowerCase()} certificates</div></div> : (
          <table className="data-table">
            <thead><tr><th>{status === 'requested' ? 'Requested' : 'Number'}</th><th>Holder</th><th>Programme</th><th>School / cohort</th><th>{status === 'requested' ? 'By' : 'Decided'}</th><th>Status</th></tr></thead>
            <tbody>{data.certificates.map(c => (
              <tr key={c._id} className="row-link" onClick={() => setOpen(c._id)}>
                <td className="mono" style={{ fontSize: 11 }}>{c.number || timeAgo(c.createdAt)}</td>
                <td><strong>{c.holderName}</strong><div className="cell-sub mono">{c.personCode}</div></td>
                <td>{c.programmeName}<div className="cell-sub mono">{c.tradeCode}</div></td>
                <td>{c.schoolName}<div className="cell-sub mono">{c.cohortCode}</div></td>
                <td className="cell-sub">{status === 'requested' ? c.requestedBy?.name : <>{c.decidedBy?.name}<div>{formatDate(c.issuedAt || c.decidedBy?.at)}</div></>}</td>
                <td><Tag tone={cdr.STATUS_TONE[c.status] || 'gray'}>{cdr.CERT_LABEL[c.status]}</Tag></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {open && <CertificateModal id={open} onClose={() => setOpen(null)} onChanged={() => setVersion(v => v + 1)} />}
    </>
  );
}

export function CertificateModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<{ certificate: Certificate; canVerify: boolean; me: string } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { cdr.getCertificate(id).then(setD).catch(err => toast(errorMessage(err), 'error')); }, [id, toast]);
  if (!d) return <Modal title="Certificate" onClose={onClose}><div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div></Modal>;
  const c = d.certificate;
  const mine = c.requestedBy?.id === d.me;
  const run = async (fn: () => Promise<Certificate>, msg: string) => {
    setBusy(true);
    try { const next = await fn(); setD({ ...d, certificate: next }); setNote(''); toast(msg); onChanged(); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const pdf = async () => { try { await downloadCertificatePdf(c); } catch (err) { toast(errorMessage(err), 'error'); } };
  const issued = c.status === 'issued' || c.status === 'revoked';
  const steps: [string, boolean, string][] = [
    ['Eligibility checked', true, `${c.requestedBy?.name || ''} · ${formatDate(c.requestedBy?.at)}`],
    ['Approver assigned', c.status !== 'requested', c.decidedBy?.name ? `${c.decidedBy.name} · ${formatDate(c.decidedBy.at)}` : 'Waiting for a Sub-Head, Supervisor or System Admin'],
    ['Certificate generated', issued, c.number || (c.status === 'rejected' ? 'Rejected' : '—')],
    ['QR published', issued, issued ? (c.status === 'revoked' ? 'Verification shows REVOKED' : 'Public verification live') : '—'],
  ];

  return (
    <Modal wide title={<>{c.holderName} <span className="mono cell-sub">{c.number || c.personCode}</span></>} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Close</button>
        {issued && c.verifyRef && <a className="btn btn-ghost" href={cdr.verifyUrl(c.verifyRef)} target="_blank" rel="noreferrer"><i className="fa-solid fa-shield-halved" /> Verification page</a>}
        {c.status === 'issued' && <button className="btn btn-primary" onClick={pdf}><i className="fa-solid fa-file-pdf" /> Download certificate</button>}</>}>
      <div className="row" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}><Tag tone={cdr.STATUS_TONE[c.status] || 'gray'}>{cdr.CERT_LABEL[c.status]}</Tag>
        <span className="cell-sub">{c.programmeName} · {c.schoolName} · <Link to={`/btm/assessment/cohorts/${c.cohortId}`} onClick={onClose}>{c.cohortCode}</Link></span></div>
      <ol className="cert-steps">{steps.map(([label, done, sub], i) => (
        <li key={label} className={done ? 'done' : ''}><span>{done ? <i className="fa-solid fa-check" /> : i + 1}</span><div><strong>{label}</strong><div className="cell-sub">{sub}</div></div></li>
      ))}</ol>
      <div className="cdr-facts">
        <div><span>Trainee ID</span><b className="mono">{c.personCode}</b></div>
        <div><span>Trade</span><b>{c.trade || c.tradeCode}{c.level ? ` · ${c.level}` : ''}</b></div>
        <div><span>Attendance</span><b>{c.attendanceRate == null ? '—' : `${c.attendanceRate}%`}</b></div>
        <div><span>Curriculum</span><b>{c.curriculumVersion ? `v${c.curriculumVersion}` : '—'}</b></div>
        {c.verifyRef && <div><span>Check code</span><b className="mono">{c.verifyRef.slice((c.number || '').length + 1)}</b></div>}
      </div>
      <h3 className="section-h">Competencies certified ({c.competencies.length})</h3>
      <ul className="cdr-simple-list" style={{ padding: '0 0 6px' }}>{c.competencies.map(k => <li key={k.code}><span className="mono">{k.code}</span> {k.title}</li>)}</ul>
      {c.status === 'rejected' && c.decisionNote && <div className="alert alert-warn"><i className="fa-solid fa-circle-xmark" /><div>Rejected: {c.decisionNote}</div></div>}
      {c.status === 'revoked' && <div className="alert alert-warn"><i className="fa-solid fa-ban" /><div>Revoked by {c.revokedBy?.name} on {formatDate(c.revokedBy?.at)}: {c.revokeReason}</div></div>}

      {c.status === 'requested' && d.canVerify && (mine
        ? <div className="cell-sub" style={{ marginTop: 10 }}>You requested this certificate, so another approver must decide it.</div>
        : <div className="report-actions" style={{ marginTop: 12 }}>
          <label className="form-label" htmlFor="cert-note">Approval (eligibility is checked again when you approve)</label>
          <input id="cert-note" className="form-control" placeholder="Note (required to reject)" value={note} onChange={e => setNote(e.target.value)} />
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(() => cdr.decideCertificate(c._id, 'approved', note), 'Certificate issued')}><i className="fa-solid fa-stamp" /> Approve and issue</button>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => cdr.decideCertificate(c._id, 'rejected', note), 'Request rejected')}>Reject</button>
          </div>
        </div>)}
      {c.status === 'issued' && d.canVerify && (
        <details className="cert-revoke"><summary>Revoke this certificate</summary>
          <div className="cell-sub" style={{ margin: '6px 0' }}>The public verification page will show REVOKED from then on. This cannot be undone.</div>
          <input className="form-control" aria-label="Reason for revoking" placeholder="Reason (required)" value={note} onChange={e => setNote(e.target.value)} />
          <button className="btn btn-danger btn-sm" style={{ marginTop: 8 }} disabled={busy || note.trim().length < 5}
            onClick={() => { if (confirm(`Revoke ${c.number}?`)) run(() => cdr.revokeCertificate(c._id, note), 'Certificate revoked'); }}>Revoke</button>
        </details>
      )}
      {c.history?.length > 0 && <>
        <h3 className="section-h">History</h3>
        <ul className="report-history">{[...c.history].reverse().map((h, i) => (
          <li key={i}><Tag tone={cdr.STATUS_TONE[h.status] || 'gray'}>{cdr.CERT_LABEL[h.status as CertStatus] || h.status}</Tag> <span className="cell-sub">{formatDate(h.at)} · {h.by}</span>{h.note && <div>{h.note}</div>}</li>
        ))}</ul>
      </>}
    </Modal>
  );
}

