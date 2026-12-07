import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate } from '../../lib/assets';
import type { Competency, PersonLite, Result } from '../../api/cdr';

// Assessment & competency result (spec screen): candidates on the left, the
// selected competency's criteria scored 0–4 with evidence, then assessor
// sign-off. Signed results are locked; changes go through an amendment.
type Data = Awaited<ReturnType<typeof cdr.getAssessment>>;
type CandidateState = 'Open' | 'Draft' | 'Signed' | 'Review';
const stateOf = (r?: Result): CandidateState => !r ? 'Open' : r.amendments.some(a => a.status === 'pending') ? 'Review' : r.status === 'signed' ? 'Signed' : 'Draft';
const TONE: Record<CandidateState, 'gray' | 'blue' | 'green' | 'warn'> = { Open: 'gray', Draft: 'blue', Signed: 'green', Review: 'warn' };
// Suggested outcome: at least 75% overall and no criterion below 2 of 4.
const suggest = (scores: (number | null)[]) => {
  if (scores.some(s => s === null)) return '';
  const total = (scores as number[]).reduce((a, b) => a + b, 0);
  return total / (scores.length * 4) >= 0.75 && (scores as number[]).every(s => s >= 2) ? 'competent' : 'not_yet_competent';
};

export default function AssessCohort() {
  const { id = '' } = useParams();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => cdr.getAssessment(id).then(setD).catch(err => setError(errorMessage(err))), [id]);
  useEffect(() => { load(); }, [load]);

  const comp = params.get('c') || d?.competencies[0]?.code || '';
  const personId = params.get('p') || d?.trainees[0]?._id || '';
  const pick = (k: 'c' | 'p', v: string) => { const p = new URLSearchParams(params); p.set(k, v); setParams(p, { replace: true }); };
  const results = useMemo(() => Object.fromEntries((d?.results || []).map(r => [`${r.personId}|${r.competencyCode}`, r])), [d]);
  const replace = (r: Result) => setD(prev => prev && { ...prev, results: [...prev.results.filter(x => x._id !== r._id), r] });

  if (error) return <div className="card empty-state"><div className="empty-title">Could not load the assessment</div><div className="empty-sub">{error}</div></div>;
  if (!d) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;
  const competency = d.competencies.find(c => c.code === comp);
  const person = d.trainees.find(t => t._id === personId);
  const result = results[`${personId}|${comp}`];
  const open = d.cohort.status === 'published';

  return (
    <>
      <div className="card cdr-detail-head">
        <div>
          <div className="cell-sub"><Link to="/btm/assessment">Cohorts</Link> / <Link to={`/btm/assessment/cohorts/${d.cohort._id}`}>{d.cohort.name}</Link> / Assessment</div>
          <h2 style={{ margin: '4px 0' }}>Assessment &amp; competency results</h2>
          <div className="cell-sub">{d.trainees.length} candidates · {d.competencies.length} competencies{!open && ` · cohort ${d.cohort.status}: results are read-only`}</div>
        </div>
        <div style={{ minWidth: 260 }}>
          <label className="form-label" htmlFor="as-comp">Competency</label>
          <select id="as-comp" className="form-control" value={comp} onChange={e => pick('c', e.target.value)}>
            {d.competencies.map(c => <option key={c.code} value={c.code}>{c.code} · {c.title}</option>)}</select>
        </div>
      </div>
      {!d.competencies.length ? <div className="card empty-state"><div className="empty-title">No competencies to assess</div><div className="empty-sub">Add competencies to the programme curriculum.</div></div> : (
        <div className="assess-grid">
          <div className="card">
            <div className="card-header"><div className="card-title">Candidates</div></div>
            <ul className="assess-candidates">{d.trainees.map(t => {
              const st = stateOf(results[`${t._id}|${comp}`]);
              return (
                <li key={t._id}><button className={t._id === personId ? 'active' : ''} onClick={() => pick('p', t._id)}>
                  <span><strong>{t.name}</strong><span className="mono cell-sub">{t.code}</span></span><Tag tone={TONE[st]}>{st}</Tag></button></li>
              );
            })}</ul>
          </div>
          {competency && person && (
            <ResultPanel key={`${personId}|${comp}`} cohortId={d.cohort._id} competency={competency} person={person} result={result} open={open}
              canManage={d.canManage} canVerify={d.canVerify} me={d.me} onChange={replace} onError={msg => toast(msg, 'error')} />
          )}
        </div>
      )}
    </>
  );
}

