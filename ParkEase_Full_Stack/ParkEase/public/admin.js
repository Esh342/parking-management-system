// ============================================================
// ADMIN CONSOLE
// Reads every active booking from MongoDB (through the Express API).
// Admins receive the full details of every booking.
// ============================================================

let allSpots = [];   // every spot of every basement (150)
let seedSpots = [];  // raw layout from the JSON (same for each basement)
let adminLevel = 'all'; // 'all' or 1 / 2 / 3
let bookingsMap = {};   // all active bookings from the database

// ---- Auth: only a signed-in Admin may be on this page ----
const session = requireRole('admin'); // redirects to login.html otherwise
if (session) {
  document.getElementById('signed-in-as').textContent = `${session.name} (${session.email})`;
}
document.getElementById('signout-link').addEventListener('click', (e) => {
  e.preventDefault();
  signOut();
});

async function loadAdminData() {
  setStatus('Loading parking data...');
  try {
    const response = await fetch('data/parkingLotSeed.json');
    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }
    const data = await response.json();
    seedSpots = data;
    bookingsMap = await fetchBookings();
    allSpots = buildAllSpots();
    render();
    setStatus('');
  } catch (error) {
    setStatus(error.message || 'Failed to load parking data. Please refresh.');
    console.error(error);
  }
}

// Builds the spot list for all three basements, merged with saved bookings
function buildAllSpots() {
  const saved = bookingsMap;
  const result = [];
  LEVELS.forEach((level) => {
    seedSpots.forEach((spot) => {
      const { bookingDetails, ...clean } = spot;
      const base = { ...clean, level, floor: `Basement ${level}` };
      const booking = saved[bookingKey(level, spot.spotNumber)];
      result.push(booking ? { ...base, status: 'booked', bookingDetails: booking } : { ...base, status: 'available' });
    });
  });
  return result;
}

// Spots for the basement chosen in the "Show:" dropdown
function visibleSpots() {
  return adminLevel === 'all' ? allSpots : allSpots.filter((s) => s.level === adminLevel);
}

document.getElementById('admin-level').addEventListener('change', (e) => {
  adminLevel = e.target.value === 'all' ? 'all' : Number(e.target.value);
  render();
});

function render() {
  renderStats();
  renderCategoryBreakdown();
  renderBookingsTable();
}

function renderStats() {
  const spots = visibleSpots();
  const total = spots.length;
  const booked = spots.filter((s) => s.status === 'booked').length;
  const available = total - booked;
  const revenue = spots
    .filter((s) => s.bookingDetails)
    .reduce((sum, s) => sum + s.bookingDetails.amount, 0);

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-available').textContent = available;
  document.getElementById('stat-booked').textContent = booked;
  document.getElementById('stat-revenue').textContent = `₹${revenue}`;
}

function renderCategoryBreakdown() {
  const spots = visibleSpots();
  const categories = [...new Set(spots.map((s) => s.category))].sort();
  const wrap = document.getElementById('category-breakdown');
  wrap.innerHTML = '';

  categories.forEach((cat) => {
    const spotsInCat = spots.filter((s) => s.category === cat);
    const bookedInCat = spotsInCat.filter((s) => s.status === 'booked').length;
    const pct = spotsInCat.length ? Math.round((bookedInCat / spotsInCat.length) * 100) : 0;

    const row = document.createElement('div');
    row.className = 'category-row';
    row.innerHTML = `
      <div class="category-row-top">
        <span class="category-name">${cat}</span>
        <span class="category-count">${bookedInCat}/${spotsInCat.length} booked</span>
      </div>
      <div class="category-bar-track">
        <div class="category-bar-fill" style="width:${pct}%"></div>
      </div>
    `;
    wrap.appendChild(row);
  });
}

// Names / car numbers are typed by drivers, so escape them before putting them into HTML
function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderBookingsTable() {
  const bookedSpots = visibleSpots().filter((s) => s.status === 'booked');
  const tbody = document.getElementById('bookings-body');
  const emptyState = document.getElementById('bookings-empty');
  tbody.innerHTML = '';

  if (bookedSpots.length === 0) {
    emptyState.classList.remove('hidden');
    return;
  }
  emptyState.classList.add('hidden');

  bookedSpots.forEach((spot) => {
    const b = spot.bookingDetails;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>B${spot.level}</td>
      <td>${spot.spotNumber}</td>
      <td class="cap">${esc(spot.category)}</td>
      <td>${esc(b.name)}</td>
      <td>${esc(b.vehicleNumber)}</td>
      <td>${b.hasPhoto
        ? `<a class="photo-link" target="_blank" rel="noopener" title="Click to open the full photo"><img class="photo-thumb hidden" data-id="${esc(b.id)}" alt="Vehicle photo" /></a>`
        : '—'}</td>
      <td>${esc(b.email || '—')}</td>
      <td>${formatSlot(b)}</td>
      <td>${b.duration}h</td>
      <td>₹${b.amount}</td>
      <td>${new Date(b.bookedAt).toLocaleString()}</td>
      <td><button class="release-btn" data-id="${b.id}">Release</button></td>
    `;
    tbody.appendChild(tr);
  });

  // Load the small photo previews (click one to open the full photo)
  document.querySelectorAll('.photo-thumb').forEach((img) => showPhoto(img, img.dataset.id));

  document.querySelectorAll('.release-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await api(`/bookings/${btn.dataset.id}`, { method: 'DELETE' });
        await reloadBookings();
      } catch (err) {
        setStatus(err.message);
        btn.disabled = false;
      }
    });
  });
}

function setStatus(message) {
  document.getElementById('admin-status').textContent = message;
}

async function reloadBookings() {
  bookingsMap = await fetchBookings();
  allSpots = buildAllSpots();
  render();
  setStatus('');
}

// Re-download every 30s so new bookings and ended slots appear on their own
setInterval(() => {
  if (session) reloadBookings().catch(() => {});
}, 30000);

if (session) loadAdminData();
