'use strict';

/**
 * 🚫 PDF de rechazo del servicio de mantenimiento, firmado por el cliente en la app.
 * La firma llega como trazos del dedo ({ strokes: [[{x,y},...],...], width, height })
 * y se dibuja como vectores dentro del recuadro de firma.
 */
const PDFDocument = require('pdfkit');
const axios = require('axios');

const LOGO_URL = 'https://res.cloudinary.com/dt4ah1jmy/image/upload/v1751206826/logo_zlxdhw.png';
const PRIMARY = '#1e3a8a';
const GRAY = '#64748b';
const DARK = '#1e293b';
const LIGHT_BG = '#f1f5f9';
const BORDER = '#cbd5e1';

async function downloadBuffer(url) {
  try {
    const res = await axios({ url, responseType: 'arraybuffer', timeout: 10000 });
    return Buffer.from(res.data);
  } catch {
    return null;
  }
}

function formatDateTime(date) {
  return new Date(date).toLocaleString('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric', month: 'long', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

/** Dibuja los trazos de la firma escalados dentro del recuadro (x, y, w, h). */
function drawSignature(doc, signature, x, y, w, h) {
  const strokes = Array.isArray(signature?.strokes) ? signature.strokes : [];
  const srcW = Number(signature?.width) || 1;
  const srcH = Number(signature?.height) || 1;
  const pad = 8;
  const scale = Math.min((w - pad * 2) / srcW, (h - pad * 2) / srcH);
  const offX = x + (w - srcW * scale) / 2;
  const offY = y + (h - srcH * scale) / 2;

  doc.save();
  doc.lineWidth(1.6).strokeColor('#0f172a').lineCap('round').lineJoin('round');
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || !stroke.length) continue;
    const pts = stroke.map(p => [offX + Number(p.x) * scale, offY + Number(p.y) * scale]);
    doc.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) {
      doc.lineTo(pts[0][0] + 0.5, pts[0][1] + 0.5); // un toque = punto
    } else {
      for (let i = 1; i < pts.length; i++) doc.lineTo(pts[i][0], pts[i][1]);
    }
    doc.stroke();
  }
  doc.restore();
}

/**
 * @returns {Promise<Buffer>}
 */
async function generateMaintenanceRejectionPDF({
  propertyAddress, clientName, signerName, technicianName,
  visitNumber, cancelledVisits, reason, signature, signedAt = new Date(), location = null,
}) {
  const logoBuffer = await downloadBuffer(LOGO_URL);

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'LETTER', margin: 50 });
      const chunks = [];
      doc.on('data', c => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const W = doc.page.width - 100;

      // ── HEADER ──────────────────────────────────────────────
      if (logoBuffer) doc.image(logoBuffer, 50, 40, { height: 44 });
      doc.fontSize(9).fillColor(GRAY).font('Helvetica')
        .text('Zurcher Septic & Construction LLC', 0, 42, { align: 'right' })
        .text('CFC1433240', { align: 'right' })
        .text('www.zurcherseptic.com', { align: 'right' });
      doc.moveTo(50, 95).lineTo(562, 95).lineWidth(1).strokeColor(BORDER).stroke();

      // ── TITLE ───────────────────────────────────────────────
      doc.y = 110;
      doc.fontSize(15).fillColor(PRIMARY).font('Helvetica-Bold')
        .text('MAINTENANCE SERVICE DECLINE', 50, doc.y, { width: W, align: 'center' });
      doc.fontSize(10).fillColor(GRAY).font('Helvetica')
        .text('Client acknowledgment and signature', { width: W, align: 'center' });
      doc.moveDown(1);

      // ── INFO BOX ────────────────────────────────────────────
      const boxY = doc.y;
      const rows = [
        ['Property address:', propertyAddress || 'N/A'],
        ['Client:', clientName || 'N/A'],
        ['Date and time:', formatDateTime(signedAt)],
      ];
      const boxH = rows.length * 18 + 16;
      doc.rect(50, boxY, W, boxH).fillAndStroke(LIGHT_BG, BORDER);
      rows.forEach(([label, value], i) => {
        const ly = boxY + 12 + i * 18;
        doc.font('Helvetica-Bold').fontSize(9).fillColor(GRAY).text(label, 65, ly, { width: 110 });
        doc.font('Helvetica').fontSize(10).fillColor(DARK).text(value, 180, ly, { width: W - 145, lineBreak: false, ellipsis: true });
      });
      doc.y = boxY + boxH + 20;

      // ── STATEMENT ───────────────────────────────────────────
      const cancelledText = cancelledVisits > 1
        ? `This cancels maintenance visit No. ${visitNumber} and all remaining scheduled visits (${cancelledVisits} in total) under the current maintenance agreement.`
        : `This cancels maintenance visit No. ${visitNumber} and any remaining scheduled visits under the current maintenance agreement.`;

      doc.font('Helvetica').fontSize(10.5).fillColor(DARK);
      doc.text(
        `I, the undersigned, decline the maintenance service for the septic system at the property listed above. ${cancelledText}`,
        50, doc.y, { width: W, align: 'justify', lineGap: 3 }
      );
      doc.moveDown(0.8);
      doc.text(
        'I understand that Zurcher Septic will not perform further maintenance visits at this property, and that I am responsible for keeping the system maintained as required by the Florida Department of Health and the system manufacturer.',
        { width: W, align: 'justify', lineGap: 3 }
      );

      if (reason) {
        doc.moveDown(0.8);
        doc.font('Helvetica-Bold').fontSize(10).fillColor(GRAY).text('Reason given by the client:', { width: W });
        doc.font('Helvetica').fontSize(10.5).fillColor(DARK).text(reason, { width: W, lineGap: 2 });
      }

      // ── SIGNATURE ───────────────────────────────────────────
      doc.moveDown(1.5);
      const sigY = doc.y;
      const sigW = 300;
      const sigH = 110;
      doc.rect(50, sigY, sigW, sigH).lineWidth(1).strokeColor(BORDER).stroke();
      drawSignature(doc, signature, 50, sigY, sigW, sigH);
      doc.moveTo(50, sigY + sigH + 2).lineTo(50 + sigW, sigY + sigH + 2).lineWidth(1).strokeColor(DARK).stroke();

      doc.font('Helvetica-Bold').fontSize(10).fillColor(DARK)
        .text(signerName || 'N/A', 50, sigY + sigH + 8, { width: sigW });
      doc.font('Helvetica').fontSize(9).fillColor(GRAY)
        .text(`Client signature — signed on ${formatDateTime(signedAt)}`, 50, doc.y, { width: sigW });

      // ── FOOTER ──────────────────────────────────────────────
      doc.fontSize(8).fillColor(GRAY)
        .text('Zurcher Construction | www.zurcherseptic.com', 50, doc.page.height - 60, { width: W, align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateMaintenanceRejectionPDF };
