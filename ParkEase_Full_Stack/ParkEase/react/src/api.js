const SESSION_KEY = 'parkease_session';

export function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function saveSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

export async function api(path, { method = 'GET', body } = {}) {
  const session = getSession();
  const headers = {};
  const isForm = body instanceof FormData;
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Is it running?');
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    // Error responses without JSON are surfaced using the HTTP status below.
  }

  if (response.status === 401 && session) {
    clearSession();
    window.dispatchEvent(new Event('parkease:unauthorized'));
    window.location.hash = '#/login';
  }
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export async function fetchVehiclePhotoUrl(bookingId) {
  const session = getSession();
  const response = await fetch(`/api/bookings/${bookingId}/photo`, {
    headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
  });
  if (!response.ok) throw new Error('Photo unavailable');
  return URL.createObjectURL(await response.blob());
}
