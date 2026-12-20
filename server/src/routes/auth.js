import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { AppError, ok, validationError } from '../services/http.js';
import {
  clearAuthCookie,
  requireAuth,
  setAuthCookie,
  signAuthToken,
} from '../services/security.js';
import { validateLogin, validateRegistration } from '../services/validation.js';

export function createAuthRouter(config) {
  const router = Router();

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.loginRateLimit || 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'rate_limited', 'Too many authentication attempts. Please wait a few minutes and try again.')),
  });

  router.post('/register', authLimiter, async (req, res, next) => {
    try {
      const { data, fields } = validateRegistration(req.body);
      if (Object.keys(fields).length > 0) {
        return next(validationError(fields));
      }

      const existing = await User.findOne({ email: data.email });
      if (existing) {
        return next(
          new AppError(409, 'email_taken', 'An account with this email already exists.', {
            fields: { email: 'This email is already registered.' },
          })
        );
      }

      const passwordHash = await bcrypt.hash(data.password, config.bcryptRounds);
      const user = await User.create({
        email: data.email,
        displayName: data.displayName,
        passwordHash,
        role: 'student', // Always student; role in request body is ignored.
        weeklyBudget: 2000,
      });

      const token = signAuthToken(user, config);
      setAuthCookie(res, token, config);
      return ok(res, { user: user.toPublic() }, 201);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', authLimiter, async (req, res, next) => {
    try {
      const { data, fields } = validateLogin(req.body);
      if (Object.keys(fields).length > 0) {
        return next(validationError(fields));
      }

      const user = await User.findOne({ email: data.email }).select('+passwordHash');
      const matched = user ? await bcrypt.compare(data.password, user.passwordHash) : false;

      if (!user || !matched) {
        return next(new AppError(401, 'invalid_credentials', 'Invalid email or password.'));
      }

      const token = signAuthToken(user, config);
      setAuthCookie(res, token, config);
      return ok(res, { user: user.toPublic() }, 200);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearAuthCookie(res, config);
    return res.status(204).end();
  });

  router.get('/me', requireAuth(config), (req, res) => {
    return ok(res, { user: req.user.toPublic() });
  });

  return router;
}
