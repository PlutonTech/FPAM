import { api, authedBlobUrl } from './client';

// Building Training & Maintenance Capacity Development Registry (BTM-CDR).
const enc = encodeURIComponent;
const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : '';
};

export const SCHOOL_STATUSES = ['draft', 'pending', 'verified', 'rejected', 'suspended'] as const;
export type SchoolStatus = typeof SCHOOL_STATUSES[number];
export const OWNERSHIP = ['Federal', 'State', 'Local Government', 'Private', 'NGO / Faith-based'] as const;
export const CONDITIONS = ['Good', 'Fair', 'Poor', 'Critical'] as const;
export const ACCESSIBILITY = ['Full', 'Partial', 'None'] as const;
export const DOC_KINDS: [string, string][] = [['site_plan', 'Site plan'], ['accreditation', 'Accreditation'], ['ownership', 'Ownership evidence'], ['photo', 'Photo'], ['other', 'Other']];

export interface CdrFile { fileId: string; name: string; kind: string; size?: number; mimeType?: string; at?: string }
export interface HistoryItem { status: string; note: string; by: string; at: string }
export interface SchoolFields {
  name: string; ownership: string; institutionType: string; accreditationBody: string; accreditationNumber: string; yearEstablished?: number | '';
  state: string; lga: string; address: string; location?: { lat: number; lng: number } | null; assetId?: string;
  buildingType: string; workshopCount?: number | ''; powerSource: string; waterAccess: string; accessibility: string; condition: string;
  traineeCapacity?: number | ''; trainerCount?: number | ''; trades: string[];
  contact: { headName: string; headTitle: string; phone: string; email: string };
}
export interface School extends SchoolFields {
  _id: string; code: string | null; status: SchoolStatus; source: 'portal' | 'staff';
  documents: CdrFile[]; history: HistoryItem[]; declaration?: { name: string; at: string } | null;
  verification?: { byName?: string; at?: string; note?: string }; lastVerifiedAt?: string; createdAt: string; updatedAt: string;
}
export type SchoolRow = Pick<School, '_id' | 'code' | 'name' | 'state' | 'lga' | 'status' | 'source' | 'ownership' | 'condition' | 'workshopCount' | 'traineeCapacity' | 'trainerCount' | 'trades' | 'lastVerifiedAt' | 'updatedAt'>;

export interface Summary {
  schools: Record<'verified' | 'pending' | 'draft' | 'rejected' | 'suspended', number>;
  programmes: { published: number; draft: number };
  trainers: { verified: number; pending: number; expiringSoon: number };
  trainees: { active: number };
  zones: { zone: string; schools: number; trainees: number }[];
  condition: Record<'Good' | 'Fair' | 'Poor' | 'Critical', number>;
  alerts: { level: 'critical' | 'warning' | 'notice'; text: string; link: string }[];
  cohorts: { running: number; planning: number; completed: number };
  certificates: { issued: number; requested: number; revoked: number };
  attendanceRate: number | null; completionRate: number | null;
  canManage: boolean; canVerify: boolean;
  options: { states: string[] };
}
export interface CurriculumVersion { version: number; units: { title: string; hours?: number }[]; competencies: string[]; note: string; by: string; at: string }
export interface Programme {
  _id: string; tradeCode: string; name: string; trade: string; level: string; totalHours?: number; delivery: string; assessmentMode: string;
  status: 'draft' | 'published' | 'retired'; curriculum: CurriculumVersion[]; updatedAt: string;
}
export interface Competency { _id: string; code: string; title: string; tradeCode: string; knowledge: string; criteria: string[]; tools: string; hse: string; assessment: string; status: 'active' | 'retired' }
export interface Person {
  _id: string; code: string; kind: 'trainer' | 'trainee'; name: string; state: string; schoolId: string | null; schoolName?: string;
  trades: string[]; status: string; licenceExpiry?: string; enrolledAt?: string; updatedAt: string; evidenceCount?: number;
  // Only for people who can manage the registry:
  gender?: string; phone?: string; email?: string; idNumber?: string; licenceNumber?: string;
  consent?: { given: boolean; at?: string; by?: string }; evidence?: CdrFile[]; history?: HistoryItem[];
}

export const summary = () => api<Summary>('/cdr/summary');

