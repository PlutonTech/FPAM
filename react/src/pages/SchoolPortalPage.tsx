import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as cdr from '../api/cdr';
import { errorMessage } from '../api/client';
import { Tag } from '../components/Tags';
import SchoolForm, { toFields } from './btm/SchoolForm';
import type { Application, SchoolFields } from '../api/cdr';

// Public portal where a training school applies to join FPAM's Building
// Training & Maintenance registry. No account: the private continue link
// (/school-portal/<token>) is the key. FPAM verifies submissions.
export default function SchoolPortalPage() {
  const { token = '' } = useParams();
  return (
    <div className="privacy-page">
      <div className="privacy-card card portal-card">
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="logo-icon"><i className="fa-solid fa-school" /></div>
          <div><div className="login-title">Training school registration</div>
            <div className="login-sub">Building Training &amp; Maintenance Capacity Development Registry · FPAM</div></div>
        </div>
        {token ? <Application token={token} /> : <Start />}
      </div>
    </div>
  );
}

function Start() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = async () => {
    if (!name.trim()) { setError('Enter the name of your school'); return; }
    setBusy(true); setError('');
    try { const { token } = await cdr.startApplication(name.trim()); navigate(`/school-portal/${token}`, { replace: true, state: { fresh: true } }); }
    catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <>
      <p>Vocational and technical training schools for building trades (electrical, masonry, plumbing, carpentry, welding, solar and others) can apply here to join the national training registry kept by the Federal Public Assets Maintenance Department.</p>
      <p>The form has seven short sections. Your progress is saved as you go, and you'll get a private link to continue later. FPAM will review your application and may visit the school before verifying it.</p>
      <label className="form-label">Name of your school or training centre</label>
      <input className="form-control" value={name} onChange={e => setName(e.target.value)} maxLength={200} onKeyDown={e => { if (e.key === 'Enter') start(); }} />
      {error && <p className="form-error">{error}</p>}
      <div className="scan-actions"><button className="btn btn-primary" disabled={busy} onClick={start}><i className="fa-solid fa-arrow-right" /> Start application</button></div>
    </>
  );
}

function Application({ token }: { token: string }) {
  const [app, setApp] = useState<Application | null>(null);
  const [fields, setFields] = useState<SchoolFields | null>(null);
  const [meta, setMeta] = useState<{ states: string[]; trades: { code: string; name: string }[] }>({ states: [], trades: [] });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [declName, setDeclName] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = window.location.href;

  const load = useCallback(async () => {
    try {
      const [a, m] = await Promise.all([cdr.getApplication(token), cdr.portalMeta()]);
      setApp(a); setFields(toFields(a)); setMeta(m);
    } catch (err) { setError(errorMessage(err)); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const save = async (v: SchoolFields) => {
    if (!app?.editable) return;
    setSaving(true);
    try { const a = await cdr.saveApplication(token, v); setApp(a); } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };
  const submit = async () => {
    if (!fields || !app) return;
    setBusy(true); setError('');
    try { await cdr.saveApplication(token, fields); setApp(await cdr.submitApplication(token, declName.trim())); }
    catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const copy = () => { navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); };

  if (error && !app) return <p className="form-error">{error}</p>;
  if (!app || !fields) return <p><i className="fa-solid fa-spinner fa-spin" /> Loading your application…</p>;

  const statusText: Record<string, string> = {
    draft: 'Not yet submitted', pending: 'Submitted: awaiting FPAM verification', verified: 'Verified: your school is on the registry',
    rejected: 'Not approved: please review the note, update and resubmit', suspended: 'Suspended',
  };
  return (
    <>
      <div className="portal-status">
        <div><Tag tone={cdr.STATUS_TONE[app.status]}>{cdr.statusLabel(app.status)}</Tag> <span>{statusText[app.status]}</span></div>
        {app.code && <div className="cell-sub">Reference <span className="mono">{app.code}</span></div>}
      </div>
      {app.decisionNote && <div className={`alert ${app.status === 'rejected' ? 'alert-warn' : 'alert-info'}`}><i className="fa-solid fa-comment" /><div><b>FPAM's note:</b> {app.decisionNote}</div></div>}
      <div className="portal-link">
        <div><b>Keep this private link</b> to come back to your application and check its status. Anyone with the link can see and edit the draft.</div>
        <div className="row" style={{ flexWrap: 'nowrap', marginTop: 6 }}>
          <input className="form-control mono" readOnly value={link} onFocus={e => e.target.select()} aria-label="Your continue link" />
          <button className="btn btn-secondary btn-sm" onClick={copy}><i className="fa-solid fa-copy" /> {copied ? 'Copied' : 'Copy'}</button>
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      <SchoolForm value={fields} onChange={setFields} onSave={save} states={meta.states} trades={meta.trades}
        documents={app.documents} missing={app.missing} readOnly={!app.editable} saving={saving}
        onUpload={async (f, kind) => { try { setApp(await cdr.uploadApplicationDoc(token, f, kind)); } catch (err) { setError(errorMessage(err)); } }}
        onRemoveDoc={async id => { try { setApp(await cdr.removeApplicationDoc(token, id)); } catch (err) { setError(errorMessage(err)); } }}
        finalStep={app.editable ? (
          <div className="portal-declare">
            <h3>Declaration</h3>
            <label className="check-label portal-agree"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />
              <span>I confirm the information in this application is true and complete, and I am authorised to submit it for the school. I understand FPAM may verify it, including by visiting the school.</span></label>
            <label className="form-label" style={{ marginTop: 10 }}>Your full name</label>
            <input className="form-control" value={declName} onChange={e => setDeclName(e.target.value)} maxLength={120} />
            <div className="scan-actions">
              <button className="btn btn-primary" disabled={busy || !agree || !declName.trim() || app.missing.length > 0} onClick={submit}>
                <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`} /> Submit application</button>
            </div>
          </div>
        ) : app.declaration ? <p className="cell-sub">Submitted by {app.declaration.name} on {new Date(app.declaration.at).toLocaleDateString('en-GB')}.</p> : null} />
    </>
  );
}
