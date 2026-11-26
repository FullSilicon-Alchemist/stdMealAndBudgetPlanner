import { ApiError } from './errors.js';
import { demoRequest } from './demo-api.js';

export { ApiError };

/*
 * All server calls go through request(). It uses fetch() with async/await,
 * sends the CSRF token on every change (POST/PUT/DELETE) and turns every
 * failure into an ApiError so the UI can show a clear message.
 */

let csrfToken = '';
let demoMode = false;

export const isDemo = () => demoMode;
export const setCsrfToken = (token) => { csrfToken = token || ''; };

/** GitHub Pages (or ?demo=1) has no PHP, so use the in-browser stand-in. */
function shouldUseDemo() {
  return location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).get('demo') === '1';
}

/** First call: who am I, and what is my CSRF token? */
export async function init() {
  demoMode = shouldUseDemo();
  const data = await request('GET', 'api/session.php');
  setCsrfToken(data.csrf);
  return data;
}

/**
 * @param {'GET'|'POST'|'PUT'|'DELETE'} method
 * @param {string} url
 * @param {object} [body]       sent as JSON
 * @param {{signal?: AbortSignal}} [options]
 * @returns {Promise<any>}      the "data" part of the server's JSON envelope
 */
export async function request(method, url, body, options = {}) {
  if (demoMode) {
    return demoRequest(method, url, body, options.signal);
  }

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal: options.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'network', 'Could not reach the server. Check your connection and try again.');
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* not JSON: handled below */
  }

  if (!payload || typeof payload !== 'object') {
    throw new ApiError(response.status, 'bad_response', 'The server sent an unexpected response (status ' + response.status + ').');
  }
  if (!response.ok || payload.ok !== true) {
    const e = payload.error || {};
    throw new ApiError(response.status, e.code || 'error', e.message || 'The request failed.', e.fields || {});
  }
  return payload.data;
}