export const listSchools = (p: { status?: string; state?: string; trade?: string; q?: string } = {}) =>
  api<{ schools: SchoolRow[] }>(`/cdr/schools${qs(p)}`).then(r => r.schools);
export const getSchool = (id: string) =>
  api<{ school: School; counts: { trainers: number; trainees: number }; canManage: boolean; canVerify: boolean }>(`/cdr/schools/${enc(id)}`);
export const createSchool = (body: Partial<SchoolFields>) => api<{ school: School }>('/cdr/schools', { method: 'POST', body: body as Record<string, unknown> });
export const updateSchool = (id: string, body: Partial<SchoolFields>) => api<{ school: School }>(`/cdr/schools/${enc(id)}`, { method: 'PATCH', body: body as Record<string, unknown> });
export const submitSchool = (id: string) => api<{ school: School }>(`/cdr/schools/${enc(id)}/submit`, { method: 'POST' });
export const verifySchool = (id: string, decision: 'verified' | 'rejected', note: string) =>
  api<{ school: School }>(`/cdr/schools/${enc(id)}/verify`, { method: 'POST', body: { decision, note } });
export const suspendSchool = (id: string, note: string) => api<{ school: School }>(`/cdr/schools/${enc(id)}/suspend`, { method: 'POST', body: { note } });
export const uploadSchoolDoc = (id: string, file: File, kind: string) => {
  const fd = new FormData(); fd.append('file', file); fd.append('kind', kind);
  return api<{ documents: CdrFile[] }>(`/cdr/schools/${enc(id)}/documents`, { method: 'POST', body: fd });
};
export const removeSchoolDoc = (id: string, fileId: string) => api<{ documents: CdrFile[] }>(`/cdr/schools/${enc(id)}/documents/${enc(fileId)}`, { method: 'DELETE' });
export const schoolDocUrl = (id: string, fileId: string) => authedBlobUrl(`/cdr/schools/${enc(id)}/documents/${enc(fileId)}`);

export const listProgrammes = () => api<{ programmes: Programme[]; starters: string[] }>('/cdr/programmes');
export const getProgramme = (id: string) => api<{ programme: Programme; competencies: Competency[] }>(`/cdr/programmes/${enc(id)}`);
export const createProgramme = (body: Record<string, unknown>) => api<{ programme: Programme }>('/cdr/programmes', { method: 'POST', body });
export const updateProgramme = (id: string, body: Record<string, unknown>) => api<{ programme: Programme }>(`/cdr/programmes/${enc(id)}`, { method: 'PATCH', body });
export const addCurriculum = (id: string, body: { units: { title: string; hours?: number | '' }[]; competencies: string[]; note: string }) =>
  api<{ programme: Programme }>(`/cdr/programmes/${enc(id)}/curriculum`, { method: 'POST', body });
export const setProgrammeStatus = (id: string, status: Programme['status']) => api<{ programme: Programme }>(`/cdr/programmes/${enc(id)}/status`, { method: 'POST', body: { status } });
export const addStarterProgrammes = () => api<{ added: number }>('/cdr/programmes/starters', { method: 'POST' });

export const listCompetencies = (tradeCode = '') => api<{ competencies: Competency[] }>(`/cdr/competencies${qs({ tradeCode })}`).then(r => r.competencies);
export const createCompetency = (body: Record<string, unknown>) => api<{ competency: Competency }>('/cdr/competencies', { method: 'POST', body });
export const updateCompetency = (id: string, body: Record<string, unknown>) => api<{ competency: Competency }>(`/cdr/competencies/${enc(id)}`, { method: 'PATCH', body });

export const listPeople = (p: { kind?: string; status?: string; schoolId?: string; q?: string; expiring?: string } = {}) =>
  api<{ people: Person[] }>(`/cdr/people${qs(p)}`).then(r => r.people);
export const getPerson = (id: string) => api<{ person: Person; canManage: boolean; canVerify: boolean }>(`/cdr/people/${enc(id)}`);
export const createPerson = (body: Record<string, unknown>) => api<{ person: Person }>('/cdr/people', { method: 'POST', body });
export const updatePerson = (id: string, body: Record<string, unknown>) => api<{ person: Person }>(`/cdr/people/${enc(id)}`, { method: 'PATCH', body });
export const verifyTrainer = (id: string, status: 'verified' | 'suspended', note: string) =>
  api<{ person: Person }>(`/cdr/people/${enc(id)}/verify`, { method: 'POST', body: { status, note } });
