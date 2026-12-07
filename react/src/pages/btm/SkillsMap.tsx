import { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import { useToast } from '../../components/Toast';
import type { MapSchool, MapState } from '../../api/cdr';

// National GIS skills map (spec): where capacity exists, where facility
// condition is weak, and where demand is unmet. Schools without coordinates
// are placed near their state's centre and marked as approximate.
const LAYERS: [string, string][] = [['schools', 'Training schools'], ['trades', 'Active trades'], ['skilled', 'Skilled manpower'], ['condition', 'Facility condition'], ['gap', 'Skills-gap intensity']];
const COND: Record<string, string> = { Good: '#2f9e5b', Fair: '#d9a400', Poor: '#e07b39', Critical: '#d64545', '': '#7a8796' };
const gapColor = (i: number | null) => (i === null ? '#9aa5b1' : i >= 0.6 ? '#d64545' : i >= 0.3 ? '#e8a33a' : '#7cbf6b');
// Spread schools that share a state centre so they don't sit on top of each other.
const jitter = (i: number) => { const a = i * 2.399963, r = 0.12 * Math.sqrt(i); return [r * Math.cos(a), r * Math.sin(a)]; };

function FlyTo({ center }: { center: [number, number] | null }) {
  const map = useMap();
  useEffect(() => { if (center) map.flyTo(center, 7, { duration: 0.6 }); }, [center, map]);
  return null;
}

export default function SkillsMap() {
  const toast = useToast();
  const [layers, setLayers] = useState<Set<string>>(new Set(['schools', 'skilled', 'gap']));
  const [trade, setTrade] = useState('');
  const [status, setStatus] = useState('verified');
  const [stateSel, setStateSel] = useState('');
  const [data, setData] = useState<{ schools: MapSchool[]; states: MapState[] } | null>(null);
  const [trades, setTrades] = useState<{ code: string; name: string }[]>([]);
  useEffect(() => { cdr.listProgrammes().then(r => setTrades(r.programmes.map(p => ({ code: p.tradeCode, name: p.trade })))).catch(() => {}); }, []);
  useEffect(() => { cdr.getSkillsMap({ trade, status }).then(setData).catch(err => toast(errorMessage(err), 'error')); }, [trade, status, toast]);
  const toggle = (k: string) => setLayers(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const placed = useMemo(() => {
    const seen: Record<string, number> = {};
    return (data?.schools || []).map(s => {
      if (!s.approximate && s.lat !== null && s.lng !== null) return { s, pos: [s.lat, s.lng] as [number, number] };
      const c = data?.states.find(x => x.state === s.state)?.center;
      if (!c) return null;
      const [dy, dx] = jitter(seen[s.state] = (seen[s.state] || 0) + 1);
      return { s, pos: [c[0] + dy, c[1] + dx] as [number, number] };
    }).filter(Boolean) as { s: MapSchool; pos: [number, number] }[];
  }, [data]);
  const sel = data?.states.find(s => s.state === stateSel) || null;
  const maxSkilled = Math.max(1, ...(data?.states || []).map(s => s.skilled));
  const maxGap = Math.max(1, ...(data?.states || []).map(s => s.gap));
  const totals = (data?.states || []).reduce((a, s) => ({ schools: a.schools + s.schools, trainees: a.trainees + s.trainees, skilled: a.skilled + s.skilled }), { schools: 0, trainees: 0, skilled: 0 });

  return (
    <div className="skills-map-wrap">
      <aside className="card skills-map-side">
        <div className="form-label">Map layers</div>
        {LAYERS.map(([k, label]) => <label key={k} className="check-label"><input type="checkbox" checked={layers.has(k)} onChange={() => toggle(k)} /> {label}</label>)}
        <div className="form-label" style={{ marginTop: 12 }}>Filter</div>
        <label className="cell-sub" htmlFor="sm-state">State</label>
        <select id="sm-state" className="form-control" value={stateSel} onChange={e => setStateSel(e.target.value)}><option value="">All</option>{(data?.states || []).map(s => <option key={s.state}>{s.state}</option>)}</select>
        <label className="cell-sub" htmlFor="sm-trade">Trade</label>
        <select id="sm-trade" className="form-control" value={trade} onChange={e => setTrade(e.target.value)}><option value="">All</option>{trades.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
        <label className="cell-sub" htmlFor="sm-status">School status</label>
        <select id="sm-status" className="form-control" value={status} onChange={e => setStatus(e.target.value)}><option value="verified">Verified</option><option value="pending">Pending</option><option value="all">All</option></select>
        <div className="skills-sel">
          {sel ? <>
            <div className="form-label">Selected</div>
            <strong>{sel.state}</strong> <span className="cell-sub">{sel.zone}</span>
            <div>{sel.schools} school{sel.schools === 1 ? '' : 's'} · {sel.trainees.toLocaleString()} in training</div>
            <div>{sel.skilled.toLocaleString()} certified (skilled manpower)</div>
            <div className="cell-sub">Trades running: {sel.trades.join(', ') || 'none'}</div>
            <div className="cell-sub">Condition: {Object.entries(sel.condition).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(' · ') || '—'}</div>
            <div className="cell-sub">Demand {sel.demand.toLocaleString()} · gap {sel.gap.toLocaleString()}{sel.gapIntensity !== null ? ` (${Math.round(sel.gapIntensity * 100)}%)` : ''}</div>
            <Link className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} to={`/btm/schools?state=${encodeURIComponent(sel.state)}`}>Schools in {sel.state}</Link>
          </> : <>
            <div className="form-label">National</div>
            <div>{totals.schools} schools · {totals.trainees.toLocaleString()} in training · {totals.skilled.toLocaleString()} certified</div>
            <div className="cell-sub">Click a state circle or a school for detail.</div>
          </>}
        </div>
        <div className="skills-legend">
          {layers.has('condition') && <div>{['Good', 'Fair', 'Poor', 'Critical'].map(c => <span key={c}><i style={{ background: COND[c] }} />{c}</span>)}</div>}
          {layers.has('gap') && <div>{[['High', 0.7], ['Medium', 0.4], ['Low', 0.1]].map(([l, v]) => <span key={l}><i style={{ background: gapColor(v as number) }} />{l} gap</span>)}</div>}
        </div>
      </aside>
      <div className="card skills-map">
        {!data ? <div className="loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div> : (
          <MapContainer center={[9.08, 8.2]} zoom={6} minZoom={5} preferCanvas style={{ height: '100%', width: '100%' }}>
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
            <FlyTo center={sel ? sel.center : null} />
            {layers.has('gap') && data.states.filter(s => s.demand > 0).map(s => (
              <CircleMarker key={`g-${s.state}`} center={s.center} radius={10 + 22 * Math.sqrt(s.gap / maxGap)} pathOptions={{ color: gapColor(s.gapIntensity), fillColor: gapColor(s.gapIntensity), fillOpacity: 0.28, weight: 1 }}
                eventHandlers={{ click: () => setStateSel(s.state) }}>
                <Tooltip>{s.state}: demand {s.demand}, gap {s.gap}{s.gapIntensity !== null ? ` (${Math.round(s.gapIntensity * 100)}%)` : ''}</Tooltip></CircleMarker>
            ))}
            {layers.has('skilled') && data.states.filter(s => s.skilled > 0).map(s => (
              <CircleMarker key={`s-${s.state}`} center={s.center} radius={6 + 16 * Math.sqrt(s.skilled / maxSkilled)} pathOptions={{ color: '#2f6fb2', fillColor: '#4A90D9', fillOpacity: 0.45, weight: 1 }}
                eventHandlers={{ click: () => setStateSel(s.state) }}>
                <Tooltip>{s.state}: {s.skilled} certified, {s.trainees} in training</Tooltip></CircleMarker>
            ))}
            {layers.has('trades') && data.states.filter(s => s.trades.length > 0).map(s => (
              <CircleMarker key={`t-${s.state}`} center={[s.center[0] - 0.35, s.center[1] + 0.35]} radius={5 + 2 * s.trades.length} pathOptions={{ color: '#6b4fbb', fillColor: '#8e75d6', fillOpacity: 0.7, weight: 1 }}
                eventHandlers={{ click: () => setStateSel(s.state) }}>
                <Tooltip>{s.state}: {s.trades.length} trade{s.trades.length === 1 ? '' : 's'} running ({s.trades.join(', ')})</Tooltip></CircleMarker>
            ))}
            {layers.has('schools') && placed.map(({ s, pos }) => (
              <CircleMarker key={s._id} center={pos} radius={6} pathOptions={{ color: '#fff', weight: 1.5, fillColor: layers.has('condition') ? COND[s.condition || ''] : '#0e2a47', fillOpacity: 1 }}
                eventHandlers={{ click: () => setStateSel(s.state) }}>
                <Tooltip><strong>{s.name}</strong><br />{s.code} · {s.state}{s.lga ? `, ${s.lga}` : ''}<br />Condition: {s.condition || 'not rated'} · {s.workshopCount ?? '—'} workshops<br />Trades: {s.trades.join(', ') || '—'}{s.approximate && <><br /><em>Location approximate (state centre)</em></>}</Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
        )}
      </div>
    </div>
  );
}
