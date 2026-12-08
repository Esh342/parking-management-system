const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');

function createBooking(overrides = {}) {
  return new Booking({
    level: 2,
    spotNumber: 'A4',
    user: new mongoose.Types.ObjectId(),
    name: 'Driver',
    email: 'driver@example.com',
    vehicleNumber: 'ABC123',
    duration: 2,
    amount: 100,
    startTime: new Date(),
    endTime: new Date(Date.now() + 60 * 60 * 1000),
    ...overrides,
  });
}

test('new bookings start unpaid and can store demo payment metadata', () => {
  const booking = createBooking();
  assert.equal(booking.paymentStatus, 'unpaid');
  booking.paymentStatus = 'demo-paid';
  booking.paymentMethod = 'demo-qr';
  booking.paidAt = new Date();
  assert.equal(booking.validateSync(), undefined);
});

test('booking model rejects non-demo payment methods', () => {
  const booking = createBooking({ paymentMethod: 'credit-card' });
  assert.ok(booking.validateSync().errors.paymentMethod);
});