export const uploadEvidence = (id: string, file: File, kind: string) => {
  const fd = new FormData(); fd.append('file', file); fd.append('kind', kind);
  return api<{ evidence: CdrFile[] }>(`/cdr/people/${enc(id)}/evidence`, { method: 'POST', body: fd });
};
export const evidenceUrl = (id: string, fileId: string) => authedBlobUrl(`/cdr/people/${enc(id)}/evidence/${enc(fileId)}`);

// ── Phase 2: cohorts, sessions & attendance, assessment ──
export type CohortStatus = 'planning' | 'published' | 'completed' | 'cancelled';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';
export interface Attendance { present: number; late: number; absent: number; excused: number; sessions: number; rate: number | null }
export interface CohortRow {
  _id: string; code: string; name: string; status: CohortStatus; tradeCode: string; state: string; programmeName: string; schoolName: string;
  trainees: number; trainers: number; startDate?: string; endDate?: string; attendanceRate: number | null; sessionsHeld: number;
}
export interface Cohort {
  _id: string; code: string; name: string; status: CohortStatus; programmeId: string; tradeCode: string; schoolId: string; state: string;
  trainerIds: string[]; traineeIds: string[]; startDate?: string; endDate?: string; curriculumVersion?: number; competencies: string[]; history: HistoryItem[];
}
export interface SessionRow {
  _id: string; cohortId: string; date: string; start: string; end: string; topic: string; lateAfter: number;
  status: 'scheduled' | 'live' | 'closed'; openedAt?: string; closedAt?: string; counts: Partial<Record<AttendanceStatus, number>>;
}
export interface Mark { personId: string; code: string; status: AttendanceStatus; method: 'qr' | 'manual' | 'auto'; at: string; by: string; note: string; clientId: string }
export interface Session extends Omit<SessionRow, 'counts'> { attendance: Mark[] }
export interface PersonLite { _id: string; name: string; code: string; status?: string; kind?: string }
export interface CohortDetail {
  cohort: Cohort;
  programme: { _id: string; name: string; tradeCode: string; status: string; level: string; curriculumVersion: number | null } | null;
  school: { _id: string; name: string; code: string; status: string; state: string } | null;
  competencies: { code: string; title: string }[];
  trainers: PersonLite[];
  trainees: (PersonLite & { attendance: Attendance | null; competent: number })[];
  sessions: SessionRow[];
  canManage: boolean; canVerify: boolean;
}
export interface Amendment {
  _id: string; reason: string; proposed: { scores: number[]; outcome: string; notes: string }; status: 'pending' | 'approved' | 'rejected';
  requestedBy: { id: string; name: string; at: string }; decidedBy?: { id: string; name: string; at: string }; decisionNote: string;
}
export interface Result {
  _id: string; cohortId: string; personId: string; personCode: string; competencyCode: string;
  criteria: { text: string; score: number | null }[]; notes: string; outcome: '' | 'competent' | 'not_yet_competent'; status: 'draft' | 'signed';
  evidence: CdrFile[]; signedBy?: { id: string; name: string; at: string }; amendments: Amendment[]; history: HistoryItem[]; updatedAt: string;
}
export interface MarkIn { clientId: string; code?: string; personId?: string; status?: AttendanceStatus; method: 'qr' | 'manual'; at: string; note?: string }
export interface MarkOut { clientId: string; code: string; ok: boolean; name?: string; status?: AttendanceStatus; error?: string; duplicate?: boolean; already?: boolean }

export const listCohorts = (p: { status?: string; schoolId?: string; personId?: string } = {}) =>
  api<{ cohorts: CohortRow[]; pendingAmendments: number; canManage: boolean; canVerify: boolean }>(`/cdr/cohorts${qs(p)}`);
