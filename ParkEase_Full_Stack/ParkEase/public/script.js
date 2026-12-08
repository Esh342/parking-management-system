// ============================================================
// PARKEASE — JavaScript Mini Project (CA-1)
// Every function below is labeled with the exact lecture topic
// it demonstrates, so any team member can explain it directly.
// ============================================================

// ---- Variables & Data Types (Lec 1-2) ----
let parkingSpots = [];        // array of spot objects, filled after fetch
let currentSelectedSpot = null; // tracks which spot is open in the modal
let categoryFilter = 'all';   // tracks the currently selected category filter
let seedSpots = [];           // the raw layout from the JSON file (same for every basement)
let bookingsMap = {};         // all active bookings from MongoDB, keyed "B<level>-<spot>"
let parkingPricing = null;
let currentLevel = Number(sessionStorage.getItem('parkingLevel')) || 1; // 1, 2 or 3

// ---- Auth: only a signed-in Driver / User may be on this page ----
const session = requireRole('user'); // redirects to login.html otherwise
if (session) {
  document.getElementById('signed-in-as').textContent = `${session.name} (${session.email})`;
}
document.getElementById('signout-link').addEventListener('click', (e) => {
  e.preventDefault();
  signOut();
});

// ============================================================
// Lec 27-28: Async/Await, Fetch API, REST API Consumption, JSON Handling
// ============================================================
async function loadParkingSpots() {
  showStatus('Loading parking spots...');
  try {
    const response = await fetch('data/parkingLotSeed.json'); // Fetch API
    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`); // Error Handling (Lec 25-26)
    }
    const data = await response.json(); // JSON Handling
    seedSpots = data;
    await refreshBookings(); // bookings and level prices come from the server
    parkingSpots = mergeWithSavedBookings(seedSpots);

    // Lec 23: Session Storage — restore the last-used filter for this browser tab/session
    categoryFilter = loadFilterFromSession();
    document.getElementById('category-filter').value = categoryFilter;

    updateLevelUI();
    refreshDisplay();
    showStatus(`Loaded ${parkingSpots.length} spots in Basement ${currentLevel}.`);
  } catch (error) {
    showStatus(error.message || 'Failed to load parking data. Please refresh.');
    console.error(error);
  }
}

// ============================================================
// Bookings now live in MongoDB (served by the Express API).
// bookingsMap is a local copy that we re-download after every
// change and every 30 seconds.
// ============================================================
async function refreshBookings() {
  const [nextBookings, nextPricing] = await Promise.all([
    fetchBookings(),
    api('/bookings/pricing'),
  ]);
  bookingsMap = nextBookings;
  parkingPricing = nextPricing;
  parkingSpots = mergeWithSavedBookings(seedSpots);
}

function mergeWithSavedBookings(spots) {
  const savedBookings = bookingsMap;

  // Lec 13-14: Higher Order Function (map) + Lec 24: Spread operator
  return spots.map((spot) => {
    const { bookingDetails, ...clean } = spot; // drop stale booking info
    const base = {
      ...clean,
      level: currentLevel,
      floor: `Basement ${currentLevel}`,
      pricePerHour: parkingPricing.levels[currentLevel].prices[spot.spotNumber],
    };
    const booking = savedBookings[bookingKey(currentLevel, spot.spotNumber)];
    if (booking) {
      return { ...base, status: 'booked', bookingDetails: booking };
    }
    return { ...base, status: 'available' };
  });
}

// ============================================================
// Lec 23: Session Storage — remembers the filter only for this
// browser tab/session (clears automatically when the tab closes,
// unlike localStorage which stays forever)
// ============================================================
function saveFilterToSession(filter) {
  sessionStorage.setItem('categoryFilter', filter);
}

function loadFilterFromSession() {
  return sessionStorage.getItem('categoryFilter') || 'all';
}

// ============================================================
// Lec 17-20: DOM Introduction + DOM Manipulation
// ============================================================
function renderGrid(spots) {
  const gridEl = document.getElementById('parking-grid'); // querySelector-style DOM selection
  gridEl.innerHTML = ''; // clearing existing elements

  // Lec 5-6: Loop (for...of)
  for (const spot of spots) {
    const spotDiv = document.createElement('div'); // creating elements
    spotDiv.className = `spot ${spot.status}`; // Lec 24: Template literal
    spotDiv.dataset.spotNumber = spot.spotNumber; // used later to find & highlight this spot

    spotDiv.innerHTML = `
      <span>${spot.spotNumber}</span>
      <span class="category">${spot.category}</span>
    `;

    // Lec 21: Event Handling
    spotDiv.addEventListener('click', () => handleSpotClick(spot));

    gridEl.appendChild(spotDiv);
  }

  updateSummary(spots);
}

// ============================================================
// Basement level tabs — switch between Basement 1, 2 and 3.
// Each level has its own spots and its own bookings.
// ============================================================
function updateLevelUI() {
  const saved = bookingsMap;
  LEVELS.forEach((lvl) => {
    const bookedHere = Object.keys(saved).filter((k) => k.startsWith(`B${lvl}-`)).length;
    const free = seedSpots.length - bookedHere;
    const levelPricing = parkingPricing && parkingPricing.levels[lvl];
    const occupancy = levelPricing ? `${levelPricing.occupancyPercent}% full` : '';
    const busy = levelPricing && levelPricing.busy ? ' · Busy' : '';
    document.getElementById(`free-${lvl}`).textContent = `${free} free${occupancy ? ` · ${occupancy}` : ''}${busy}`;
  });
  document.querySelectorAll('.level-tab').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.level) === currentLevel);
  });
  document.getElementById('level-subtitle').textContent =
    `Basement Level ${currentLevel} — Modeled on Elante Mall, Chandigarh`;
}

async function switchLevel(level) {
  currentLevel = level;
  sessionStorage.setItem('parkingLevel', String(level));
  closeModal();
  try {
    await refreshBookings(); // fresh data from the database
  } catch (e) {
    parkingSpots = mergeWithSavedBookings(seedSpots);
  }
  updateLevelUI();
  refreshDisplay();
  showStatus(`Showing Basement ${level}.`);
}

document.querySelectorAll('.level-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchLevel(Number(btn.dataset.level)));
});

// ============================================================
// Lec 13-14: Higher Order Functions (filter)
// ============================================================
function updateSummary(spots) {
  const available = spots.filter((s) => s.status === 'available').length;
  const booked = spots.filter((s) => s.status === 'booked').length;
  document.getElementById('summary').textContent =
    `${available} Available | ${booked} Booked | Total: ${spots.length}`;
}

// ============================================================
// Category Filter — uses .filter() (Lec 13-14) on the full
// parkingSpots array; the underlying data never changes, only
// what's shown on screen changes
// ============================================================
function getFilteredSpots() {
  if (categoryFilter === 'all') {
    return parkingSpots;
  }
  return parkingSpots.filter((spot) => spot.category === categoryFilter);
}

// One helper that keeps the grid, summary, and revenue all in sync
// so we don't have to remember to call three functions every time
function refreshDisplay() {
  renderGrid(getFilteredSpots());
  updateSummary(parkingSpots); // overall stats, independent of the filter
  updateLevelUI();
}

document.getElementById('category-filter').addEventListener('change', function (e) {
  categoryFilter = e.target.value;
  saveFilterToSession(categoryFilter); // Lec 23: Session Storage
  refreshDisplay();
});

// ============================================================
// Nearest-Gate Finder — uses .filter() then .sort() (Lec 13-14)
// to find the closest available spot to a given entrance gate
// ============================================================
function findNearestSpot(gate) {
  const availableAtGate = parkingSpots.filter(
    (spot) => spot.status === 'available' && spot.nearestGate === gate
  );

  if (availableAtGate.length === 0) {
    showStatus(`No available spots near ${gate}.`);
    return;
  }

  // Gate A is closest to column 1, Gate B is closest to column 10
  const anchorColumn = gate === 'gateA' ? 1 : 10;

  availableAtGate.sort((a, b) => {
    const distanceA = Math.abs(a.column - anchorColumn);
    const distanceB = Math.abs(b.column - anchorColumn);
    return distanceA - distanceB; // smallest distance first
  });

  const nearest = availableAtGate[0];
  showStatus(`Nearest available spot to ${gate}: ${nearest.spotNumber} (${nearest.category})`);
  highlightSpot(nearest.spotNumber);
}

function highlightSpot(spotNumber) {
  // remove any previous highlight first
  document.querySelectorAll('.spot.highlight').forEach((el) => el.classList.remove('highlight'));

  const target = document.querySelector(`.spot[data-spot-number="${spotNumber}"]`);
  if (target) {
    target.classList.add('highlight');
    setTimeout(() => target.classList.remove('highlight'), 3000); // remove after 3 seconds
  }
}

document.getElementById('find-gateA-btn').addEventListener('click', () => findNearestSpot('gateA'));
document.getElementById('find-gateB-btn').addEventListener('click', () => findNearestSpot('gateB'));

// ============================================================
// Lec 3-4: Conditional Statements + Lec 21: Event Handling
// ============================================================
function handleSpotClick(spot) {
  currentSelectedSpot = spot;

  if (spot.status === 'available') {
    openBookingView(spot);
  } else {
    openDetailsView(spot);
  }
}

function openBookingView(spot) {
  document.getElementById('booking-view').classList.remove('hidden');
  document.getElementById('details-view').classList.add('hidden');
  document.getElementById('booking-modal').classList.remove('hidden');

  document.getElementById('modal-spot-number').textContent = `${spot.spotNumber} (Basement ${spot.level})`;
  document.getElementById('modal-price').textContent = spot.pricePerHour;
  document.getElementById('modal-email').textContent = session.email;
  document.getElementById('input-name').value = session.name; // prefilled from the account
  document.getElementById('form-error').textContent = '';
  resetPhotoInput();
}

// ---- Vehicle photo picker: shows a preview of the chosen picture ----
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // same limit as the server (5 MB)
let photoPreviewUrl = null;

function resetPhotoInput() {
  document.getElementById('input-photo').value = '';
  const preview = document.getElementById('photo-preview');
  preview.classList.add('hidden');
  preview.removeAttribute('src');
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null;
}

document.getElementById('input-photo').addEventListener('change', (e) => {
  const file = e.target.files[0];
  const errorEl = document.getElementById('form-error');
  const preview = document.getElementById('photo-preview');
  errorEl.textContent = '';

  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null;
  preview.classList.add('hidden');
  if (!file) return;

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    errorEl.textContent = 'Please choose a JPG, PNG or WEBP photo.';
    e.target.value = '';
    return;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    errorEl.textContent = 'Photo is too large (max 5 MB).';
    e.target.value = '';
    return;
  }
  photoPreviewUrl = URL.createObjectURL(file);
  preview.src = photoPreviewUrl;
  preview.classList.remove('hidden');
});

function openDetailsView(spot) {
  document.getElementById('booking-view').classList.add('hidden');
  document.getElementById('details-view').classList.remove('hidden');
  document.getElementById('booking-modal').classList.remove('hidden');

  const b = spot.bookingDetails;
  const isOwner = b.mine; // the server only sends personal details for your own bookings
  document.getElementById('detail-spot-number').textContent = `${spot.spotNumber} (Basement ${spot.level})`;
  document.getElementById('detail-slot').textContent = formatSlot(b);

  // Other drivers' personal details stay private.
  document.getElementById('detail-owner-info').classList.toggle('hidden', !isOwner);
  document.getElementById('detail-other-note').classList.toggle('hidden', isOwner);

  document.getElementById('detail-name').textContent = b.name;
  document.getElementById('detail-vehicle').textContent = b.vehicleNumber;
  document.getElementById('detail-duration').textContent = b.duration;
  document.getElementById('detail-amount').textContent = b.amount;
  document.getElementById('detail-time').textContent = b.bookedAt ? new Date(b.bookedAt).toLocaleString() : '';

  // The uploaded vehicle photo (click it to open the full picture)
  const photoImg = document.getElementById('detail-photo');
  photoImg.classList.add('hidden');
  photoImg.removeAttribute('src');
  document.getElementById('detail-photo-link').removeAttribute('href');
  document.getElementById('detail-photo-hint').classList.toggle('hidden', !b.hasPhoto);
  if (isOwner && b.hasPhoto) showPhoto(photoImg, b.id);
}

function closeModal() {
  document.getElementById('booking-modal').classList.add('hidden');
  document.getElementById('booking-form').reset(); // Lec 22: Forms
  resetPhotoInput();
}

// ============================================================
// Lec 21-22: Forms, Form Validation, preventDefault, Error Messages
// ============================================================
document.getElementById('booking-form').addEventListener('submit', async function (e) {
  e.preventDefault(); // Event Object method

  const name = document.getElementById('input-name').value.trim();
  const vehicleNumber = document.getElementById('input-vehicle').value.trim().toUpperCase();
  const duration = Number(document.getElementById('input-duration').value); // Lec 3-4: Type Conversion

  const errorEl = document.getElementById('form-error');
  errorEl.textContent = '';

  // Form validation
  if (!name || !vehicleNumber || !duration) {
    errorEl.textContent = 'All fields are required.';
    return;
  }
  if (duration <= 0 || duration > 24) {
    errorEl.textContent = 'Duration must be between 1 and 24 hours.';
    return;
  }
  const photo = document.getElementById('input-photo').files[0];
  if (!photo) {
    errorEl.textContent = 'Please upload a photo of the vehicle with the car number visible.';
    return;
  }

  // The server checks the rules (a car number can't be registered twice,
  // a spot can't be double-booked) and answers with an error if one is broken.
  await confirmBooking(name, vehicleNumber, duration, photo, errorEl);
});

// ============================================================
// Lec 7-8: Functions, Parameters, Arguments, Return Values
// ============================================================
function calculateAmount(pricePerHour, duration) {
  return pricePerHour * duration;
}

// Lec 15-16: Objects, Properties, Nested Objects
async function confirmBooking(name, vehicleNumber, duration, photo, errorEl) {
  const spot = currentSelectedSpot;
  const submitBtn = document.querySelector('#booking-form button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    // Sent as a multipart form because it carries a file (handled by Multer on the server)
    const form = new FormData();
    form.append('level', currentLevel);
    form.append('spotNumber', spot.spotNumber);
    form.append('vehicleNumber', vehicleNumber);
    form.append('duration', duration);
    form.append('name', name);
    form.append('vehiclePhoto', photo);
    const booking = await api('/bookings', { method: 'POST', body: form });

    closeModal();
    await refreshBookings();
    refreshDisplay();
    showStatus(`Basement ${currentLevel}, spot ${spot.spotNumber} booked for ${vehicleNumber} (${formatSlot(booking)}). Amount: ₹${booking.amount}`);
  } catch (err) {
    errorEl.textContent = bookingErrorMessage(err);
    if (err.data && err.data.code === 'SPOT_TAKEN') {
      // someone else got there first — show the latest picture
      try {
        await refreshBookings();
        refreshDisplay();
      } catch (e) { /* ignore */ }
    }
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

// ---- Utility ----
function showStatus(message) {
  document.getElementById('status-message').textContent = message;
}

// ---- Wiring up static event listeners ----
document.getElementById('modal-close').addEventListener('click', closeModal);

// ---- Every 30s, re-download bookings (frees ended slots + shows other drivers' bookings) ----
setInterval(async () => {
  if (!session) return;
  try {
    await refreshBookings();
    refreshDisplay();
  } catch (e) { /* ignore a failed refresh; try again next time */ }
}, 30000);

// ---- Init: load data as soon as the page opens ----
if (session) loadParkingSpots();
