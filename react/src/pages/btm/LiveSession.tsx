import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage, isNetworkError } from '../../api/client';
import QrScanner from '../../components/QrScanner';
import { Tag } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import type { AttendanceStatus, Mark, MarkIn, PersonLite, Session } from '../../api/cdr';

// Live session: scan trainee QR cards (or type an ID) to take attendance.
// Works through poor signal: the roster is kept on the device, every mark goes
// into a queue saved on the device, and the queue is re-sent until the server
// confirms it (each mark has its own id, so re-sending never double-counts).
type Loaded = { session: Session; cohort: { _id: string; code: string; name: string; status: string } | null; roster: PersonLite[]; canManage: boolean };
type Notice = { id: string; at: string; text: string; tone: 'green' | 'warn' | 'red' };

const read = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: the queue stays in memory */ } };
const device = (() => { let d = read<string>('cdr-device', ''); if (!d) { d = Math.random().toString(36).slice(2, 8); write('cdr-device', d); } return d; })();
const CODE_RE = /TRN-[A-Z]{2}-\d{4}-\d{4,}/;
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });

export default function LiveSession() {
  const { id = '' } = useParams();
  const toast = useToast();
  const KEY = `cdr-live:${id}`, QKEY = `cdr-queue:${id}`;
  const [d, setD] = useState<Loaded | null>(() => read<Loaded | null>(KEY, null));
  const [queue, setQueue] = useState<MarkIn[]>(() => read<MarkIn[]>(QKEY, []));
  const [online, setOnline] = useState(navigator.onLine);
  const [fromCache, setFromCache] = useState(false);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [flash, setFlash] = useState<Notice | null>(null);
  const [camera, setCamera] = useState(true);
  const [manual, setManual] = useState({ code: '', status: 'auto', note: '' });
  const flushing = useRef(false);
  const queueRef = useRef(queue);
  useEffect(() => { queueRef.current = queue; write(QKEY, queue); }, [queue, QKEY]);

  const keep = useCallback((next: Loaded) => { setD(next); write(KEY, next); }, [KEY]);
  // Bumped whenever the server confirms marks: a reload that started before
  // that answer is older than what we already have, so it is dropped.
  const epoch = useRef(0);
  const load = useCallback(async () => {
    const started = epoch.current;
    try { const r = await cdr.getSession(id); if (epoch.current === started) keep(r); setFromCache(false); setError(''); }
    catch (err) { if (isNetworkError(err) && read(KEY, null)) setFromCache(true); else setError(errorMessage(err)); }
  }, [id, KEY, keep]);
  useEffect(() => { load(); }, [load]);

  const note = useCallback((text: string, tone: Notice['tone']) => {
    const n = { id: Math.random().toString(36).slice(2), at: new Date().toISOString(), text, tone };
    setNotices(list => [n, ...list].slice(0, 30));
    setFlash(n);
    if (tone !== 'green') navigator.vibrate?.(200);
  }, []);

  // Send the queue; keep anything not confirmed.
  const flush = useCallback(async () => {
    const batch = queueRef.current;
    if (flushing.current || !batch.length) return;
    flushing.current = true;
    try {
      const r = await cdr.sendMarks(id, batch);
      epoch.current++;
      const sent = new Set(batch.map(m => m.clientId));
      setQueue(q => q.filter(m => !sent.has(m.clientId)));
      setOnline(true);
      setD(prev => { if (!prev) return prev; const next = { ...prev, session: { ...prev.session, attendance: r.attendance, status: r.status } }; write(KEY, next); return next; });
      r.results.filter(x => !x.ok).forEach(x => note(`${x.name || x.code}: ${x.error}`, 'red'));
    } catch (err) {
      if (isNetworkError(err)) setOnline(false);
      else toast(errorMessage(err), 'error');
    } finally { flushing.current = false; }
  }, [id, KEY, note, toast]);

  useEffect(() => {
    const on = () => { setOnline(true); flush(); load(); }, off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => { if (queueRef.current.length) flush(); }, 15000);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, [flush, load]);
  useEffect(() => { if (queue.length && online) flush(); }, [queue.length, online, flush]);

  const roster = useMemo(() => d?.roster || [], [d]);
  const byCode = useMemo(() => Object.fromEntries(roster.map(p => [p.code, p])), [roster]);
  const byId = useMemo(() => Object.fromEntries(roster.map(p => [p._id, p])), [roster]);
  const s = d?.session;
  const lateAt = s ? new Date(`${s.date}T${s.start}:00+01:00`).getTime() + s.lateAfter * 60000 : 0;

  // Current mark per trainee: confirmed marks, overlaid with queued ones.
  const current = useMemo(() => {
    const m = new Map<string, { status: AttendanceStatus; method: string; at: string; pending: boolean }>();
    for (const a of s?.attendance || []) m.set(a.personId, { status: a.status, method: a.method, at: a.at, pending: false });
    for (const q of queue) {
      const p = q.personId ? byId[q.personId] : byCode[q.code || ''];
      if (!p) continue;
      const prev = m.get(p._id);
      if (q.method === 'qr' && prev && prev.method !== 'auto') continue;
      m.set(p._id, { status: q.status || (new Date(q.at).getTime() > lateAt ? 'late' : 'present'), method: q.method, at: q.at, pending: true });
    }
    return m;
  }, [s, queue, byId, byCode, lateAt]);

  const enqueue = (m: Omit<MarkIn, 'clientId' | 'at'>) => {
    const mark: MarkIn = { ...m, clientId: `${device}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString() };
    setQueue(q => [...q, mark]);
  };

  const onScan = (text: string) => {
    const code = (text.toUpperCase().match(CODE_RE) || [])[0];
    if (!code) { note('That QR code is not a trainee card', 'red'); return; }
    const p = byCode[code];
    if (!p) { note(`${code} is not enrolled in this cohort`, 'red'); return; }
    const prev = current.get(p._id);
    if (prev && prev.method !== 'auto') { note(`${p.name} is already marked ${prev.status}`, 'warn'); return; }
    enqueue({ code, method: 'qr' });
    const late = Date.now() > lateAt;
    note(`${p.name} — ${late ? 'late' : 'present'}`, late ? 'warn' : 'green');
  };

  const addManual = () => {
    const q = manual.code.trim().toUpperCase();
    const p = byCode[q] || roster.find(r => r._id === manual.code) || roster.find(r => r.name.toUpperCase() === q);
    if (!p) { note(`${manual.code} is not enrolled in this cohort`, 'red'); return; }
    if (s?.status === 'closed' && !manual.note.trim()) { toast('The session is closed: add a note to explain the correction', 'error'); return; }
    enqueue({ personId: p._id, method: 'manual', status: manual.status === 'auto' ? undefined : manual.status as AttendanceStatus, note: manual.note.trim() });
    note(`${p.name} — ${manual.status === 'auto' ? (Date.now() > lateAt ? 'late' : 'present') : manual.status} (manual)`, 'green');
    setManual({ code: '', status: 'auto', note: '' });
  };

  const start = async () => {
    try { const r = await cdr.startSession(id); if (d) keep({ ...d, session: r.session }); toast('Session started'); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const close = async () => {
    if (queue.length) { toast('Some marks are still waiting to send. Reconnect first so none are lost.', 'error'); return; }
    const unmarked = roster.length - [...current.values()].length;
    if (!confirm(`Close the session?${unmarked ? ` ${unmarked} trainee${unmarked === 1 ? ' has' : 's have'} not been marked and will be recorded as absent.` : ''}`)) return;
    try { const r = await cdr.closeSession(id); if (d) keep({ ...d, session: r.session }); toast(`Session closed${r.markedAbsent ? `; ${r.markedAbsent} marked absent` : ''}`); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 2500); return () => clearTimeout(t); }, [flash]);

  if (error && !d) return <div className="card empty-state"><div className="empty-title">Could not load the session</div><div className="empty-sub">{error}</div></div>;
  if (!d || !s) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;

  const counts = { present: 0, late: 0, absent: 0, excused: 0 };
  current.forEach(v => { counts[v.status]++; });
  const unmarked = roster.length - current.size;
  const denom = counts.present + counts.late + counts.absent;
  const rate = denom ? Math.round(((counts.present + counts.late) / denom) * 100) : null;
  const canMark = d.canManage && s.status !== 'scheduled' && d.cohort?.status === 'published';
  const log: { key: string; at: string; code: string; name: string; status: string; method: string; pending: boolean }[] = [
    ...(s.attendance || []).map((a: Mark) => ({ key: a.personId, at: a.at, code: a.code, name: byId[a.personId]?.name || a.code, status: a.status, method: a.method, pending: false })),
  ];
  for (const q of queue) {
    const p = q.personId ? byId[q.personId] : byCode[q.code || ''];
    if (p) log.push({ key: q.clientId, at: q.at, code: p.code, name: p.name, status: current.get(p._id)?.status || '', method: q.method, pending: true });
  }
  log.sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <div className="card cdr-detail-head">
        <div>
          <div className="cell-sub"><Link to="/btm/assessment">Cohorts</Link> / {d.cohort && <Link to={`/btm/assessment/cohorts/${d.cohort._id}`}>{d.cohort.name}</Link>}</div>
          <h2 style={{ margin: '4px 0' }}>{s.status === 'live' ? 'Live session' : s.status === 'closed' ? 'Session (closed)' : 'Session'} · {s.date} · {s.start}–{s.end}</h2>
          <div className="cell-sub">{s.topic || 'No topic'} · late after {s.start} + {s.lateAfter} min</div>
        </div>
        <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`live-net ${online ? 'on' : 'off'}`}><i className={`fa-solid ${online ? 'fa-wifi' : 'fa-plane'}`} /> {online ? 'Online' : 'Offline — marks are saved on this device'}</span>
          {queue.length > 0 && <Tag tone="warn">{queue.length} waiting to send</Tag>}
          <Tag tone={cdr.STATUS_TONE[s.status] || 'gray'}>{cdr.statusLabel(s.status)}</Tag>
          {d.canManage && s.status === 'scheduled' && <button className="btn btn-primary btn-sm" onClick={start} disabled={d.cohort?.status !== 'published'}><i className="fa-solid fa-play" /> Start session</button>}
          {d.canManage && s.status === 'live' && <button className="btn btn-ghost btn-sm" onClick={close}><i className="fa-solid fa-stop" /> Close session</button>}
        </div>
      </div>
      {fromCache && <div className="alert alert-warn"><i className="fa-solid fa-cloud-arrow-down" /><div>Showing the copy saved on this device. Marks you take now are kept and sent when the connection returns.</div></div>}
      {s.status === 'scheduled' && d.cohort?.status !== 'published' && <div className="alert alert-warn"><i className="fa-solid fa-triangle-exclamation" /><div>Publish the cohort before taking attendance.</div></div>}

      <div className="kpi-row live-kpis">
        <div className="card kpi kpi-green"><div className="kpi-label">Present</div><div className="kpi-value">{counts.present}</div></div>
        <div className="card kpi kpi-orange"><div className="kpi-label">Late</div><div className="kpi-value">{counts.late}</div></div>
        <div className="card kpi kpi-red"><div className="kpi-label">Absent</div><div className="kpi-value">{counts.absent}</div></div>
        <div className="card kpi"><div className="kpi-label">Not yet marked</div><div className="kpi-value">{unmarked}</div></div>
        <div className="card kpi kpi-navy"><div className="kpi-label">Rate</div><div className="kpi-value">{rate === null ? '—' : `${rate}%`}</div></div>
      </div>

      <div className="btm-two">
        <div className="card live-scan">
          <div className="card-header"><div className="card-title"><i className="fa-solid fa-qrcode" /> Scan zone</div>
            {canMark && s.status === 'live' && <button className="btn btn-ghost btn-sm" onClick={() => setCamera(c => !c)}>{camera ? 'Turn camera off' : 'Turn camera on'}</button>}</div>
          {canMark && s.status === 'live' && camera && <QrScanner onScan={onScan} />}
          {flash && <div className={`live-flash ${flash.tone}`} role="status">{flash.text}</div>}
          {!canMark && <div className="cell-sub" style={{ padding: 16 }}>{s.status === 'scheduled' ? 'Start the session to begin scanning.' : 'Attendance cannot be taken here.'}</div>}
          {canMark && (
            <div className="live-manual">
              <label className="form-label" htmlFor="lm-code">{s.status === 'closed' ? 'Correct a mark' : 'Manual ID fallback'}</label>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <input id="lm-code" className="form-control" style={{ flex: '2 1 160px' }} list="lm-roster" placeholder="Trainee ID, e.g. TRN-FC-2026-0001" value={manual.code}
                  onChange={e => setManual(m => ({ ...m, code: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter' && manual.code) addManual(); }} />
                <datalist id="lm-roster">{roster.map(p => <option key={p._id} value={p.code}>{p.name}</option>)}</datalist>
                <select className="form-control" style={{ flex: '1 1 120px' }} aria-label="Mark as" value={manual.status} onChange={e => setManual(m => ({ ...m, status: e.target.value }))}>
                  {s.status !== 'closed' && <option value="auto">By time (present/late)</option>}
                  {['present', 'late', 'absent', 'excused'].map(x => <option key={x} value={x}>{cdr.statusLabel(x)}</option>)}</select>
                <button className="btn btn-primary btn-sm" disabled={!manual.code} onClick={addManual}>Mark</button>
              </div>
              <input className="form-control" style={{ marginTop: 6 }} aria-label="Note" placeholder={s.status === 'closed' ? 'Note (required for a correction)' : 'Note (optional), e.g. reason for excuse'} value={manual.note} onChange={e => setManual(m => ({ ...m, note: e.target.value }))} />
            </div>
          )}
          {notices.length > 0 && <ul className="live-notices">{notices.filter(n => n.tone !== 'green').slice(0, 5).map(n => <li key={n.id} className={n.tone}>{hhmm(n.at)} {n.text}</li>)}</ul>}
        </div>

        <div className="card">
          <div className="card-header"><div className="card-title"><i className="fa-solid fa-list" /> Session log</div></div>
          <ul className="live-log">{log.map(l => (
            <li key={l.key}><span className="mono cell-sub">{hhmm(l.at)}</span> <span className="mono">{l.code}</span> <span>{l.name}</span>
              <Tag tone={cdr.STATUS_TONE[l.status] || 'gray'}>{cdr.statusLabel(l.status)}</Tag>
              <span className="cell-sub">{l.method === 'manual' ? 'Manual entry' : l.method === 'auto' ? 'At close' : 'QR'}</span>
              {l.pending && <i className="fa-solid fa-clock cell-sub" title="Waiting to send" aria-label="Waiting to send" />}</li>
          ))}{!log.length && <li className="cell-sub">Nobody marked yet.</li>}</ul>
          {unmarked > 0 && s.status !== 'scheduled' && <>
            <div className="card-header" style={{ borderTop: '1px solid var(--border)' }}><div className="card-title">Not yet marked ({unmarked})</div></div>
            <ul className="live-log">{roster.filter(p => !current.has(p._id)).map(p => (
              <li key={p._id}><span className="mono">{p.code}</span> <span>{p.name}</span></li>
            ))}</ul>
          </>}
        </div>
      </div>
    </>
  );
}