function ResultPanel({ cohortId, competency, person, result, open, canManage, canVerify, me, onChange, onError }: {
  cohortId: string; competency: Competency; person: PersonLite; result?: Result; open: boolean; canManage: boolean; canVerify: boolean; me: string;
  onChange: (r: Result) => void; onError: (m: string) => void;
}) {
  const toast = useToast();
  const n = result?.criteria.length || competency.criteria.length;
  const [scores, setScores] = useState<(number | null)[]>(() => result?.criteria.map(c => c.score) || Array(n).fill(null));
  const [outcome, setOutcome] = useState(result?.outcome || '');
  const [notes, setNotes] = useState(result?.notes || '');
  const [busy, setBusy] = useState(false);
  const [amending, setAmending] = useState(false);
  const [reason, setReason] = useState('');
  const [decisionNote, setDecisionNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const signed = result?.status === 'signed';
  const pending = result?.amendments.find(a => a.status === 'pending');
  const editable = canManage && open && (!signed || amending);
  const criteria = result?.criteria.map(c => c.text) || competency.criteria;
  const total = scores.reduce<number>((a, b) => a + (b ?? 0), 0);
  const sug = suggest(scores);
  const dirty = !!result && (outcome !== result.outcome || notes !== result.notes || scores.some((s, i) => s !== result.criteria[i]?.score));

  // A draft result is created the first time the assessor touches the form.
  const ensure = async () => result || cdr.openResult(cohortId, person._id, competency.code).then(r => { onChange(r); return r; });
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (err) { onError(errorMessage(err)); } finally { setBusy(false); } };
  const saveDraft = () => run(async () => { const r = await ensure(); onChange(await cdr.saveResult(r._id, { scores, outcome, notes })); toast('Draft saved'); });
  const sign = () => {
    if (!confirm(`Sign off ${person.name} as ${cdr.OUTCOME_LABEL[outcome]} on ${competency.code}? The result is locked after sign-off; any change needs a reason and a supervisor's approval.`)) return;
    run(async () => { const r = await ensure(); await cdr.saveResult(r._id, { scores, outcome, notes }); onChange(await cdr.signResult(r._id)); toast('Signed off'); });
  };
  const upload = (file?: File) => file && run(async () => { const r = await ensure(); onChange(await cdr.uploadResultEvidence(r._id, file)); toast('Evidence added'); });
  const openFile = async (fileId: string) => { if (result) try { window.open(await cdr.resultEvidenceUrl(result._id, fileId), '_blank', 'noopener'); } catch (err) { onError(errorMessage(err)); } };
  const removeFile = (fileId: string) => result && run(async () => { onChange(await cdr.removeResultEvidence(result._id, fileId)); });
  const requestAmend = () => run(async () => {
    if (!result) return;
    onChange(await cdr.requestAmendment(result._id, { reason, scores: scores as number[], outcome, notes }));
    setAmending(false); setReason(''); toast('Amendment sent for supervisor approval');
  });
  const decide = (decision: 'approved' | 'rejected') => result && pending && run(async () => {
    const r = await cdr.decideAmendment(result._id, pending._id, decision, decisionNote);
    onChange(r); setScores(r.criteria.map(c => c.score)); setOutcome(r.outcome); setNotes(r.notes); setDecisionNote('');
    toast(decision === 'approved' ? 'Amendment approved' : 'Amendment rejected');
  });
  const cancelAmend = () => { setAmending(false); setReason(''); if (result) { setScores(result.criteria.map(c => c.score)); setOutcome(result.outcome); setNotes(result.notes); } };

  return (
    <div className="card assess-panel">
      <div className="card-header">
        <div><div className="card-title"><span className="mono">{competency.code}</span> {competency.title}</div>
          <div className="cell-sub">{person.name} · <span className="mono">{person.code}</span></div></div>
        <Tag tone={TONE[stateOf(result)]}>{stateOf(result)}</Tag>
      </div>
      <div style={{ padding: '0 16px 16px' }}>
        {competency.assessment && <div className="cell-sub" style={{ marginBottom: 8 }}>Method: {competency.assessment}{competency.hse ? ` · HSE: ${competency.hse}` : ''}</div>}
        <ol className="assess-criteria">{criteria.map((text, i) => (
          <li key={i}>
            <span>{text}</span>
            <div className="score-btns" role="radiogroup" aria-label={`Score for criterion ${i + 1}`}>
              {[0, 1, 2, 3, 4].map(v => (
                <button key={v} type="button" role="radio" aria-checked={scores[i] === v} disabled={!editable} className={scores[i] === v ? 'on' : ''}
                  onClick={() => setScores(s => s.map((x, j) => (j === i ? v : x)))}>{v}</button>
              ))}
              <span className="cell-sub">/ 4</span>
            </div>
          </li>
        ))}</ol>
        <div className="assess-total"><span>Total <strong>{total} / {criteria.length * 4}</strong></span>
          {sug && <span className="cell-sub">Suggested: {cdr.OUTCOME_LABEL[sug]} (≥75% and no criterion below 2)</span>}</div>

        <fieldset className="plain-fieldset" disabled={!editable}>
          <div className="assess-outcome" role="radiogroup" aria-label="Outcome">
            {(['competent', 'not_yet_competent'] as const).map(o => (
              <label key={o} className={`check-label${outcome === o ? ' on' : ''}`}><input type="radio" name="outcome" checked={outcome === o} onChange={() => setOutcome(o)} /> {cdr.OUTCOME_LABEL[o]}</label>
            ))}
          </div>
          <label className="form-label" htmlFor="as-notes">Assessor notes</label>
          <textarea id="as-notes" className="form-control" rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="What was observed, oral questions asked…" />
        </fieldset>

        <h3 className="section-h">Evidence</h3>
        <ul className="sf-docs">{(result?.evidence || []).map(f => (
          <li key={f.fileId}><i className="fa-solid fa-file" /><button type="button" className="link-btn" onClick={() => openFile(f.fileId)}>{f.name}</button>
            {!signed && canManage && open && <button type="button" className="link-btn" aria-label={`Remove ${f.name}`} onClick={() => removeFile(f.fileId)}><i className="fa-solid fa-xmark" /></button>}</li>
        ))}{!(result?.evidence || []).length && <li className="cell-sub">No evidence yet (photos, test records).</li>}</ul>
        {canManage && open && !signed && <>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => fileRef.current?.click()}><i className="fa-solid fa-upload" /> Add evidence</button>
          <input ref={fileRef} type="file" hidden accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp" onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        </>}

        <h3 className="section-h">Assessor sign-off</h3>
        {signed ? (
          <div className="assess-signed"><i className="fa-solid fa-lock" /> <strong>{cdr.OUTCOME_LABEL[result!.outcome]}</strong> · signed by {result!.signedBy?.name} · {formatDate(result!.signedBy?.at)}{' '}
            {result!.signedBy?.at && new Date(result!.signedBy.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' })} WAT
            <div className="cell-sub">Outcome locked after sign-off; an amendment needs a reason and supervisor approval.</div></div>
        ) : canManage && open ? (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-ghost btn-sm" disabled={busy || (!!result && !dirty)} onClick={saveDraft}>Save draft</button>
            <button className="btn btn-primary btn-sm" disabled={busy || scores.some(s => s === null) || !outcome} onClick={sign}><i className="fa-solid fa-signature" /> Sign off</button>
            {(scores.some(s => s === null) || !outcome) && <span className="cell-sub">Score every criterion and choose an outcome to sign off.</span>}
          </div>
        ) : <div className="cell-sub">Not signed off.</div>}

        {pending && (
          <div className="assess-amend">
            <div><Tag tone="warn">Amendment waiting for approval</Tag> <span className="cell-sub">from {pending.requestedBy?.name} · {formatDate(pending.requestedBy?.at)}</span></div>
            <div style={{ margin: '6px 0' }}>{pending.reason}</div>
            <div className="cell-sub">Proposed scores {pending.proposed.scores.join(', ')} → {cdr.OUTCOME_LABEL[pending.proposed.outcome]}</div>
            {canVerify && (pending.requestedBy?.id === me ? <div className="cell-sub">You asked for this change, so another supervisor must decide it.</div> : (
              <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                <input className="form-control" style={{ flex: '1 1 200px' }} placeholder="Note (required to reject)" value={decisionNote} onChange={e => setDecisionNote(e.target.value)} />
                <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => decide('approved')}>Approve</button>
                <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => decide('rejected')}>Reject</button>
              </div>))}
          </div>
        )}
        {signed && !pending && canManage && open && !amending && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setAmending(true)}><i className="fa-solid fa-pen" /> Request amendment</button>}
        {amending && (
          <div className="assess-amend">
            <div className="cell-sub">Change the scores or outcome above, then explain why. A supervisor other than you approves it.</div>
            <label className="form-label" htmlFor="as-reason">Reason *</label>
            <textarea id="as-reason" className="form-control" rows={2} value={reason} onChange={e => setReason(e.target.value)} />
            <div className="row" style={{ gap: 8, marginTop: 8 }}>
              <button className="btn btn-primary btn-sm" disabled={busy || reason.trim().length < 10 || !dirty} onClick={requestAmend}>Send for approval</button>
              <button className="btn btn-ghost btn-sm" onClick={cancelAmend}>Cancel</button>
            </div>
          </div>
        )}
        {result?.amendments.filter(a => a.status !== 'pending').map(a => (
          <div key={a._id} className="cell-sub" style={{ marginTop: 6 }}>Amendment {a.status} by {a.decidedBy?.name} ({formatDate(a.decidedBy?.at)}): {a.reason}{a.decisionNote ? ` — ${a.decisionNote}` : ''}</div>
        ))}
      </div>
    </div>
  );
}
