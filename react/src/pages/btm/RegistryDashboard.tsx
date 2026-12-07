import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import { BarList, ChartCard } from '../../components/charts';
import type { Summary } from '../../api/cdr';

// Executive dashboard for the training registry (spec: national operating
// picture by zone, alerts, facility condition).
export default function RegistryDashboard() {
  const [s, setS] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { cdr.summary().then(setS).catch(err => setError(errorMessage(err))); }, []);
  if (error) return <div className="card empty-state"><div className="empty-title">Could not load the registry</div><div className="empty-sub">{error}</div></div>;
  if (!s) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;

  const awaiting = s.schools.pending + s.trainers.pending;
  const kpis: [string, number, string, string][] = [
    ['Verified schools', s.schools.verified, 'navy', '/btm/schools?status=verified'],
    ['Active trainees', s.trainees.active, 'blue', '/btm/people?kind=trainee'],
    ['Verified trainers', s.trainers.verified, 'green', '/btm/people?kind=trainer&status=verified'],
    ['Certificates issued', s.certificates.issued, 'navy', '/btm/certificates?status=issued'],
    ['Running cohorts', s.cohorts.running, 'blue', '/btm/assessment?status=published'],
    ['Awaiting verification', awaiting, awaiting ? 'orange' : 'green', '/btm/schools?status=pending'],
  ];
  const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
  const cond = Object.entries(s.condition).map(([label, value]) => ({ label, value, color: { Good: 'var(--success)', Fair: '#d9a400', Poor: '#e07b39', Critical: 'var(--danger)' }[label] }));
  const empty = !s.schools.verified && !s.schools.pending && !s.programmes.published && !s.trainees.active;

  return (
    <>
      {empty && (
        <div className="alert alert-info"><i className="fa-solid fa-circle-info" /><div>
          The registry is empty. Start by adding programmes and trades in <Link to="/btm/programmes">Programmes</Link>, then register schools
          {' '}or share the <a href="/app/school-portal" target="_blank" rel="noreferrer">school registration portal</a> with training schools.
        </div></div>
      )}
      <div className="kpi-row cdr-kpis">
        {kpis.map(([l, v, t, to]) => (
          <Link key={l} to={to} className={`card kpi kpi-${t}`} style={{ textDecoration: 'none' }}><div className="kpi-label">{l}</div><div className="kpi-value">{v.toLocaleString()}</div></Link>
        ))}
        <Link to="/btm/assessment?low=1" className={`card kpi kpi-${s.attendanceRate !== null && s.attendanceRate < 80 ? 'orange' : 'green'}`} style={{ textDecoration: 'none' }} title="Present or late ÷ expected, closed sessions of running cohorts in the last 30 days">
          <div className="kpi-label">Attendance (30 days)</div><div className="kpi-value">{pct(s.attendanceRate)}</div></Link>
        <Link to="/btm/assessment?status=completed" className="card kpi kpi-navy" style={{ textDecoration: 'none' }} title="Trainees competent in every competency ÷ trainees enrolled, completed cohorts">
          <div className="kpi-label">Completion rate</div><div className="kpi-value">{pct(s.completionRate)}</div></Link>
      </div>
      <div className="btm-two">
        <ChartCard title="By geopolitical zone" sub="Verified schools and active trainees"
          table={s.zones.map(z => [z.zone, `${z.schools} schools · ${z.trainees} trainees`] as [string, string])}>
          <div className="cdr-zone-grid">
            <div><div className="cell-sub" style={{ marginBottom: 6 }}>Schools</div><BarList items={s.zones.map(z => ({ label: z.zone, value: z.schools }))} color="var(--navy)" /></div>
            <div><div className="cell-sub" style={{ marginBottom: 6 }}>Trainees</div><BarList items={s.zones.map(z => ({ label: z.zone, value: z.trainees }))} /></div>
          </div>
        </ChartCard>
        <div className="card">
          <div className="card-header"><div className="card-title"><i className="fa-solid fa-bell" /> Operational alerts</div></div>
          {s.alerts.length === 0 ? <div className="cell-sub" style={{ padding: 16 }}>Nothing needs attention.</div> : (
            <ul className="cdr-alerts">{s.alerts.map(a => (
              <li key={a.text}><span className={`cdr-alert-tag ${a.level}`}>{a.level.toUpperCase()}</span> <Link to={a.link}>{a.text}</Link></li>
            ))}</ul>
          )}
          <div style={{ padding: '4px 16px 16px' }}>
            <div className="cell-sub" style={{ margin: '8px 0 6px' }}>Facility condition (verified schools)</div>
            <BarList items={cond} />
          </div>
          <div className="cell-sub" style={{ padding: '0 16px 14px' }}>Completion rate = trainees competent in every competency of a completed cohort ÷ trainees enrolled in completed cohorts.</div>
        </div>
      </div>
    </>
  );
}
