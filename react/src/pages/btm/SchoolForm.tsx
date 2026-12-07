import { useRef, useState, type ReactNode } from 'react';
import { ACCESSIBILITY, CONDITIONS, DOC_KINDS, OWNERSHIP, type CdrFile, type SchoolFields } from '../../api/cdr';

// The seven-section school registration form (spec: Identity, Location,
// Infrastructure, Capacity, Contacts, Documents, Verification). Shared by the
// staff registry and the public school portal; the parent saves and supplies
// the final "Verification" step's actions.

export const STEPS = ['Identity', 'Location', 'Infrastructure', 'Capacity', 'Contacts', 'Documents', 'Verification'] as const;
const BUILDING = ['Purpose-built', 'Converted', 'Shared premises', 'Temporary structure'];
const POWER = ['Grid', 'Grid + generator', 'Solar', 'Solar + generator', 'Generator only', 'None'];
const WATER = ['Public mains', 'Borehole', 'Well', 'Water vendor', 'None'];

export const emptySchool = (): SchoolFields => ({
  name: '', ownership: '', institutionType: '', accreditationBody: '', accreditationNumber: '', yearEstablished: '',
  state: '', lga: '', address: '', location: null, buildingType: '', workshopCount: '', powerSource: '', waterAccess: '',
  accessibility: '', condition: '', traineeCapacity: '', trainerCount: '', trades: [],
  contact: { headName: '', headTitle: '', phone: '', email: '' },
});

/** Merge a loaded record over the empty shape so every input is controlled. */
export function toFields(s: Partial<SchoolFields>): SchoolFields {
  const e = emptySchool();
  return {
    ...e, ...Object.fromEntries(Object.entries(s).filter(([k]) => k in e)),
    yearEstablished: s.yearEstablished ?? '', workshopCount: s.workshopCount ?? '', traineeCapacity: s.traineeCapacity ?? '', trainerCount: s.trainerCount ?? '',
    trades: s.trades || [], contact: { ...e.contact, ...(s.contact || {}) },
  } as SchoolFields;
}

interface Props {
  value: SchoolFields;
  onChange: (v: SchoolFields) => void;
  onSave: (v: SchoolFields) => Promise<void> | void;   // called when changing section
  states: string[];
  trades: { code: string; name: string }[];
  documents: CdrFile[];
  onUpload: (file: File, kind: string) => Promise<void>;
  onRemoveDoc?: (fileId: string) => Promise<void>;
  onOpenDoc?: (fileId: string) => void;
  missing: string[];
  readOnly?: boolean;
  saving?: boolean;
  finalStep: ReactNode;
}