export const getCohort = (id: string) => api<CohortDetail>(`/cdr/cohorts/${enc(id)}`);
export const createCohort = (body: Record<string, unknown>) => api<{ cohort: Cohort }>('/cdr/cohorts', { method: 'POST', body });
export const updateCohort = (id: string, body: Record<string, unknown>) => api<{ cohort: Cohort }>(`/cdr/cohorts/${enc(id)}`, { method: 'PATCH', body });
export const setCohortStatus = (id: string, status: CohortStatus, note = '') => api<{ cohort: Cohort }>(`/cdr/cohorts/${enc(id)}/status`, { method: 'POST', body: { status, note } });
export const addSessions = (id: string, body: { date: string; start: string; end: string; topic: string; lateAfter: number; weeks: number }) =>
  api<{ sessions: Session[] }>(`/cdr/cohorts/${enc(id)}/sessions`, { method: 'POST', body });
export const removeSession = (id: string) => api<{ ok: boolean }>(`/cdr/sessions/${enc(id)}`, { method: 'DELETE' });
export const getSession = (id: string) =>
  api<{ session: Session; cohort: { _id: string; code: string; name: string; status: CohortStatus; tradeCode: string } | null; roster: PersonLite[]; canManage: boolean }>(`/cdr/sessions/${enc(id)}`);
export const startSession = (id: string) => api<{ session: Session }>(`/cdr/sessions/${enc(id)}/start`, { method: 'POST' });
export const closeSession = (id: string) => api<{ session: Session; markedAbsent: number }>(`/cdr/sessions/${enc(id)}/close`, { method: 'POST' });
export const sendMarks = (id: string, marks: MarkIn[]) =>
  api<{ results: MarkOut[]; attendance: Mark[]; status: Session['status'] }>(`/cdr/sessions/${enc(id)}/marks`, { method: 'POST', body: { marks } as unknown as Record<string, unknown> });

export const getAssessment = (cohortId: string) => api<{
  cohort: { _id: string; code: string; name: string; status: CohortStatus; tradeCode: string };
  competencies: Competency[]; trainees: PersonLite[]; results: Result[]; canManage: boolean; canVerify: boolean; me: string;
}>(`/cdr/cohorts/${enc(cohortId)}/assessment`);
export const openResult = (cohortId: string, personId: string, competencyCode: string) =>
  api<{ result: Result }>('/cdr/results', { method: 'POST', body: { cohortId, personId, competencyCode } }).then(r => r.result);
export const saveResult = (id: string, body: { scores?: (number | null)[]; outcome?: string; notes?: string }) =>
  api<{ result: Result }>(`/cdr/results/${enc(id)}`, { method: 'PATCH', body }).then(r => r.result);
export const signResult = (id: string) => api<{ result: Result }>(`/cdr/results/${enc(id)}/sign`, { method: 'POST' }).then(r => r.result);
export const uploadResultEvidence = (id: string, file: File) => {
  const fd = new FormData(); fd.append('file', file);
  return api<{ result: Result }>(`/cdr/results/${enc(id)}/evidence`, { method: 'POST', body: fd }).then(r => r.result);
};
export const removeResultEvidence = (id: string, fileId: string) => api<{ result: Result }>(`/cdr/results/${enc(id)}/evidence/${enc(fileId)}`, { method: 'DELETE' }).then(r => r.result);
export const resultEvidenceUrl = (id: string, fileId: string) => authedBlobUrl(`/cdr/results/${enc(id)}/evidence/${enc(fileId)}`);
export const requestAmendment = (id: string, body: { reason: string; scores: number[]; outcome: string; notes: string }) =>
  api<{ result: Result }>(`/cdr/results/${enc(id)}/amendments`, { method: 'POST', body }).then(r => r.result);
export const decideAmendment = (id: string, aid: string, decision: 'approved' | 'rejected', note: string) =>
  api<{ result: Result }>(`/cdr/results/${enc(id)}/amendments/${enc(aid)}/decide`, { method: 'POST', body: { decision, note } }).then(r => r.result);
export interface AmendmentRow {
  resultId: string; amendment: Amendment; competencyCode: string; cohort?: { _id: string; code: string; name: string }; trainee?: PersonLite;
  current: { scores: (number | null)[]; outcome: string; criteria: string[] };
}
export const listAmendments = (status = 'pending') => api<{ amendments: AmendmentRow[]; canVerify: boolean; me: string }>(`/cdr/amendments${qs({ status })}`);
export const personProgress = (id: string) => api<{ cohorts: CohortRow[]; attendance?: Attendance | null; competencies?: { competent: number; total: number }; results?: Pick<Result, '_id' | 'competencyCode' | 'outcome' | 'status' | 'cohortId'>[] }>(`/cdr/people/${enc(id)}/progress`);
export const OUTCOME_LABEL: Record<string, string> = { competent: 'Competent', not_yet_competent: 'Not yet competent', '': 'No outcome yet' };

