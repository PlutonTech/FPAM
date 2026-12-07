import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

// Building Training & Maintenance division workspace: the Capacity
// Development Registry, with the spec's section navigation: Dashboard, Schools,
// Programmes, People (phase 1); Assessment (phase 2: cohorts, attendance,
// results); Certificates (phase 3: verification, skills passports); Reports
// (phase 4: report centre, outcomes & skills gaps, skills map); and Assets,
// the division's maintenance work.
const SECTIONS: [string, string, string][] = [
  ['', 'Dashboard', 'fa-gauge'],
  ['schools', 'Schools', 'fa-school'],
  ['programmes', 'Programmes', 'fa-book-open'],
  ['people', 'People', 'fa-users'],
  ['assessment', 'Assessment', 'fa-clipboard-check'],
  ['certificates', 'Certificates', 'fa-certificate'],
  ['assets', 'Assets', 'fa-building'],
  ['reports', 'Reports', 'fa-chart-column'],
];

export default function RegistryLayout() {
  return (
    <div className="page">
      <header className="page-header" style={{ marginBottom: 10 }}>
        <div><h1 className="page-title">Building Training &amp; Maintenance</h1>
          <div className="page-sub">Capacity Development Registry: training schools, programmes, trainers and trainees, cohorts and assessment, certificates, reports and the division's maintenance work</div></div>
      </header>
      <nav className="cdr-nav card" aria-label="Registry sections">
        {SECTIONS.map(([to, label, icon]) => (
          <NavLink key={label} to={to ? `/btm/${to}` : '/btm'} end={!to} className={({ isActive }) => `cdr-nav-item${isActive ? ' active' : ''}`}>
            <i className={`fa-solid ${icon}`} /> {label}
          </NavLink>
        ))}
      </nav>
      <Suspense fallback={<div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>}><Outlet /></Suspense>
    </div>
  );
}
