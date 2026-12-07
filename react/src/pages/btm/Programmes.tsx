import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate } from '../../lib/assets';
import type { Competency, Programme } from '../../api/cdr';

// Programme & trade registry (master-detail, versioned curricula, trade codes
// that never change) and the competency framework.
export default function Programmes() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'competencies' ? 'competencies' : 'programmes';
  const [canManage, setCanManage] = useState(false);
  useEffect(() => { cdr.summary().then(s => setCanManage(s.canManage)).catch(() => {}); }, []);
  return (
    <>
      <div className="tab-bar card" role="tablist" style={{ marginBottom: 12 }}>
        <button role="tab" aria-selected={tab === 'programmes'} className={`tab-btn${tab === 'programmes' ? ' active' : ''}`} onClick={() => setParams({})}><i className="fa-solid fa-book-open" /> Programmes &amp; trades</button>
        <button role="tab" aria-selected={tab === 'competencies'} className={`tab-btn${tab === 'competencies' ? ' active' : ''}`} onClick={() => setParams({ tab: 'competencies' })}><i className="fa-solid fa-list-check" /> Competency framework</button>
      </div>
      {tab === 'programmes' ? <ProgrammeRegistry canManage={canManage} /> : <CompetencyCatalogue canManage={canManage} />}
    </>
  );
}

