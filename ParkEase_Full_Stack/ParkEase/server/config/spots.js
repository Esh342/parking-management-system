// The parking-lot layout (50 spots, same for every basement) lives in a JSON
// file that the frontend also reads. The server loads it so it can check that a
// spot really exists and calculate the price itself — never trusting the browser.
const path = require('path');
const fs = require('fs');

const LEVELS = [1, 2, 3];
const file = path.join(__dirname, '..', '..', 'public', 'data', 'parkingLotSeed.json');
const spots = JSON.parse(fs.readFileSync(file, 'utf8'));
const bySpotNumber = new Map(spots.map((s) => [s.spotNumber, s]));

module.exports = {
  LEVELS,
  getSpots: () => spots,
  getSpot: (spotNumber) => bySpotNumber.get(spotNumber),
};
