import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as cdr from '../../api/cdr';
import { errorMessage } from '../../api/client';
import type { CohortDetail } from '../../api/cdr';

// Printable trainee cards for QR attendance: name, registry ID and a QR code
// holding only the ID (no personal data in the code itself).
export default function CohortCards() {
  const { id = '' } = useParams();
  const [d, setD] = useState<CohortDetail | null>(null);
  const [qr, setQr] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  useEffect(() => {
    cdr.getCohort(id).then(async r => {
      setD(r);
      const { default: QRCode } = await import('qrcode');
      const out: Record<string, string> = {};
      for (const t of r.trainees) out[t._id] = await QRCode.toDataURL(t.code, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
      setQr(out);
    }).catch(err => setError(errorMessage(err)));
  }, [id]);
  if (error) return <div className="card empty-state"><div className="empty-title">Could not load the cohort</div><div className="empty-sub">{error}</div></div>;
  if (!d) return <div className="card loading"><i className="fa-solid fa-spinner fa-spin" /> Loading…</div>;
  return (
    <>
      <div className="card cdr-detail-head no-print">
        <div><div className="cell-sub"><Link to={`/btm/assessment/cohorts/${d.cohort._id}`}>{d.cohort.name}</Link> / QR cards</div>
          <h2 style={{ margin: '4px 0' }}>Trainee QR cards</h2>
          <div className="cell-sub">Print, cut out and hand each trainee their card. Scanning it at a live session marks them present.</div></div>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()} disabled={Object.keys(qr).length < d.trainees.length}><i className="fa-solid fa-print" /> Print</button>
      </div>
      <div className="qr-cards">{d.trainees.map(t => (
        <div key={t._id} className="qr-card">
          {qr[t._id] ? <img src={qr[t._id]} alt={`QR code for ${t.code}`} /> : <div className="qr-card-ph" />}
          <div>
            <div className="qr-card-org">FPAM · Building Training &amp; Maintenance</div>
            <div className="qr-card-name">{t.name}</div>
            <div className="mono">{t.code}</div>
            <div className="qr-card-sub">{d.cohort.name} · {d.school?.name}</div>
          </div>
        </div>
      ))}</div>
    </>
  );
}