// ── Phase 3: certificates & skills passport ──
export type CertStatus = 'requested' | 'issued' | 'rejected' | 'revoked';
type By = { id: string; name: string; at: string };
export interface CertificateRow {
  _id: string; number: string | null; status: CertStatus; holderName: string; personCode: string; programmeName: string; tradeCode: string;
  schoolName: string; cohortCode: string; cohortId: string; personId: string; requestedBy?: By; decidedBy?: By; issuedAt?: string; createdAt: string;
}
export interface Certificate extends CertificateRow {
  trade: string; level: string; curriculumVersion?: number; competencies: { code: string; title: string }[]; attendanceRate?: number | null;
  decisionNote: string; revokedBy?: By; revokeReason: string; history: HistoryItem[]; verifyRef: string | null;
}
export interface Eligibility { personId: string; name: string; code: string; eligible: boolean; reasons: string[]; attendanceRate: number | null; certificate: { _id: string; status: CertStatus; number?: string } | null }
export interface PassportStatus { active: boolean; createdAt: string | null; createdBy: string; detail: boolean; detailConsent: { at: string; by: string } | null; revokedAt: string | null; revokedBy: string }
export interface PublicCertificate { number: string; verifyRef: string; holderName: string; programmeName: string; trade: string; level: string; schoolName: string; issuedAt: string; status: 'valid' | 'revoked'; revokedAt?: string; competencies?: number }
export interface PublicPassport {
  name: string; code: string; asOf: string; certificates: PublicCertificate[]; competenciesVerified: number; detail: boolean;
  competencies?: { code: string; title: string }[]; training?: { programme: string; school: string; state: string; year: number | null; status: string }[];
}

export const cohortEligibility = (id: string) => api<{ trainees: Eligibility[]; minAttendance: number; canManage: boolean; canVerify: boolean }>(`/cdr/cohorts/${enc(id)}/eligibility`);
export const requestCertificates = (cohortId: string, personIds: string[]) =>
  api<{ created: number; skipped: { personId: string; name: string; reasons: string[] }[] }>('/cdr/certificates', { method: 'POST', body: { cohortId, personIds } });
export const listCertificates = (p: { status?: string; cohortId?: string; personId?: string; q?: string } = {}) =>
  api<{ certificates: CertificateRow[]; counts: Partial<Record<CertStatus, number>>; canManage: boolean; canVerify: boolean; me: string }>(`/cdr/certificates${qs(p)}`);
export const getCertificate = (id: string) => api<{ certificate: Certificate; canManage: boolean; canVerify: boolean; me: string }>(`/cdr/certificates/${enc(id)}`);
export const decideCertificate = (id: string, decision: 'approved' | 'rejected', note: string) =>
  api<{ certificate: Certificate }>(`/cdr/certificates/${enc(id)}/decide`, { method: 'POST', body: { decision, note } }).then(r => r.certificate);
export const revokeCertificate = (id: string, reason: string) =>
  api<{ certificate: Certificate }>(`/cdr/certificates/${enc(id)}/revoke`, { method: 'POST', body: { reason } }).then(r => r.certificate);
