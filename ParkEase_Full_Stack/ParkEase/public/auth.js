// ============================================================
// AUTH + API CLIENT — shared by login, driver dashboard and admin console
// Accounts and bookings now live in MongoDB; this file talks to the
// Express server through /api/... The login token is kept in
// sessionStorage, so closing the tab signs you out.
// ============================================================

const SESSION_KEY = 'parkease_session';
const LEVELS = [1, 2, 3]; // Basement 1, 2, 3

// ---------- Talking to the server ----------
// Returns the parsed JSON, or throws an Error with a readable message.
// If the server rejects the login token (401) the person is sent to login.
async function api(path, { method = 'GET', body } = {}) {
  const session = getSession();
  const headers = {};
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData; // file upload
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  if (session && session.token) headers.Authorization = `Bearer ${session.token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? (isForm ? body : JSON.stringify(body)) : undefined });
  } catch (e) {
    throw new Error('Cannot reach the server. Is it running?');
  }

  let data = {};
  try {
    data = await res.json();
  } catch (e) {
    /* empty body */
  }

  if (res.status === 401 && session) {
    // token expired / account removed
    sessionStorage.removeItem(SESSION_KEY);
    window.location.replace('login.html');
  }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status}).`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// ---------- Accounts ----------
function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// Returns { ok: true } or { ok: false, error: '...' }
async function registerUser({ name, email, password, role, adminCode }) {
  try {
    await api('/auth/register', { method: 'POST', body: { name, email, password, role, adminCode } });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// Returns { ok: true, user } or { ok: false, error: '...' }
async function loginUser({ email, password, role }) {
  try {
    const data = await api('/auth/login', { method: 'POST', body: { email, password, role } });
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ ...data.user, token: data.token })
    );
    return { ok: true, user: data.user };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ---------- Session ----------
function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch (e) {
    return null;
  }
}

function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
  window.location.href = 'login.html';
}

// Call at the top of a protected page. Redirects to login if the
// person isn't signed in with the required role. (The server checks
// the role again on every request — this is only for convenience.)
function requireRole(role) {
  const session = getSession();
  if (!session || session.role !== role) {
    window.location.replace('login.html');
    return null;
  }
  return session;
}

// ---------- Bookings ----------
// A booking from the server looks like:
// { id, level, spotNumber, startTime, endTime, mine,
//   name, email, vehicleNumber, category, duration, amount, bookedAt }
// (startTime / endTime / bookedAt are epoch milliseconds; the personal
//  fields are only sent for your own bookings, or to an admin.)

// Bookings are kept in a map under the key "B<level>-<spotNumber>", e.g. "B2-A5"
function bookingKey(level, spotNumber) {
  return `B${level}-${spotNumber}`;
}

// Downloads every active booking from the database
async function fetchBookings() {
  const list = await api('/bookings');
  const map = {};
  list.forEach((b) => {
    map[bookingKey(b.level, b.spotNumber)] = b;
  });
  return map;
}

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatSlot(b) {
  return `${formatTime(b.startTime)} – ${formatTime(b.endTime)}`;
}

// Turns a "car already exists" / "spot taken" server reply into a friendly message
function bookingErrorMessage(err) {
  const d = err.data || {};
  if (d.code === 'CAR_EXISTS' && d.endTime) {
    return `${d.error.replace(/ — it is already.*$/, '')} — it is registered until ${formatTime(d.endTime)}${d.level ? ` in Basement ${d.level}` : ''}.`;
  }
  return err.message;
}

// ---------- Vehicle photos ----------
// Photos are private (only the owner and admins may see them), so the browser
// downloads them with the login token and shows them from a temporary blob address.
const photoUrlCache = {};

async function getPhotoUrl(bookingId) {
  if (photoUrlCache[bookingId]) return photoUrlCache[bookingId];
  const session = getSession();
  const res = await fetch(`/api/bookings/${bookingId}/photo`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  if (!res.ok) throw new Error('Photo unavailable');
  const url = URL.createObjectURL(await res.blob());
  photoUrlCache[bookingId] = url;
  return url;
}

// Puts the booking's photo into <img>. If the <img> sits inside an <a>, clicking it opens the full photo in a new tab.
async function showPhoto(imgEl, bookingId) {
  try {
    const url = await getPhotoUrl(bookingId);
    imgEl.src = url;
    imgEl.classList.remove('hidden');
    const link = imgEl.closest('a');
    if (link) link.href = url;
  } catch (e) {
    imgEl.alt = 'Photo unavailable';
  }
}
