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
};
export const statusLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
