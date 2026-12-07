import { useCallback, useEffect, useState } from 'react';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import Modal from '../../components/Modal';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { formatDate } from '../../lib/assets';
import { KpiCards } from './Reports';
import type { Demand, Gap, Graduate, Outcomes as O } from '../../api/cdr';

// Graduate outcomes & skills gap (spec): employment at 6 months, income,
// enrolled vs certified by zone, top skills gaps, and the follow-up worklist.
const LEVEL_TONE = { High: 'red', Medium: 'warn', Low: 'green' } as const;

export default function Outcomes() {
  const toast = useToast();
  const [o, setO] = useState<O | null>(null);
  const [gaps, setGaps] = useState<Gap[] | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    cdr.getOutcomes().then(setO).catch(err => toast(errorMessage(err), 'error'));
    cdr.getGaps().then(r => setGaps(r.gaps)).catch(() => setGaps([]));
  }, [version, toast]);
  if (!o) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;
  const max = Math.max(1, ...o.funnel.map(z => z.enrolled));

  return (
    <>
      <KpiCards kpis={o.kpis} />
      <div className="btm-two">
        <div className="card">
          <div className="card-header"><div><div className="card-title"><i className="fa-solid fa-chart-column" /> Training funnel by zone</div><div className="cell-sub">Enrolled and certified trainees</div></div>
            <div className="funnel-legend"><span className="enr" /> Enrolled <span className="cert" /> Certified</div></div>
          <ul className="funnel" aria-label="Enrolled and certified by zone">{o.funnel.map(z => (
            <li key={z.zone}><span className="funnel-label">{z.zone}</span>
              <span className="funnel-bars">
                <span className="enr" style={{ width: `${(z.enrolled / max) * 100}%` }} title={`${z.enrolled} enrolled`} />
                <span className="cert" style={{ width: `${(z.certified / max) * 100}%` }} title={`${z.certified} certified`} />
              </span>
              <span className="funnel-n">{z.enrolled} / {z.certified}</span></li>
          ))}</ul>
        </div>
        <div className="card">
          <div className="card-header"><div className="card-title"><i className="fa-solid fa-ranking-star" /> Top skills gaps</div></div>
          {gaps === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /></div> : gaps.length === 0
            ? <div className="cell-sub" style={{ padding: 16 }}>No demand recorded yet. Add employer survey or project pipeline figures under Skills demand below.</div> : (
            <ol className="gap-list">{gaps.slice(0, 6).map(g => (
              <li key={`${g.trade}|${g.state}`}><div><strong>{g.trade}</strong> <span className="cell-sub">{g.state}</span>
                <div className="cell-sub">{g.workersNeeded.toLocaleString()} needed · {g.certified} certified · {g.inTraining} in training · gap {g.gap.toLocaleString()}</div></div>
                <Tag tone={LEVEL_TONE[g.level]}>{g.level}</Tag></li>
            ))}</ol>
          )}
          <div className="card-header" style={{ borderTop: '1px solid var(--border)' }}><div className="card-title"><i className="fa-solid fa-tower-cell" /> Follow-up channels</div></div>
          <div className="channel-row">{o.byChannel.map(c => <div key={c.channel}><b>{c.n}</b><span>{cdr.CHANNEL_LABEL[c.channel]}</span></div>)}</div>
          <div className="cell-sub" style={{ padding: '0 16px 14px' }}>{o.counts.due} graduates due a 6-month follow-up · {o.counts.dueReached} reached · {o.counts.followedUp} followed up in total</div>
        </div>
      </div>
      <FollowUpList canManage={o.canManage} onSaved={reload} />
      <DemandList canManage={o.canManage} onSaved={reload} />
    </>
  );
}

