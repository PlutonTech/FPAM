import type { Certificate } from '../../api/cdr';
import { verifyUrl } from '../../api/cdr';

// Printable certificate (A4 landscape) with a QR code that opens the public
// verification page. Generated in the browser from the issued record.
export async function downloadCertificatePdf(c: Certificate) {
  if (!c.number || !c.verifyRef) throw new Error('Only issued certificates can be printed');
  const [{ jsPDF }, { default: QRCode }] = await Promise.all([import('jspdf'), import('qrcode')]);
  const url = verifyUrl(c.verifyRef);
  const qr = await QRCode.toDataURL(url, { margin: 0, width: 360, errorCorrectionLevel: 'M' });
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = 297, H = 210, navy: [number, number, number] = [14, 42, 71], gold: [number, number, number] = [176, 138, 46];

  doc.setDrawColor(...navy); doc.setLineWidth(2.2); doc.rect(8, 8, W - 16, H - 16);
  doc.setDrawColor(...gold); doc.setLineWidth(0.6); doc.rect(12, 12, W - 24, H - 24);

  doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
  doc.text('FEDERAL PUBLIC ASSETS MAINTENANCE DEPARTMENT', W / 2, 28, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(90, 100, 115);
  doc.text('Building Training & Maintenance · Capacity Development Registry', W / 2, 34, { align: 'center' });

  doc.setTextColor(...gold); doc.setFont('times', 'bold'); doc.setFontSize(30);
  doc.text('Certificate of Competence', W / 2, 54, { align: 'center' });
  doc.setTextColor(60, 70, 85); doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.text('This certifies that', W / 2, 68, { align: 'center' });
  doc.setTextColor(...navy); doc.setFont('times', 'bold'); doc.setFontSize(26);
  doc.text(c.holderName, W / 2, 81, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 100, 115);
  doc.text(c.personCode, W / 2, 87, { align: 'center' });
  doc.setFontSize(11); doc.setTextColor(60, 70, 85);
  doc.text('has been assessed and found competent in', W / 2, 97, { align: 'center' });
  doc.setTextColor(...navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text(c.programmeName, W / 2, 107, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(60, 70, 85);
  doc.text(`at ${c.schoolName}`, W / 2, 114, { align: 'center' });

  // Competencies (two columns, up to 12).
  const comps = c.competencies.slice(0, 12);
  doc.setFontSize(8.5); doc.setTextColor(70, 80, 95);
  const colX = [40, W / 2 + 6], top = 124;
  comps.forEach((k, i) => {
    const col = comps.length > 6 ? Math.floor(i / Math.ceil(comps.length / 2)) : 0;
    const row = comps.length > 6 ? i % Math.ceil(comps.length / 2) : i;
    const x = comps.length > 6 ? colX[col] : W / 2 - 60;
    doc.text(`${k.code}  ${k.title}`.slice(0, 70), x, top + row * 5);
  });
  if (c.competencies.length > 12) doc.text(`and ${c.competencies.length - 12} more competencies`, W / 2, top + 6 * 5 + 2, { align: 'center' });

  const issued = c.issuedAt ? new Date(c.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const yLine = 172;
  doc.setDrawColor(150, 160, 170); doc.setLineWidth(0.3);
  doc.line(34, yLine, 104, yLine); doc.line(124, yLine, 194, yLine);
  doc.setFontSize(10); doc.setTextColor(...navy); doc.setFont('helvetica', 'bold');
  doc.text(c.decidedBy?.name || '', 69, yLine - 3, { align: 'center' });
  doc.text(issued, 159, yLine - 3, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90, 100, 115);
  doc.text('Approved by', 69, yLine + 5, { align: 'center' });
  doc.text('Date of issue', 159, yLine + 5, { align: 'center' });

  doc.addImage(qr, 'PNG', 222, 138, 40, 40);
  doc.setFontSize(8); doc.setTextColor(...navy); doc.setFont('helvetica', 'bold');
  doc.text(c.number, 242, 183, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setTextColor(90, 100, 115); doc.setFontSize(7);
  doc.text(`Check code ${c.verifyRef.slice(c.number.length + 1)}`, 242, 187, { align: 'center' });
  doc.text('Scan to verify', 242, 191, { align: 'center' });
  doc.setFontSize(7);
  doc.text(`Verify online: ${url}`, W / 2, 196, { align: 'center' });

  doc.save(`${c.number}.pdf`);
}
