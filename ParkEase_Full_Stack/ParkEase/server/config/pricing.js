const BUSY_OCCUPANCY_THRESHOLD = 0.65;
const LEVEL_SURCHARGE = { 1: 20, 2: 10, 3: 0 };
const BUSY_GATE_SURCHARGE = 20;

function isGateAdjacent(spot) {
  const gateColumn = spot.nearestGate === 'gateA' ? 1 : spot.nearestGate === 'gateB' ? 10 : null;
  return gateColumn !== null && Math.abs(spot.column - gateColumn) <= 1;
}

function isBusy(bookedCount, totalSpots) {
  return totalSpots > 0 && bookedCount / totalSpots >= BUSY_OCCUPANCY_THRESHOLD;
}

function getPricePerHour(spot, level, busy) {
  const levelSurcharge = LEVEL_SURCHARGE[level];
  if (levelSurcharge === undefined) {
    throw new Error(`Unknown basement level: ${level}`);
  }
  const gateSurcharge = busy && isGateAdjacent(spot) ? BUSY_GATE_SURCHARGE : 0;
  return spot.pricePerHour + levelSurcharge + gateSurcharge;
}

module.exports = {
  BUSY_OCCUPANCY_THRESHOLD,
  BUSY_GATE_SURCHARGE,
  isBusy,
  getPricePerHour,
};