function FollowUpList({ canManage, onSaved }: { canManage: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [all, setAll] = useState(false);
  const [rows, setRows] = useState<Graduate[] | null>(null);
  const [rec, setRec] = useState<Graduate | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => { cdr.dueGraduates(all).then(r => setRows(r.graduates)).catch(err => toast(errorMessage(err), 'error')); }, [all, version, toast]);
  const callList = () => {
    if (!rows?.length) return;
    const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = ['Name,Trainee ID,Phone,Email,State,Programme,Certificate,Due', ...rows.map(r => [r.name, r.code, r.phone, r.email, r.state, r.programme, r.certificate, r.dueAt?.slice(0, 10)].map(esc).join(','))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }));
    a.download = `graduate-call-list-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
  return (
    <div className="card table-wrap" style={{ marginTop: 12 }}>
      <div className="card-header"><div><div className="card-title"><i className="fa-solid fa-phone" /> Graduate follow-up</div>
        <div className="cell-sub">Record what each graduate is doing 6 months after certification (by SMS, the call centre or an employer survey).</div></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label className="check-label"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> All graduates</label>
          {canManage && <button className="btn btn-ghost btn-sm" disabled={!rows?.length} onClick={callList}><i className="fa-solid fa-download" /> Call list (CSV)</button>}
        </div></div>
      {rows === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /></div> : rows.length === 0
        ? <div className="cell-sub" style={{ padding: 16 }}>{all ? 'No graduates with issued certificates yet.' : 'Nobody is due a follow-up now. Tick "All graduates" to record one early.'}</div> : (
        <table className="data-table">
          <thead><tr><th>Graduate</th><th>Programme</th><th>Certified</th><th>Due</th><th>Last result</th><th /></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.personId}>
              <td><strong>{r.name}</strong><div className="cell-sub mono">{r.code}{r.phone ? ` · ${r.phone}` : ''}</div></td>
              <td>{r.programme}<div className="cell-sub mono">{r.certificate}</div></td>
              <td>{formatDate(r.issuedAt)}</td>
              <td>{r.due ? <Tag tone="warn">Due {formatDate(r.dueAt)}</Tag> : formatDate(r.dueAt)}</td>
              <td>{r.last ? <>{cdr.FOLLOWUP_LABEL[r.last.status]}<div className="cell-sub">{r.last.round} · {cdr.CHANNEL_LABEL[r.last.channel]} · {formatDate(r.last.contactedAt)}</div></> : <span className="cell-sub">—</span>}</td>
              <td>{canManage && <button className="btn btn-sm btn-primary" onClick={() => setRec(r)}>Record</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {rec && <FollowUpModal g={rec} onClose={() => setRec(null)} onSaved={() => { setVersion(v => v + 1); onSaved(); }} />}
    </div>
  );
}

function FollowUpModal({ g, onClose, onSaved }: { g: Graduate; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ round: '6m', channel: 'call_centre', status: '', inTrade: '', monthlyIncome: '', employer: '', note: '', contactedAt: new Date().toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: e.target.value }));
  const working = ['employed', 'self_employed'].includes(f.status);
  const save = async () => {
    setBusy(true);
    try {
      await cdr.recordFollowUp({ personId: g.personId, round: f.round, channel: f.channel, status: f.status, contactedAt: f.contactedAt, note: f.note,
        ...(working ? { inTrade: f.inTrade === '' ? undefined : f.inTrade === 'yes', monthlyIncome: f.monthlyIncome === '' ? undefined : Number(f.monthlyIncome), employer: f.employer } : {}) });
      toast('Follow-up recorded'); onSaved(); onClose();
    } catch (err) { toast(errorMessage(err), 'error'); setBusy(false); }
  };
  return (
    <Modal title={<>Follow-up · {g.name}</>} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy || !f.status} onClick={save}>Save</button></>}>
      <div className="form-grid">
        <div><label className="form-label" htmlFor="fu-round">Round</label><select id="fu-round" className="form-control" value={f.round} onChange={set('round')}><option value="3m">3 months</option><option value="6m">6 months</option><option value="12m">12 months</option></select></div>
        <div><label className="form-label" htmlFor="fu-ch">Contacted by</label><select id="fu-ch" className="form-control" value={f.channel} onChange={set('channel')}>{Object.entries(cdr.CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="form-label" htmlFor="fu-date">Date</label><input id="fu-date" type="date" className="form-control" value={f.contactedAt} onChange={set('contactedAt')} /></div>
        <div><label className="form-label" htmlFor="fu-status">Outcome *</label><select id="fu-status" className="form-control" value={f.status} onChange={set('status')}><option value="">Choose…</option>{Object.entries(cdr.FOLLOWUP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {working && <>
          <div><label className="form-label" htmlFor="fu-trade">Working in the trade trained for?</label><select id="fu-trade" className="form-control" value={f.inTrade} onChange={set('inTrade')}><option value="">Not asked</option><option value="yes">Yes</option><option value="no">No</option></select></div>
          <div><label className="form-label" htmlFor="fu-inc">Monthly income (₦)</label><input id="fu-inc" type="number" min={0} className="form-control" value={f.monthlyIncome} onChange={set('monthlyIncome')} /></div>
          <div className="full"><label className="form-label" htmlFor="fu-emp">Employer (staff only)</label><input id="fu-emp" className="form-control" value={f.employer} onChange={set('employer')} /></div>
        </>}
        <div className="full"><label className="form-label" htmlFor="fu-note">Note</label><input id="fu-note" className="form-control" value={f.note} onChange={set('note')} /></div>
      </div>
    </Modal>
  );
}

function DemandList({ canManage, onSaved }: { canManage: boolean; onSaved: () => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<Demand[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => { cdr.listDemand().then(setRows).catch(err => toast(errorMessage(err), 'error')); }, [version, toast]);
  const remove = async (id: string) => { if (!confirm('Remove this demand entry?')) return; try { await cdr.removeDemand(id); setVersion(v => v + 1); onSaved(); } catch (err) { toast(errorMessage(err), 'error'); } };
  return (
    <div className="card table-wrap" style={{ marginTop: 12 }}>
      <div className="card-header"><div><div className="card-title"><i className="fa-solid fa-helmet-safety" /> Skills demand</div>
        <div className="cell-sub">Workers needed by trade, from employer surveys, ministry project pipelines and similar sources. Gaps = needed − (certified + in training).</div></div>
        {canManage && <button className="btn btn-primary btn-sm" onClick={() => setAdding(true)}><i className="fa-solid fa-plus" /> Add demand</button>}</div>
      {rows === null ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /></div> : rows.length === 0 ? <div className="cell-sub" style={{ padding: 16 }}>No demand recorded yet.</div> : (
        <table className="data-table">
          <thead><tr><th>Trade</th><th>Where</th><th>Workers needed</th><th>Priority</th><th>Source</th><th /></tr></thead>
          <tbody>{rows.map(d => (
            <tr key={d._id}><td><strong>{d.trade}</strong>{d.tradeCode && <div className="cell-sub mono">{d.tradeCode}</div>}</td><td>{d.state}</td><td>{d.workersNeeded.toLocaleString()}</td>
              <td><Tag tone={LEVEL_TONE[d.level]}>{d.level}</Tag></td><td className="cell-sub">{d.source}{d.period ? ` · ${d.period}` : ''}</td>
              <td>{canManage && <button className="btn btn-sm btn-ghost" aria-label="Remove" onClick={() => remove(d._id)}><i className="fa-solid fa-trash" /></button>}</td></tr>
          ))}</tbody>
        </table>
      )}
      {adding && <DemandModal onClose={() => setAdding(false)} onSaved={() => { setVersion(v => v + 1); onSaved(); }} />}
    </div>
  );
}

function DemandModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [states, setStates] = useState<string[]>([]);
  const [progs, setProgs] = useState<{ code: string; trade: string }[]>([]);
  const [f, setF] = useState({ tradeCode: '', trade: '', state: 'National', workersNeeded: '', level: 'Medium', source: '', period: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    cdr.summary().then(s => setStates(s.options.states)).catch(() => {});
    cdr.listProgrammes().then(r => setProgs(r.programmes.map(p => ({ code: p.tradeCode, trade: p.trade })))).catch(() => {});
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(p => ({ ...p, [k]: e.target.value }));
  const save = async () => {
    setBusy(true);
    try { await cdr.addDemand({ ...f, workersNeeded: Number(f.workersNeeded) }); toast('Demand added'); onSaved(); onClose(); }
    catch (err) { toast(errorMessage(err), 'error'); setBusy(false); }
  };
  return (
    <Modal title="Add skills demand" onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy || (!f.trade && !f.tradeCode) || !f.workersNeeded} onClick={save}>Add</button></>}>
      <div className="form-grid">
        <div><label className="form-label" htmlFor="dm-prog">Trade from programmes</label>
          <select id="dm-prog" className="form-control" value={f.tradeCode} onChange={e => { const p = progs.find(x => x.code === e.target.value); setF(v => ({ ...v, tradeCode: e.target.value, trade: p?.trade || v.trade })); }}>
            <option value="">Other (type below)</option>{progs.map(p => <option key={p.code} value={p.code}>{p.trade} ({p.code})</option>)}</select></div>
        <div><label className="form-label" htmlFor="dm-trade">Trade *</label><input id="dm-trade" className="form-control" value={f.trade} onChange={set('trade')} placeholder="e.g. HVAC maintenance" /></div>
        <div><label className="form-label" htmlFor="dm-state">Where</label><select id="dm-state" className="form-control" value={f.state} onChange={set('state')}><option>National</option>{states.map(s => <option key={s}>{s}</option>)}</select></div>
        <div><label className="form-label" htmlFor="dm-n">Workers needed *</label><input id="dm-n" type="number" min={1} className="form-control" value={f.workersNeeded} onChange={set('workersNeeded')} /></div>
        <div><label className="form-label" htmlFor="dm-level">Priority (from the source)</label><select id="dm-level" className="form-control" value={f.level} onChange={set('level')}>{['High', 'Medium', 'Low'].map(l => <option key={l}>{l}</option>)}</select></div>
        <div><label className="form-label" htmlFor="dm-period">Period</label><input id="dm-period" className="form-control" value={f.period} onChange={set('period')} placeholder="e.g. 2026–2027" /></div>
        <div className="full"><label className="form-label" htmlFor="dm-src">Source</label><input id="dm-src" className="form-control" value={f.source} onChange={set('source')} placeholder="e.g. Employer survey Q1 2026" /></div>
      </div>
    </Modal>
  );
}
