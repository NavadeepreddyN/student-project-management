/**
 * Minimal REST API client with automatic JWT access-token refresh.
 * Uses VITE_API_BASE_URL in Vercel production (e.g. https://<service>.onrender.com/api)
 * and defaults to /api for local Vite proxy and Docker Nginx proxy.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');

const TOKEN_KEYS = {
  access: 'klu_access_token',
  refresh: 'klu_refresh_token',
};

export function getStoredTokens() {
  return {
    access: localStorage.getItem(TOKEN_KEYS.access),
    refresh: localStorage.getItem(TOKEN_KEYS.refresh),
  };
}

export function storeTokens(access, refresh) {
  if (access) localStorage.setItem(TOKEN_KEYS.access, access);
  if (refresh) localStorage.setItem(TOKEN_KEYS.refresh, refresh);
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_KEYS.access);
  localStorage.removeItem(TOKEN_KEYS.refresh);
}

async function refreshAccessToken() {
  const { refresh } = getStoredTokens();
  if (!refresh) return null;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) {
      clearTokens();
      return null;
    }
    const data = await res.json();
    storeTokens(data.access, data.refresh || refresh);
    return data.access;
  } catch {
    return null;
  }
}

export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', body, auth = true, retry = true } = options;
  const headers = { 'Content-Type': 'application/json' };

  if (auth) {
    const { access } = getStoredTokens();
    if (access) {
      headers.Authorization = `Bearer ${access}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const err = new Error('Unable to reach the Django API server. Ensure backend is running on port 8000.');
    err.status = 0;
    throw err;
  }

  if (response.status === 401 && auth && retry) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiRequest(endpoint, { ...options, retry: false });
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const err = new Error(
      data?.message || data?.detail || `Request failed (${response.status})`
    );
    err.status = response.status;
    err.errors = data?.errors || {};
    throw err;
  }

  return data;
}
