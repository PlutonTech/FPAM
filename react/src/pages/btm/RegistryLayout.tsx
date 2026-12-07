import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

// Building Training & Maintenance division workspace: the Capacity
// Development Registry, with the spec's section navigation. Phase 1 builds
// Dashboard, Schools, Programmes and People; Assets holds the division's
// maintenance work; Assessment, Certificates and Reports follow in later phases.
const SECTIONS: [string, string, string, boolean?][] = [
  ['', 'Dashboard', 'fa-gauge'],
  ['schools', 'Schools', 'fa-school'],
  ['programmes', 'Programmes', 'fa-book-open'],
  ['people', 'People', 'fa-users'],
  ['assessment', 'Assessment', 'fa-clipboard-check', true],
  ['certificates', 'Certificates', 'fa-certificate', true],
  ['assets', 'Assets', 'fa-building'],
  ['reports', 'Reports', 'fa-chart-column', true],
];

export default function RegistryLayout() {
  return (
    <div className="page">
      <header className="page-header" style={{ marginBottom: 10 }}>
        <div><h1 className="page-title">Building Training &amp; Maintenance</h1>
          <div className="page-sub">Capacity Development Registry: training schools, programmes, trainers and trainees, and the division's maintenance work</div></div>
      </header>
      <nav className="cdr-nav card" aria-label="Registry sections">
        {SECTIONS.map(([to, label, icon, later]) => (
          <NavLink key={label} to={to ? `/btm/${to}` : '/btm'} end={!to} className={({ isActive }) => `cdr-nav-item${isActive ? ' active' : ''}${later ? ' later' : ''}`}>
            <i className={`fa-solid ${icon}`} /> {label}{later && <span className="nav-soon-tag">Soon</span>}
          </NavLink>
        ))}
      </nav>
      <Suspense fallback={<div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>}><Outlet /></Suspense>
    </div>
  );
}

const LATER: Record<string, [string, string, string[]]> = {
  assessment: ['Assessment', 'Phase 2', ['Cohorts, sessions and QR attendance (works offline)', 'Scoring each competency criterion with evidence', 'Assessor sign-off; results locked after sign-off, amendments need a reason and supervisor approval']],
  certificates: ['Certificates', 'Phase 3', ['Eligibility check → approval by the division head → generated certificate with QR code', 'Public verification page (valid or revoked)', "Trainee skills passport link that staff can revoke"]],
  reports: ['Reports', 'Phase 4', ['Report centre with fixed KPI definitions', 'Draft → review → approved trail', 'PDF, Excel and CSV exports; graduate outcomes and skills gaps; national skills map layers']],
};

export function ComingSoon({ section }: { section: keyof typeof LATER }) {
  const [title, phase, items] = LATER[section];
  return (
    <div className="card empty-state" style={{ textAlign: 'left', alignItems: 'flex-start', padding: 24 }}>
      <div className="empty-title"><i className="fa-solid fa-person-digging" /> {title} arrives in {phase}</div>
      <ul style={{ marginTop: 10 }}>{items.map(i => <li key={i}>{i}</li>)}</ul>
      <div className="cell-sub">It builds on the schools, programmes, competencies and people registered now.</div>
    </div>
  );
}