export const passportStatus = (id: string) => api<{ passport: PassportStatus }>(`/cdr/people/${enc(id)}/passport`).then(r => r.passport);
export const createPassportLink = (id: string) => api<{ token: string; passport: PassportStatus }>(`/cdr/people/${enc(id)}/passport`, { method: 'POST' });
export const revokePassportLink = (id: string) => api<{ passport: PassportStatus }>(`/cdr/people/${enc(id)}/passport/revoke`, { method: 'POST' }).then(r => r.passport);
export const setPassportDetail = (id: string, detail: boolean) => api<{ passport: PassportStatus }>(`/cdr/people/${enc(id)}/passport`, { method: 'PATCH', body: { detail } }).then(r => r.passport);
export const verifyCertificate = (ref: string) => api<{ certificate: PublicCertificate }>(`/public/verify/certificate/${enc(ref)}`).then(r => r.certificate);
export const getPassport = (token: string) => api<{ passport: PublicPassport }>(`/public/verify/passport/${enc(token)}`).then(r => r.passport);
// Public links (work in the embedded build under /app/ and in local dev).
export const publicUrl = (path: string) => `${location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;
export const verifyUrl = (ref: string) => publicUrl(`/verify/${ref}`);
export const passportUrl = (token: string) => publicUrl(`/passport/${token}`);
export const CERT_LABEL: Record<CertStatus, string> = { requested: 'Awaiting approval', issued: 'Issued', rejected: 'Rejected', revoked: 'Revoked' };

// ── Phase 4: outcomes, skills gaps, skills map, governed reports ──
export interface Kpi { key: string; label: string; unit: string; value: number | null; definition: string; owner: string; refresh: string; version: string; detail?: string }
export interface Outcomes {
  counts: { followedUp: number; reached: number; due: number; dueReached: number };
  kpis: Kpi[]; byStatus: { status: string; n: number }[]; byChannel: { channel: string; n: number }[];
  zones: { zone: string; reached: number; employed: number; self_employed: number }[];
  funnel: { zone: string; enrolled: number; certified: number }[]; canManage: boolean;
}
export interface Graduate {
  personId: string; name: string; code: string; state: string; phone?: string; email?: string; certificate: string; programme: string;
  issuedAt: string; dueAt: string; due: boolean; last: { status: string; round: string; channel: string; contactedAt: string } | null; followUps: number;
}
export interface Demand { _id: string; trade: string; tradeCode: string; state: string; workersNeeded: number; level: 'High' | 'Medium' | 'Low'; source: string; period: string; note: string; updatedAt: string }
export interface Gap { trade: string; state: string; workersNeeded: number; certified: number; inTraining: number; gap: number; intensity: number; level: 'High' | 'Medium' | 'Low'; priority: string; sources: string[] }
export interface MapState {
  state: string; center: [number, number]; zone: string; schools: number; trainees: number; skilled: number; trades: string[];
  condition: Record<'Good' | 'Fair' | 'Poor' | 'Critical', number>; demand: number; gap: number; gapIntensity: number | null;
}
export interface MapSchool { _id: string; code: string; name: string; state: string; lga: string; condition: string; status: string; trades: string[]; traineeCapacity?: number; workshopCount?: number; lat: number | null; lng: number | null; approximate: boolean }
export type ReportStatus = 'draft' | 'review' | 'approved';
export interface ReportTable { title: string; columns: string[]; rows: (string | number | null)[][] }
export interface ReportRun {
  _id: string; reportKey: string; title: string; period: { from?: string; to?: string; label: string }; status: ReportStatus; definitionVersion: string;
  generatedBy?: By; submittedBy?: By; approvedBy?: By; createdAt: string; updatedAt: string;
}
export interface ReportFull extends ReportRun { data: { kpis: Kpi[]; tables: ReportTable[]; notes?: string[]; generatedAt: string; definitionsVersion: string }; history: HistoryItem[] }
export interface ReportType { key: string; title: string; description: string; latest: ReportRun | null }

export const getOutcomes = (p: { from?: string; to?: string } = {}) => api<Outcomes>(`/cdr/outcomes${qs(p)}`);
export const dueGraduates = (all = false) => api<{ graduates: Graduate[]; canManage: boolean }>(`/cdr/followups/due${all ? '?all=1' : ''}`);
export const recordFollowUp = (body: Record<string, unknown>) => api<{ followUp: unknown }>('/cdr/followups', { method: 'POST', body });
export const listDemand = () => api<{ demand: Demand[] }>('/cdr/demand').then(r => r.demand);
export const addDemand = (body: Record<string, unknown>) => api<{ demand: Demand }>('/cdr/demand', { method: 'POST', body });
export const removeDemand = (id: string) => api<{ ok: boolean }>(`/cdr/demand/${enc(id)}`, { method: 'DELETE' });
export const getGaps = () => api<{ gaps: Gap[]; canManage: boolean }>('/cdr/gaps');
export const getSkillsMap = (p: { trade?: string; status?: string } = {}) => api<{ schools: MapSchool[]; states: MapState[]; nationalGaps: Gap[] }>(`/cdr/map${qs(p)}`);
export const reportCatalogue = () => api<{ reports: ReportType[]; definitions: Kpi[]; counts: Partial<Record<ReportStatus, number>>; canManage: boolean; canApprove: boolean }>('/cdr/reports/catalogue');
export const listReports = (reportKey = '') => api<{ reports: ReportRun[] }>(`/cdr/reports${qs({ reportKey })}`).then(r => r.reports);
export const generateReport = (body: { reportKey: string; from?: string; to?: string; label?: string }) => api<{ report: ReportFull }>('/cdr/reports', { method: 'POST', body }).then(r => r.report);
export const getReport = (id: string) => api<{ report: ReportFull; canManage: boolean; canApprove: boolean; me: string }>(`/cdr/reports/${enc(id)}`);
export const submitReport = (id: string) => api<{ report: ReportFull }>(`/cdr/reports/${enc(id)}/submit`, { method: 'POST' }).then(r => r.report);
export const decideReport = (id: string, decision: 'approved' | 'returned', note: string) => api<{ report: ReportFull }>(`/cdr/reports/${enc(id)}/decide`, { method: 'POST', body: { decision, note } }).then(r => r.report);
export const deleteReport = (id: string) => api<{ ok: boolean }>(`/cdr/reports/${enc(id)}`, { method: 'DELETE' });
export const FOLLOWUP_LABEL: Record<string, string> = { employed: 'Employed', self_employed: 'Self-employed', further_training: 'Further training', unemployed: 'Not working', unreachable: 'Not reached' };
export const CHANNEL_LABEL: Record<string, string> = { sms: 'SMS', call_centre: 'Call centre', employer_survey: 'Employer survey', in_person: 'In person' };
export const fmtKpi = (k: Pick<Kpi, 'value' | 'unit'>) => (k.value === null || k.value === undefined ? '—' : k.unit === '%' ? `${k.value}%` : k.unit === '₦' ? `₦${Math.round(k.value).toLocaleString()}` : k.value.toLocaleString());

// ── School portal (public, token in the continue link) ──
export interface Application extends SchoolFields {
  code: string | null; status: SchoolStatus; documents: CdrFile[]; declaration: { name: string; at: string } | null;
  decisionNote: string; missing: string[]; editable: boolean; updatedAt: string;
}
export const portalMeta = () => api<{ states: string[]; trades: { code: string; name: string }[] }>('/public/schools/meta');
export const startApplication = (name: string) => api<{ token: string }>('/public/schools/applications', { method: 'POST', body: { name } });
export const getApplication = (token: string) => api<{ application: Application }>(`/public/schools/applications/${enc(token)}`).then(r => r.application);
export const saveApplication = (token: string, body: Partial<SchoolFields>) =>
  api<{ application: Application }>(`/public/schools/applications/${enc(token)}`, { method: 'PUT', body: body as Record<string, unknown> }).then(r => r.application);
export const uploadApplicationDoc = (token: string, file: File, kind: string) => {
  const fd = new FormData(); fd.append('file', file); fd.append('kind', kind);
  return api<{ application: Application }>(`/public/schools/applications/${enc(token)}/documents`, { method: 'POST', body: fd }).then(r => r.application);
};
export const removeApplicationDoc = (token: string, fileId: string) =>
  api<{ application: Application }>(`/public/schools/applications/${enc(token)}/documents/${enc(fileId)}`, { method: 'DELETE' }).then(r => r.application);
export const submitApplication = (token: string, declarationName: string) =>
  api<{ application: Application }>(`/public/schools/applications/${enc(token)}/submit`, { method: 'POST', body: { declarationName } }).then(r => r.application);

export const STATUS_TONE: Record<string, 'green' | 'blue' | 'orange' | 'warn' | 'red' | 'gray'> = {
  draft: 'gray', pending: 'warn', verified: 'green', rejected: 'red', suspended: 'orange',
  active: 'blue', completed: 'green', withdrawn: 'gray', published: 'green', retired: 'gray',
  planning: 'gray', cancelled: 'red', scheduled: 'gray', live: 'orange', closed: 'blue',
  present: 'green', late: 'warn', absent: 'red', excused: 'gray', signed: 'green',
  requested: 'warn', issued: 'green', revoked: 'red', review: 'warn', approved: 'green', returned: 'orange',
};
export const statusLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
