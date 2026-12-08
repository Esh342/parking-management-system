export function formatCountdown(endTime, now = Date.now()) {
  const remaining = Math.max(0, Math.floor((endTime - now) / 1000));
  if (remaining === 0) return 'Expired';

  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatSlot(booking) {
  const format = (time) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${format(booking.startTime)} – ${format(booking.endTime)}`;
}

export function parsePaymentRoute(route) {
  const [, namespace, encodedId, step] = route.split('/');
  if (namespace !== 'payment') return { id: '', step: 'method' };
  return { id: decodeURIComponent(encodedId || ''), step: step || 'method' };
}

function toAsciiReceiptText(value) {
  return String(value)
    .replace(/₹/g, 'INR ')
    .replace(/[\r\n\t]+/g, ' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?');
}

function wrapPdfLine(value, maxLength = 82) {
  const words = toAsciiReceiptText(value).split(/\s+/);
  const lines = [];
  let line = '';

  for (const word of words) {
    if (word.length > maxLength) {
      if (line) lines.push(line);
      for (let index = 0; index < word.length; index += maxLength) {
        lines.push(word.slice(index, index + maxLength));
      }
      line = '';
    } else if (!line) {
      line = word;
    } else if (`${line} ${word}`.length <= maxLength) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }

  if (line || lines.length === 0) lines.push(line);
  return lines;
}

function escapePdfText(value) {
  return toAsciiReceiptText(value).replace(/[\\()]/g, (character) => `\\${character}`);
}

export function createReceiptPdf(booking) {
  const paidAt = booking.paidAt ? new Date(booking.paidAt).toISOString() : 'Not recorded';
  const rows = [
    'PARKEASE - DEMO RECEIPT',
    '',
    `Receipt reference: ${booking.id}`,
    `Driver: ${booking.name || 'ParkEase customer'}`,
    `Level: Basement ${booking.level}`,
    `Spot: ${booking.spotNumber}`,
    `Vehicle: ${booking.vehicleNumber || 'Not provided'}`,
    `Duration: ${booking.duration} hour(s)`,
    `Amount: INR ${booking.amount}`,
    `Demo method: ${booking.paymentMethod === 'demo-qr' ? 'QR simulation' : 'Counter simulation'}`,
    `Demo confirmed: ${paidAt}`,
    '',
    'No money was charged or transferred.',
  ];
  const lines = rows.flatMap((row) => wrapPdfLine(row));
  const commands = [
    'BT',
    '/F1 18 Tf',
    '50 790 Td',
    `(${escapePdfText(lines[0])}) Tj`,
    '/F1 10 Tf',
    ...lines.slice(1).flatMap((line) => ['0 -22 Td', `(${escapePdfText(line)}) Tj`]),
    'ET',
  ];
  const content = commands.join('\n');
  const contentLength = new TextEncoder().encode(content).length;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${contentLength} >>\nstream\n${content}\nendstream`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

export function downloadReceipt(booking) {
  const blob = new Blob([createReceiptPdf(booking)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `parkease-demo-receipt-${booking.id}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