export default function SchoolForm({ value: v, onChange, onSave, states, trades, documents, onUpload, onRemoveDoc, onOpenDoc, missing, readOnly, saving, finalStep }: Props) {
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState('site_plan');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof SchoolFields>(k: K, val: SchoolFields[K]) => onChange({ ...v, [k]: val });
  const txt = (k: keyof SchoolFields) => (e: { target: { value: string } }) => set(k, e.target.value as never);
  const numIn = (k: keyof SchoolFields) => (e: { target: { value: string } }) => set(k, (e.target.value === '' ? '' : Number(e.target.value)) as never);
  const contact = (k: keyof SchoolFields['contact']) => (e: { target: { value: string } }) => onChange({ ...v, contact: { ...v.contact, [k]: e.target.value } });
  const go = async (n: number) => { if (!readOnly) await onSave(v); setStep(n); window.scrollTo?.(0, 0); };
  const locate = () => navigator.geolocation?.getCurrentPosition(p => set('location', { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }));
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    try { await onUpload(f, kind); } finally { setUploading(false); }
  };
  const sel = (k: keyof SchoolFields, opts: readonly string[], label: string, req = false) => (
    <div><label className="form-label">{label}{req && ' *'}</label>
      <select className="form-control" value={String(v[k] ?? '')} onChange={txt(k)}><option value="">Choose…</option>{opts.map(o => <option key={o}>{o}</option>)}</select></div>
  );

  return (
    <div className="sf">
      <ol className="sf-steps" aria-label="Sections">
        {STEPS.map((s, i) => (
          <li key={s}><button type="button" className={i === step ? 'active' : ''} onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}>{i + 1}. {s}</button></li>
        ))}
      </ol>
      <fieldset className="plain-fieldset" disabled={readOnly}>
        {step === 0 && <div className="form-grid">
          <div className="full"><label className="form-label">Name of school or training centre *</label><input className="form-control" value={v.name} onChange={txt('name')} maxLength={200} /></div>
          {sel('ownership', OWNERSHIP, 'Ownership', true)}
          <div><label className="form-label">Type of institution</label><input className="form-control" value={v.institutionType} onChange={txt('institutionType')} placeholder="e.g. Technical college, vocational centre" /></div>
          <div><label className="form-label">Accrediting body</label><input className="form-control" value={v.accreditationBody} onChange={txt('accreditationBody')} placeholder="e.g. NBTE" /></div>
          <div><label className="form-label">Accreditation number</label><input className="form-control" value={v.accreditationNumber} onChange={txt('accreditationNumber')} /></div>
          <div><label className="form-label">Year established</label><input className="form-control" type="number" min={1900} max={new Date().getFullYear()} value={v.yearEstablished ?? ''} onChange={numIn('yearEstablished')} /></div>
        </div>}
        {step === 1 && <div className="form-grid">
          {sel('state', states, 'State', true)}
          <div><label className="form-label">LGA *</label><input className="form-control" value={v.lga} onChange={txt('lga')} /></div>
          <div className="full"><label className="form-label">Address *</label><input className="form-control" value={v.address} onChange={txt('address')} maxLength={300} /></div>
          <div><label className="form-label">Latitude</label><input className="form-control" type="number" step="any" value={v.location?.lat ?? ''} onChange={e => set('location', e.target.value === '' ? null : { lat: Number(e.target.value), lng: v.location?.lng ?? 0 })} /></div>
          <div><label className="form-label">Longitude</label><input className="form-control" type="number" step="any" value={v.location?.lng ?? ''} onChange={e => set('location', e.target.value === '' ? null : { lat: v.location?.lat ?? 0, lng: Number(e.target.value) })} /></div>
          <div className="full"><button type="button" className="btn btn-ghost btn-sm" onClick={locate}><i className="fa-solid fa-location-crosshairs" /> Use my current location (when at the school)</button></div>
        </div>}
        {step === 2 && <div className="form-grid">
          {sel('buildingType', BUILDING, 'Building type')}
          <div><label className="form-label">Number of workshops *</label><input className="form-control" type="number" min={0} value={v.workshopCount ?? ''} onChange={numIn('workshopCount')} /></div>
          {sel('powerSource', POWER, 'Power source')}
          {sel('waterAccess', WATER, 'Water access')}
          {sel('accessibility', ACCESSIBILITY, 'Accessibility for people with disabilities')}
          {sel('condition', CONDITIONS, 'Overall condition', true)}
        </div>}
        {step === 3 && <div className="form-grid">
          <div><label className="form-label">Trainee capacity *</label><input className="form-control" type="number" min={0} value={v.traineeCapacity ?? ''} onChange={numIn('traineeCapacity')} /></div>
          <div><label className="form-label">Number of trainers</label><input className="form-control" type="number" min={0} value={v.trainerCount ?? ''} onChange={numIn('trainerCount')} /></div>
          <div className="full"><label className="form-label">Trades offered *</label>
            {trades.length === 0 ? <div className="cell-sub">No trades have been published yet.</div> : (
              <div className="sf-trades">{trades.map(t => (
                <label key={t.code} className="check-label"><input type="checkbox" checked={v.trades.includes(t.code)}
                  onChange={e => set('trades', e.target.checked ? [...v.trades, t.code] : v.trades.filter(x => x !== t.code))} /> {t.name} <span className="cell-sub mono">{t.code}</span></label>
              ))}</div>
            )}</div>
        </div>}
        {step === 4 && <div className="form-grid">
          <div><label className="form-label">Head of school *</label><input className="form-control" value={v.contact.headName} onChange={contact('headName')} /></div>
          <div><label className="form-label">Title</label><input className="form-control" value={v.contact.headTitle} onChange={contact('headTitle')} placeholder="e.g. Principal" /></div>
          <div><label className="form-label">Phone</label><input className="form-control" value={v.contact.phone} onChange={contact('phone')} inputMode="tel" /></div>
          <div><label className="form-label">Email</label><input className="form-control" type="email" value={v.contact.email} onChange={contact('email')} /></div>
          <div className="full cell-sub">A phone number or an email is required. Contact details are seen only by FPAM.</div>
        </div>}
        {step === 5 && <div>
          <p className="cell-sub" style={{ marginTop: 0 }}>Upload the site plan, accreditation and ownership evidence (PDF, Word or photos, up to the size limit).</p>
          {!readOnly && <div className="row" style={{ marginBottom: 12 }}>
            <select className="form-control" style={{ maxWidth: 220 }} value={kind} onChange={e => setKind(e.target.value)}>{DOC_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <button type="button" className="btn btn-secondary btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <i className={`fa-solid ${uploading ? 'fa-spinner fa-spin' : 'fa-upload'}`} /> Upload document</button>
            <input ref={fileRef} type="file" hidden accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp" onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>}
          {documents.length === 0 ? <div className="cell-sub">No documents uploaded yet.</div> : (
            <ul className="sf-docs">{documents.map(d => (
              <li key={d.fileId}><i className="fa-solid fa-file" />
                {onOpenDoc ? <button type="button" className="link-btn" onClick={() => onOpenDoc(d.fileId)}>{d.name}</button> : <span>{d.name}</span>}
                <span className="cell-sub">{DOC_KINDS.find(k => k[0] === d.kind)?.[1] || d.kind}</span>
                {!readOnly && onRemoveDoc && <button type="button" className="btn btn-ghost btn-xs" onClick={() => onRemoveDoc(d.fileId)} aria-label={`Remove ${d.name}`}><i className="fa-solid fa-xmark" /></button>}
              </li>
            ))}</ul>
          )}
        </div>}
      </fieldset>
      {step === 6 && <div>
        {missing.length > 0
          ? <div className="alert alert-warn"><i className="fa-solid fa-circle-exclamation" /><div>Still needed before submitting: <b>{missing.join(', ')}</b>.</div></div>
          : <div className="alert alert-success"><i className="fa-solid fa-circle-check" /> All required information is in.</div>}
        {finalStep}
      </div>}
      <div className="sf-nav">
        <button type="button" className="btn btn-ghost" disabled={step === 0} onClick={() => go(step - 1)}><i className="fa-solid fa-arrow-left" /> Back</button>
        <span className="cell-sub">{saving ? 'Saving…' : readOnly ? '' : 'Saved when you change section'}</span>
        {step < STEPS.length - 1 && <button type="button" className="btn btn-primary" onClick={() => go(step + 1)}>Next <i className="fa-solid fa-arrow-right" /></button>}
      </div>
    </div>
  );
}
