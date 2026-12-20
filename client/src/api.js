/**
 * Typed-style fetch wrapper for the Express JSON API.
 * All requests send cookies automatically (same-origin) and unwrap { ok, data / error }.
 */

export class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message || 'Request failed.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'request_failed';
    this.fields = extra.fields || {};
    this.existing = extra.existing || null;
  }
}

async function request(path, options = {}) {
  const { method = 'GET', body, params, signal } = options;

  let url = path;
  if (params) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    }
    const str = qs.toString();
    if (str) url += `?${str}`;
  }

  const headers = { Accept: 'application/json' };
  const fetchOpts = {
    method,
    headers,
    credentials: 'same-origin',
    signal,
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOpts.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, fetchOpts);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'network_error', 'Could not reach the server. Check your connection and try again.');
  }

  if (res.status === 204) return null;

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError(res.status, 'bad_response', 'The server returned an unexpected response.');
  }

  if (!res.ok || !payload?.ok) {
    const err = payload?.error || {};
    throw new ApiError(res.status, err.code, err.message || `Request failed (${res.status}).`, {
      fields: err.fields,
      existing: err.existing,
    });
  }

  return payload.data;
}

export const api = {
  // Auth
  me: () => request('/api/auth/me'),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  register: (body) => request('/api/auth/register', { method: 'POST', body }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // Budget & Summary
  getSummary: () => request('/api/me/summary'),
  saveBudget: (budget) => request('/api/me/budget', { method: 'PUT', body: { budget } }),

  // Meals
  listMeals: (params, signal) => request('/api/meals', { params, signal }),
  checkSlot: (day, type, signal) => request('/api/meals/slot', { params: { day, type }, signal }),
  createMeal: (body) => request('/api/meals', { method: 'POST', body }),
  updateMeal: (id, body) => request(`/api/meals/${id}`, { method: 'PUT', body }),
  deleteMeal: (id) => request(`/api/meals/${id}`, { method: 'DELETE' }),
  clearAllMeals: () => request('/api/meals', { method: 'DELETE', params: { all: 'true' } }),
  resetSampleMeals: () => request('/api/meals/sample', { method: 'POST' }),

  // Community Meal Ideas
  listIdeas: (params, signal) => request('/api/ideas', { params, signal }),
  createIdea: (body) => request('/api/ideas', { method: 'POST', body }),
  updateIdea: (id, body) => request(`/api/ideas/${id}`, { method: 'PUT', body }),
  deleteIdea: (id) => request(`/api/ideas/${id}`, { method: 'DELETE' }),
  reviewIdea: (id, body) => request(`/api/ideas/${id}/review`, { method: 'PATCH', body }),
  planIdea: (id, body) => request(`/api/ideas/${id}/plan`, { method: 'POST', body }),

  // Admin
  adminOverview: (params, signal) => request('/api/admin/overview', { params, signal }),
  setUserRole: (id, role) => request(`/api/admin/users/${id}/role`, { method: 'PATCH', body: { role } }),
};