function ProgrammeRegistry({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const [list, setList] = useState<Programme[] | null>(null);
  const [starters, setStarters] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ programme: Programme; competencies: Competency[] } | null>(null);
  const [modal, setModal] = useState<'new' | 'edit' | 'curriculum' | null>(null);

  const load = useCallback(async () => {
    try { const r = await cdr.listProgrammes(); setList(r.programmes); setStarters(r.starters); if (!sel && r.programmes[0]) setSel(r.programmes[0]._id); }
    catch (err) { toast(errorMessage(err), 'error'); }
  }, [sel, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (sel) cdr.getProgramme(sel).then(setDetail).catch(() => setDetail(null)); }, [sel, list]);

  const missingStarters = starters.filter(c => !(list || []).some(p => p.tradeCode === c));
  const addStarters = async () => { try { const r = await cdr.addStarterProgrammes(); toast(`${r.added} starter trades added as drafts`); load(); } catch (err) { toast(errorMessage(err), 'error'); } };
  const setStatus = async (status: Programme['status']) => {
    if (!detail) return;
    try { await cdr.setProgrammeStatus(detail.programme._id, status); toast(`Programme ${status}`); load(); } catch (err) { toast(errorMessage(err), 'error'); }
  };
  const p = detail?.programme;
  const current = p?.curriculum[p.curriculum.length - 1];

  return (
    <div className="cdr-md">
      <div className="card cdr-md-list">
        <div className="cdr-md-head"><b>Programmes</b>{canManage && <button className="btn btn-primary btn-xs" onClick={() => setModal('new')}><i className="fa-solid fa-plus" /> Add</button>}</div>
        {canManage && missingStarters.length > 0 && <button className="btn btn-ghost btn-xs" style={{ margin: '0 12px 8px' }} onClick={addStarters}><i className="fa-solid fa-wand-magic-sparkles" /> Add {missingStarters.length} starter trades</button>}
        {list === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /></div> : list.length === 0 ? <div className="cell-sub" style={{ padding: 12 }}>No programmes yet.</div> : (
          <ul>{list.map(x => (
            <li key={x._id}><button className={sel === x._id ? 'active' : ''} onClick={() => setSel(x._id)}>
              <span>{x.name}{x.level ? ` — ${x.level}` : ''}</span><span className="cell-sub mono">{x.tradeCode} · {x.status}</span></button></li>
          ))}</ul>
        )}
      </div>
      <div className="card cdr-md-detail">
        {!p ? <div className="cell-sub">Select a programme.</div> : <>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div><h2 className="cdr-detail-title">{p.name}{p.level ? ` — ${p.level}` : ''}</h2><Tag tone={cdr.STATUS_TONE[p.status]}>{cdr.statusLabel(p.status)}</Tag></div>
            {canManage && <div className="row">
              <button className="btn btn-ghost btn-sm" onClick={() => setModal('edit')}><i className="fa-solid fa-pen" /> Edit</button>
              <button className="btn btn-secondary btn-sm" onClick={() => setModal('curriculum')}><i className="fa-solid fa-code-branch" /> New curriculum version</button>
              {p.status !== 'published' && <button className="btn btn-primary btn-sm" onClick={() => setStatus('published')}>Publish</button>}
              {p.status === 'published' && <button className="btn btn-ghost btn-sm" onClick={() => setStatus('retired')}>Retire</button>}
              {p.status === 'retired' && <button className="btn btn-ghost btn-sm" onClick={() => setStatus('draft')}>Back to draft</button>}
            </div>}
          </div>
          <div className="cdr-facts">
            <div><span>Trade code</span><b className="mono">{p.tradeCode}</b></div>
            <div><span>Trade</span><b>{p.trade}</b></div>
            <div><span>Total hours</span><b>{p.totalHours ?? '—'}</b></div>
            <div><span>Delivery</span><b>{p.delivery}</b></div>
            <div><span>Assessment</span><b>{p.assessmentMode}</b></div>
          </div>
          <h3 className="section-h">Curriculum {current ? `(version ${current.version}, ${formatDate(current.at)}${current.by ? `, ${current.by}` : ''})` : ''}</h3>
          {!current ? <div className="cell-sub">No curriculum yet. Add one before publishing.</div> : <>
            <div className="cdr-sequence">{current.units.map((u, i) => <span key={i}>{u.title}{u.hours ? <em> {u.hours}h</em> : null}</span>)}</div>
            {current.note && <p className="cell-sub">{current.note}</p>}
            <h3 className="section-h">Competencies assessed</h3>
            {detail.competencies.length === 0 ? <div className="cell-sub">None linked.</div> : (
              <ul className="cdr-comp-list">{detail.competencies.map(c => <li key={c.code}><span className="mono">{c.code}</span> {c.title}</li>)}</ul>
            )}
            {p.curriculum.length > 1 && <div className="cell-sub" style={{ marginTop: 8 }}>{p.curriculum.length - 1} earlier version{p.curriculum.length > 2 ? 's' : ''} kept unchanged.</div>}
          </>}
          <div className="cell-sub mono" style={{ marginTop: 14 }}>Versioned curriculum · trade code cannot change</div>
        </>}
      </div>
      {modal === 'new' && <ProgrammeModal onClose={() => setModal(null)} onSaved={x => { setModal(null); setSel(x._id); load(); }} />}
      {modal === 'edit' && p && <ProgrammeModal programme={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
      {modal === 'curriculum' && p && <CurriculumModal programme={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
    </div>
  );
}

function ProgrammeModal({ programme, onClose, onSaved }: { programme?: Programme; onClose: () => void; onSaved: (p: Programme) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    tradeCode: programme?.tradeCode || '', name: programme?.name || '', trade: programme?.trade || '', level: programme?.level || '',
    delivery: programme?.delivery || 'Blended', assessmentMode: programme?.assessmentMode || 'Practical + theory',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: e.target.value }));
  const save = async () => {
    try {
      const r = programme ? await cdr.updateProgramme(programme._id, { ...f, tradeCode: undefined }) : await cdr.createProgramme(f);
      toast('Programme saved'); onSaved(r.programme);
    } catch (err) { toast(errorMessage(err), 'error'); }
  };
  return (
    <Modal title={programme ? 'Edit programme' : 'Add programme'} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <div><label className="form-label">Trade code *</label><input className="form-control mono" value={f.tradeCode} onChange={set('tradeCode')} disabled={!!programme} placeholder="e.g. ELC-02" />
          <div className="cell-sub">{programme ? 'Trade codes cannot be changed.' : 'Letters, a dash and two digits. Cannot be changed later.'}</div></div>
        <div><label className="form-label">Level</label><input className="form-control" value={f.level} onChange={set('level')} placeholder="e.g. Level 2" /></div>
        <div><label className="form-label">Programme name *</label><input className="form-control" value={f.name} onChange={set('name')} /></div>
        <div><label className="form-label">Trade *</label><input className="form-control" value={f.trade} onChange={set('trade')} placeholder="e.g. Electrical Installation" /></div>
        <div><label className="form-label">Delivery</label><select className="form-control" value={f.delivery} onChange={set('delivery')}>{['Classroom', 'Practical', 'Blended'].map(d => <option key={d}>{d}</option>)}</select></div>
        <div><label className="form-label">Assessment</label><input className="form-control" value={f.assessmentMode} onChange={set('assessmentMode')} /></div>
      </div>
    </Modal>
  );
}

function CurriculumModal({ programme, onClose, onSaved }: { programme: Programme; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const last = programme.curriculum[programme.curriculum.length - 1];
  const [units, setUnits] = useState<{ title: string; hours: number | '' }[]>(last ? last.units.map(u => ({ title: u.title, hours: u.hours ?? '' })) : [{ title: 'Safety induction', hours: '' }]);
  const [comps, setComps] = useState<string[]>(last?.competencies || []);
  const [catalogue, setCatalogue] = useState<Competency[]>([]);
  const [note, setNote] = useState('');
  useEffect(() => { cdr.listCompetencies().then(setCatalogue).catch(() => {}); }, []);
  const total = units.reduce((n, u) => n + (Number(u.hours) || 0), 0);
  const save = async () => {
    try { await cdr.addCurriculum(programme._id, { units: units.filter(u => u.title.trim()), competencies: comps, note }); toast(`Curriculum version ${(last?.version || 0) + 1} saved`); onSaved(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const move = (i: number, d: number) => setUnits(u => { const c = [...u]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c; });
  return (
    <Modal wide title={`New curriculum version for ${programme.tradeCode}`} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save version {(last?.version || 0) + 1}</button></>}>
      <p className="cell-sub" style={{ marginTop: 0 }}>Earlier versions are kept unchanged for trainees already enrolled on them.</p>
      <label className="form-label">Units, in order ({total} hours)</label>
      <ol className="cdr-units">{units.map((u, i) => (
        <li key={i}>
          <input className="form-control" value={u.title} onChange={e => setUnits(x => x.map((y, j) => j === i ? { ...y, title: e.target.value } : y))} placeholder="Unit title" />
          <input className="form-control" type="number" min={0} style={{ width: 90 }} value={u.hours} onChange={e => setUnits(x => x.map((y, j) => j === i ? { ...y, hours: e.target.value === '' ? '' : Number(e.target.value) } : y))} placeholder="Hours" aria-label="Hours" />
          <button className="btn btn-ghost btn-xs" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><i className="fa-solid fa-arrow-up" /></button>
          <button className="btn btn-ghost btn-xs" disabled={i === units.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><i className="fa-solid fa-arrow-down" /></button>
          <button className="btn btn-ghost btn-xs" onClick={() => setUnits(x => x.filter((_, j) => j !== i))} aria-label="Remove"><i className="fa-solid fa-xmark" /></button>
        </li>
      ))}</ol>
      <button className="btn btn-ghost btn-sm" onClick={() => setUnits(u => [...u, { title: '', hours: '' }])}><i className="fa-solid fa-plus" /> Add unit</button>
      <label className="form-label" style={{ marginTop: 14 }}>Competencies assessed</label>
      {catalogue.length === 0 ? <div className="cell-sub">No competencies in the catalogue yet (Competency framework tab).</div> : (
        <div className="sf-trades">{catalogue.filter(c => c.status === 'active').map(c => (
          <label key={c.code} className="check-label"><input type="checkbox" checked={comps.includes(c.code)} onChange={e => setComps(x => e.target.checked ? [...x, c.code] : x.filter(y => y !== c.code))} /> <span className="mono">{c.code}</span> {c.title}</label>
        ))}</div>
      )}
      <label className="form-label" style={{ marginTop: 14 }}>What changed (optional)</label>
      <input className="form-control" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
    </Modal>
  );
}

function CompetencyCatalogue({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const [list, setList] = useState<Competency[] | null>(null);
  const [sel, setSel] = useState<Competency | null>(null);
  const [editing, setEditing] = useState<Competency | 'new' | null>(null);
  const load = useCallback(async () => {
    try { const l = await cdr.listCompetencies(); setList(l); setSel(s => (s ? l.find(c => c._id === s._id) || null : l[0] || null)); } catch (err) { toast(errorMessage(err), 'error'); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="cdr-md">
      <div className="card cdr-md-list">
        <div className="cdr-md-head"><b>Competency catalogue</b>{canManage && <button className="btn btn-primary btn-xs" onClick={() => setEditing('new')}><i className="fa-solid fa-plus" /> Add</button>}</div>
        {list === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /></div> : list.length === 0 ? <div className="cell-sub" style={{ padding: 12 }}>No competencies yet.</div> : (
          <ul>{list.map(c => (
            <li key={c._id}><button className={sel?._id === c._id ? 'active' : ''} onClick={() => setSel(c)}><span className="mono">{c.code}</span><span>{c.title}{c.status === 'retired' ? ' (retired)' : ''}</span></button></li>
          ))}</ul>
        )}
      </div>
      <div className="card cdr-md-detail">
        {!sel ? <div className="cell-sub">Select a competency.</div> : <>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="cdr-detail-title"><span className="mono">{sel.code}</span> {sel.title}</h2>
            {canManage && <button className="btn btn-ghost btn-sm" onClick={() => setEditing(sel)}><i className="fa-solid fa-pen" /> Edit</button>}
          </div>
          <dl className="cdr-comp">
            <dt>Trade</dt><dd className="mono">{sel.tradeCode || '—'}</dd>
            <dt>Knowledge</dt><dd>{sel.knowledge || '—'}</dd>
            <dt>Practical criteria</dt><dd><ol>{sel.criteria.map((c, i) => <li key={i}>{c}</li>)}</ol></dd>
            <dt>Tools</dt><dd>{sel.tools || '—'}</dd>
            <dt>HSE</dt><dd>{sel.hse || '—'}</dd>
            <dt>Assessment</dt><dd>{sel.assessment || '—'}</dd>
          </dl>
        </>}
      </div>
      {editing && <CompetencyModal competency={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function CompetencyModal({ competency, onClose, onSaved }: { competency?: Competency; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    code: competency?.code || '', title: competency?.title || '', tradeCode: competency?.tradeCode || '', knowledge: competency?.knowledge || '',
    criteria: (competency?.criteria || []).join('\n'), tools: competency?.tools || '', hse: competency?.hse || '', assessment: competency?.assessment || '',
    status: competency?.status || 'active',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: e.target.value }));
  const save = async () => {
    const body = { ...f, criteria: f.criteria.split('\n').map(s => s.trim()).filter(Boolean) };
    try { await (competency ? cdr.updateCompetency(competency._id, { ...body, code: undefined }) : cdr.createCompetency(body)); toast('Competency saved'); onSaved(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  return (
    <Modal wide title={competency ? `Edit ${competency.code}` : 'Add competency'} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
      <div className="form-grid">
        <div><label className="form-label">Code *</label><input className="form-control mono" value={f.code} onChange={set('code')} disabled={!!competency} placeholder="e.g. ELC-TST-07" /></div>
        <div><label className="form-label">Trade code</label><input className="form-control mono" value={f.tradeCode} onChange={set('tradeCode')} placeholder="e.g. ELC-02" /></div>
        <div className="full"><label className="form-label">Title *</label><input className="form-control" value={f.title} onChange={set('title')} placeholder="e.g. Test final circuits" /></div>
        <div className="full"><label className="form-label">Knowledge</label><input className="form-control" value={f.knowledge} onChange={set('knowledge')} placeholder="e.g. Continuity, polarity, insulation resistance" /></div>
        <div className="full"><label className="form-label">Practical criteria * (one per line; each is scored in assessment)</label>
          <textarea className="form-control" style={{ minHeight: 110 }} value={f.criteria} onChange={set('criteria')} placeholder={'Select and inspect instruments\nApply safe isolation procedure\nComplete tests in correct sequence\nInterpret and record results'} /></div>
        <div><label className="form-label">Tools</label><input className="form-control" value={f.tools} onChange={set('tools')} /></div>
        <div><label className="form-label">HSE requirements</label><input className="form-control" value={f.hse} onChange={set('hse')} /></div>
        <div><label className="form-label">Assessment method</label><input className="form-control" value={f.assessment} onChange={set('assessment')} placeholder="e.g. Observed task + oral questions + evidence" /></div>
        {competency && <div><label className="form-label">Status</label><select className="form-control" value={f.status} onChange={set('status')}><option value="active">Active</option><option value="retired">Retired</option></select></div>}
      </div>
    </Modal>
  );
}
