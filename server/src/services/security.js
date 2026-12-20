import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { AppError } from './http.js';

export const AUTH_COOKIE_NAME = 'mbp_token';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function signAuthToken(user, config) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn || '2h' }
  );
}

export function setAuthCookie(res, token, config) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.env === 'production',
    path: '/',
    maxAge: 2 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res, config) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.env === 'production',
    path: '/',
  });
}

/**
 * Verifies the HttpOnly JWT cookie and loads the current user from MongoDB
 * so role promotions/demotions take effect immediately on the next request.
 */
export function requireAuth(config) {
  return async (req, _res, next) => {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      return next(new AppError(401, 'unauthenticated', 'Please sign in to continue.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      return next(new AppError(401, 'invalid_session', 'Your session has expired. Please sign in again.'));
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new AppError(401, 'invalid_session', 'Account not found. Please sign in again.'));
    }

    req.user = user;
    return next();
  };
}

export function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(new AppError(401, 'unauthenticated', 'Please sign in to continue.'));
  }
  if (req.user.role !== 'admin') {
    return next(new AppError(403, 'forbidden', 'Administrator access is required.'));
  }
  return next();
}

/**
 * CSRF defense-in-depth alongside SameSite=Strict cookies:
 * Any mutating request carrying an Origin header must match an allowed origin
 * or the request's own Host (which handles Render's custom/generated domain automatically).
 */
export function checkOrigin(config) {
  const allowed = new Set((config.allowedOrigins || []).map((o) => o.toLowerCase()));

  return (req, _res, next) => {
    if (!MUTATING_METHODS.has(req.method)) return next();

    const origin = req.get('origin');
    if (!origin) return next();

    const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
    if (allowed.has(normalized)) return next();

    // Allow same-origin requests on Render / reverse proxies automatically
    const host = (req.get('x-forwarded-host') || req.get('host') || '').toLowerCase();
    if (host) {
      const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim().toLowerCase();
      if (normalized === `${proto}://${host}` || normalized === `https://${host}` || normalized === `http://${host}`) {
        return next();
      }
    }

    return next(new AppError(403, 'bad_origin', 'Cross-origin state change rejected.'));
  };
}

/**
 * Require application/json for POST/PUT/PATCH requests that include a body.
 */
export function requireJsonContentType(req, _res, next) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return next();

  const len = Number.parseInt(req.get('content-length') || '0', 10);
  const hasTransferEncoding = Boolean(req.get('transfer-encoding'));
  const contentType = req.get('content-type') || '';

  if ((len > 0 || hasTransferEncoding || contentType) && !contentType.toLowerCase().includes('application/json')) {
    return next(new AppError(415, 'unsupported_media_type', 'Requests with a body must use Content-Type: application/json.'));
  }
  return next();
}
