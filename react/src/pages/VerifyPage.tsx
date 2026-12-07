import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import * as cdr from '../api/cdr';
import { errorMessage, isNetworkError } from '../api/client';
import type { PublicCertificate, PublicPassport } from '../api/cdr';

// Public, no sign-in. Certificate verification (from the QR or typed in) and
// the trainee skills passport. The last result is kept on this device so a
// verifier with no signal still sees it, clearly marked as a saved copy.
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify({ at: new Date().toISOString(), v })); } catch { /* private mode */ } };
const saved = <T,>(k: string): { at: string; v: T } | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const day = (d?: string) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

function Shell({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <div className="privacy-page">
      <div className="privacy-card card verify-card">
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="logo-icon"><i className={`fa-solid ${icon}`} /></div>
          <div><div className="login-title">{title}</div>
            <div className="login-sub">Building Training &amp; Maintenance · Federal Public Assets Maintenance Department</div></div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function VerifyPage() {
  const { ref = '' } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(ref);
  const [state, setState] = useState<{ cert?: PublicCertificate; error?: string; offline?: string } | null>(null);
  useEffect(() => {
    if (!ref) return;
    let live = true;
    const key = `cdr-cert:${ref.toUpperCase()}`;
    cdr.verifyCertificate(ref).then(cert => { if (!live) return; save(key, cert); setState({ cert }); })
      .catch(err => {
        if (!live) return;
        const copy = saved<PublicCertificate>(key);
        if (isNetworkError(err) && copy) setState({ cert: copy.v, offline: copy.at });
        else setState({ error: isNetworkError(err) ? 'No connection, and this certificate has not been checked on this device before.' : errorMessage(err) });
      });
    return () => { live = false; };
  }, [ref]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = input.trim().toUpperCase().replace(/\s+/g, '');
    if (v) { setState(null); navigate(`/verify/${encodeURIComponent(v)}`); }
  };
  const c = state?.cert;
  return (
    <Shell icon="fa-shield-halved" title="Certificate verification">
      {ref && !state && <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Checking…</div>}
      {c && (
        <div className={`verify-result ${c.status}`}>
          <div className="verify-badge"><i className={`fa-solid ${c.status === 'valid' ? 'fa-circle-check' : 'fa-ban'}`} /> {c.status === 'valid' ? 'VERIFIED · VALID' : 'REVOKED'}</div>
          <dl>
            <dt>Certificate</dt><dd className="mono">{c.number}</dd>
            <dt>Holder</dt><dd><strong>{c.holderName}</strong></dd>
            <dt>Trade</dt><dd>{c.programmeName}</dd>
            <dt>Training school</dt><dd>{c.schoolName}</dd>
            <dt>Issued</dt><dd>{day(c.issuedAt)}</dd>
            {c.status === 'revoked' && <><dt>Revoked</dt><dd>{day(c.revokedAt)}</dd></>}
            <dt>Status</dt><dd><strong>{c.status === 'valid' ? 'VALID' : 'REVOKED — this certificate is no longer valid'}</strong></dd>
          </dl>
          {state?.offline && <div className="verify-offline"><i className="fa-solid fa-plane" /> No connection: showing the result saved on this device on {day(state.offline)}. Check again when online for the current status.</div>}
        </div>
      )}
      {state?.error && <div className="alert alert-warn"><i className="fa-solid fa-triangle-exclamation" /><div>{state.error}</div></div>}
      <form onSubmit={submit} style={{ marginTop: 16 }}>
        <label className="form-label" htmlFor="v-ref">{ref ? 'Check another certificate' : 'Certificate number and check code'}</label>
        <div className="row" style={{ gap: 8 }}>
          <input id="v-ref" className="form-control mono" placeholder="e.g. BCTM-26-004829-K7Q2XF" value={input} onChange={e => setInput(e.target.value)} autoCapitalize="characters" />
          <button className="btn btn-primary" type="submit">Verify</button>
        </div>
        <div className="cell-sub" style={{ marginTop: 6 }}>Both are printed beside the QR code on the certificate. Scanning the QR code opens this page directly.</div>
      </form>
    </Shell>
  );
}

export function PassportPage() {
  const { token = '' } = useParams();
  const [state, setState] = useState<{ p?: PublicPassport; error?: string; offline?: string } | null>(null);
  useEffect(() => {
    let live = true;
    const key = `cdr-passport:${token.slice(0, 16)}`;
    cdr.getPassport(token).then(p => { if (!live) return; save(key, p); setState({ p }); })
      .catch(err => {
        if (!live) return;
        const copy = saved<PublicPassport>(key);
        if (isNetworkError(err) && copy) setState({ p: copy.v, offline: copy.at });
        else { try { localStorage.removeItem(key); } catch { /* ignore */ } setState({ error: isNetworkError(err) ? 'No connection, and this passport has not been opened on this device before.' : errorMessage(err) }); }
      });
    return () => { live = false; };
  }, [token]);
  const p = state?.p;
  return (
    <Shell icon="fa-id-card" title="Digital skills passport">
      {!state && <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>}
      {state?.error && <div className="alert alert-warn"><i className="fa-solid fa-triangle-exclamation" /><div>{state.error}</div></div>}
      {p && <>
        <div className="passport-hd">
          <div><div className="passport-name">{p.name}</div><div className="mono cell-sub">Skills passport {p.code}</div></div>
          <div className="passport-count"><b>{p.competenciesVerified}</b><span>competencies verified</span></div>
        </div>
        {state?.offline && <div className="verify-offline"><i className="fa-solid fa-plane" /> Read-only copy saved on this device on {day(state.offline)}. Reconnect for the current record.</div>}
        <h3 className="section-h">Certificates</h3>
        <ul className="passport-list">{p.certificates.map(c => (
          <li key={c.number}>
            <div><strong>{c.programmeName}</strong><div className="cell-sub">{c.schoolName} · issued {day(c.issuedAt)} · <span className="mono">{c.number}</span></div></div>
            {c.status === 'valid'
              ? <a className="verify-chip valid" href={cdr.verifyUrl(c.verifyRef)}><i className="fa-solid fa-circle-check" /> Valid</a>
              : <span className="verify-chip revoked"><i className="fa-solid fa-ban" /> Revoked</span>}
          </li>
        ))}{!p.certificates.length && <li className="cell-sub">No certificates yet.</li>}</ul>
        {p.detail ? <>
          <h3 className="section-h">Verified competencies</h3>
          <ul className="passport-list">{(p.competencies || []).map(c => <li key={c.code}><span><span className="mono cell-sub">{c.code}</span> {c.title}</span></li>)}
            {!(p.competencies || []).length && <li className="cell-sub">None yet.</li>}</ul>
          <h3 className="section-h">Training history</h3>
          <ul className="passport-list">{(p.training || []).map((t, i) => <li key={i}><span><strong>{t.school}</strong>{t.state ? `, ${t.state}` : ''}<div className="cell-sub">{t.programme}{t.year ? ` · ${t.year}` : ''} · {t.status}</div></span></li>)}
            {!(p.training || []).length && <li className="cell-sub">None recorded.</li>}</ul>
        </> : <div className="cell-sub" style={{ marginTop: 12 }}>This passport shows a public summary only. Competency and training details are shown when the holder agrees.</div>}
        <div className="cell-sub" style={{ marginTop: 16 }}>Record as of {day(p.asOf)}. Issued by the Federal Public Assets Maintenance Department. The holder can ask for this link to be withdrawn at any time.</div>
      </>}
    </Shell>
  );
}
