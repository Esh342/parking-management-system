import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceiptPdf, formatCountdown, parsePaymentRoute } from './helpers.js';

test('booking countdown formats remaining time and stops at expiry', () => {
  assert.equal(formatCountdown(3_661_000, 1_000), '01:01:00');
  assert.equal(formatCountdown(999, 1_000), 'Expired');
});

test('payment route parses the booking id and checkout step', () => {
  assert.deepEqual(parsePaymentRoute('/payment/booking-123/pay'), {
    id: 'booking-123',
    step: 'pay',
  });
  assert.deepEqual(parsePaymentRoute('/payment/booking%2F123'), {
    id: 'booking/123',
    step: 'method',
  });
});

test('demo receipt PDF keeps the no-charge statement without the removed disclaimer', () => {
  const pdf = new TextDecoder().decode(createReceiptPdf({
    id: 'booking-123',
    name: 'Driver',
    level: 2,
    spotNumber: 'A4',
    vehicleNumber: 'ABC123',
    duration: 2,
    amount: 100,
    paymentMethod: 'demo-qr',
    paidAt: 1_000,
  }));

  assert.match(pdf, /^%PDF-1\.4/);
  assert.match(pdf, /PARKEASE - DEMO RECEIPT/);
  assert.doesNotMatch(pdf, /No payment was processed|not proof of a real transaction/i);
  assert.match(pdf, /Amount: INR 100/);
  assert.match(pdf, /No money was charged or transferred\./);

  const [, xrefOffset] = pdf.match(/startxref\n(\d+)\n%%EOF/);
  assert.equal(pdf.slice(Number(xrefOffset), Number(xrefOffset) + 5), 'xref\n');
  const xrefLines = pdf.slice(Number(xrefOffset)).split('\n');
  const objectCount = Number(xrefLines[1].split(' ')[1]);
  for (let objectNumber = 1; objectNumber < objectCount; objectNumber += 1) {
    const objectOffset = Number(xrefLines[2 + objectNumber].slice(0, 10));
    assert.ok(pdf.startsWith(`${objectNumber} 0 obj\n`, objectOffset));
  }
});
