const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BUSY_OCCUPANCY_THRESHOLD,
  isBusy,
  getPricePerHour,
} = require('../config/pricing');

const generalSpot = { pricePerHour: 40, nearestGate: 'gateA', column: 1 };
const interiorSpot = { pricePerHour: 40, nearestGate: 'gateA', column: 5 };

test('a basement is busy at 65 percent occupancy, not below it', () => {
  assert.equal(isBusy(32, 50), false);
  assert.equal(isBusy(33, 50), true);
  assert.equal(BUSY_OCCUPANCY_THRESHOLD, 0.65);
});

test('base fares descend from Basement 1 to Basement 3', () => {
  assert.deepEqual(
    [1, 2, 3].map((level) => getPricePerHour(generalSpot, level, false)),
    [60, 50, 40]
  );
});

test('busy pricing adds a surcharge only to spots near a gate', () => {
  assert.equal(getPricePerHour(generalSpot, 2, true), 70);
  assert.equal(getPricePerHour(interiorSpot, 2, true), 50);
});
