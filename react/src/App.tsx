import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { rmsPublicRoutes, rmsStaffRoutes } from '@rms-routes';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider } from './components/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordPages';
import { BASENAME, LOGIN_URL } from './config';

// Pages load on demand so the first visit stays fast.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const RegistryPage = lazy(() => import('./pages/registry/RegistryPage'));
const AssetViewPage = lazy(() => import('./pages/asset-view/AssetViewPage'));
const CapturePage = lazy(() => import('./pages/capture/CapturePage'));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage'));
const InspectionsPage = lazy(() => import('./pages/inspections/InspectionsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const UsersPage = lazy(() => import('./pages/users/UsersPage'));
const FormRequestsPage = lazy(() => import('./pages/forms/FormRequestsPage'));
const OcrPage = lazy(() => import('./pages/OcrPage'));
const ExcelImportPage = lazy(() => import('./pages/ExcelImportPage'));
const FileDbPage = lazy(() => import('./pages/FileDbPage'));
const AuditPage = lazy(() => import('./pages/AuditPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const GuidelinesPage = lazy(() => import('./pages/guidelines/GuidelinesPage'));
const MePage = lazy(() => import('./pages/me/MePage'));
const PortalPage = lazy(() => import('./pages/portal/PortalPage'));
const MfaPage = lazy(() => import('./pages/MfaPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const DataQualityPage = lazy(() => import('./pages/DataQualityPage'));
const SystemHealthPage = lazy(() => import('./pages/SystemHealthPage'));
const ScanPage = lazy(() => import('./pages/ScanPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const BtmPage = lazy(() => import('./pages/btm/BtmPage'));
const RegistryLayout = lazy(() => import('./pages/btm/RegistryLayout'));
const RegistryDashboard = lazy(() => import('./pages/btm/RegistryDashboard'));
const SchoolsList = lazy(() => import('./pages/btm/Schools').then(m => ({ default: m.SchoolsList })));
const SchoolDetail = lazy(() => import('./pages/btm/Schools').then(m => ({ default: m.SchoolDetail })));
const Programmes = lazy(() => import('./pages/btm/Programmes'));
const People = lazy(() => import('./pages/btm/People'));
const Assessment = lazy(() => import('./pages/btm/Assessment'));
const CohortDetail = lazy(() => import('./pages/btm/CohortDetail'));
const CohortCards = lazy(() => import('./pages/btm/CohortCards'));
const LiveSession = lazy(() => import('./pages/btm/LiveSession'));
const AssessCohort = lazy(() => import('./pages/btm/AssessCohort'));
const Certificates = lazy(() => import('./pages/btm/Certificates'));
const VerifyPage = lazy(() => import('./pages/VerifyPage').then(m => ({ default: m.VerifyPage })));
const PassportPage = lazy(() => import('./pages/VerifyPage').then(m => ({ default: m.PassportPage })));
const ComingSoon = lazy(() => import('./pages/btm/RegistryLayout').then(m => ({ default: m.ComingSoon })));
const SchoolPortalPage = lazy(() => import('./pages/SchoolPortalPage'));
const PdfToolsPage = lazy(() => import('./pages/PdfToolsPage'));
const NewsAdminPage = lazy(() => import('./pages/NewsAdminPage'));

// MDA Agents only ever see the compliance portal; staff never see it.
const MDA_AGENT = 'MDA Agent';

function RequireAuth({ children, portal }: { children: ReactNode; portal?: boolean }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    // Embedded in the public site: its own login page handles sign-in.
    if (LOGIN_URL) { window.location.replace(LOGIN_URL); return null; }
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (!portal && user.role === MDA_AGENT) return <Navigate to="/portal" replace />;
  if (portal && user.role !== MDA_AGENT) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function ExternalLogin() {
  window.location.replace(LOGIN_URL);
  return null;
}

const pageLoading = <div className="page loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;

export default function App() {
  return (
    <BrowserRouter basename={BASENAME}>
      <AuthProvider>
        <ToastProvider>
          <ErrorBoundary>
          <Routes>
            <Route path="/login" element={LOGIN_URL ? <ExternalLogin /> : <LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/mfa" element={<Suspense fallback={pageLoading}><MfaPage /></Suspense>} />
            <Route path="/privacy" element={<Suspense fallback={pageLoading}><PrivacyPage /></Suspense>} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            {/* Printed asset QR labels point here; public for anyone who scans one. */}
            <Route path="/a/:id" element={<Suspense fallback={pageLoading}><ScanPage /></Suspense>} />
            {/* Training schools apply to the BTM registry; the token in the link is their key. */}
            <Route path="/school-portal" element={<Suspense fallback={pageLoading}><SchoolPortalPage /></Suspense>} />
            <Route path="/verify" element={<Suspense fallback={pageLoading}><VerifyPage /></Suspense>} />
            <Route path="/verify/:ref" element={<Suspense fallback={pageLoading}><VerifyPage /></Suspense>} />
            <Route path="/passport/:token" element={<Suspense fallback={pageLoading}><PassportPage /></Suspense>} />
            <Route path="/school-portal/:token" element={<Suspense fallback={pageLoading}><SchoolPortalPage /></Suspense>} />
            {/* Revenue Management System prototype (absent when VITE_RMS=off) */}
            {rmsPublicRoutes(pageLoading)}
            <Route path="/portal" element={<RequireAuth portal><Suspense fallback={pageLoading}><PortalPage /></Suspense></RequireAuth>} />
            <Route element={<RequireAuth><Layout /></RequireAuth>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="map" element={<MapPage />} />
              <Route path="assets" element={<RegistryPage />} />
              <Route path="assets/:id" element={<AssetViewPage />} />
              <Route path="capture" element={<CapturePage />} />
              <Route path="approvals" element={<ApprovalsPage />} />
              <Route path="inspections" element={<InspectionsPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="form-requests" element={<FormRequestsPage />} />
              <Route path="ocr" element={<OcrPage />} />
              <Route path="excel" element={<ExcelImportPage />} />
              <Route path="filedb" element={<FileDbPage />} />
              <Route path="audit" element={<AuditPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="guidelines" element={<GuidelinesPage />} />
              <Route path="me" element={<MePage />} />
              <Route path="data-quality" element={<DataQualityPage />} />
              <Route path="system" element={<SystemHealthPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="btm" element={<RegistryLayout />}>
                <Route index element={<RegistryDashboard />} />
                <Route path="schools" element={<SchoolsList />} />
                <Route path="schools/:id" element={<SchoolDetail />} />
                <Route path="programmes" element={<Programmes />} />
                <Route path="people" element={<People />} />
                <Route path="assessment" element={<Assessment />} />
                <Route path="assessment/cohorts/:id" element={<CohortDetail />} />
                <Route path="assessment/cohorts/:id/assess" element={<AssessCohort />} />
                <Route path="assessment/cohorts/:id/cards" element={<CohortCards />} />
                <Route path="assessment/sessions/:id" element={<LiveSession />} />
                <Route path="certificates" element={<Certificates />} />
                <Route path="assets" element={<BtmPage />} />
                <Route path="reports" element={<ComingSoon section="reports" />} />
              </Route>
              <Route path="pdf-tools" element={<PdfToolsPage />} />
              <Route path="news" element={<NewsAdminPage />} />
              {rmsStaffRoutes()}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
          </ErrorBoundary>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
