import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { createAuthRouter } from './routes/auth.js';
import { createMealsRouter } from './routes/meals.js';
import { createMeRouter } from './routes/me.js';
import { createIdeasRouter } from './routes/ideas.js';
import { createAdminRouter } from './routes/admin.js';
import { AppError, fail, ok } from './services/http.js';
import { checkOrigin, requireJsonContentType } from './services/security.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = resolve(__dirname, '../../client/dist');

export function createApp(config) {
  const app = express();

  // Required on Render (and any reverse proxy) so req.ip and req.secure work accurately
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      hsts: config.env === 'production',
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: config.env === 'production' ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(cookieParser());

  // Health check for Render and uptime monitors
  app.get('/api/health', (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    if (!dbUp) {
      return fail(res, 503, 'db_unavailable', 'Database connection is not ready.');
    }
    return ok(res, {
      status: 'ok',
      db: 'up',
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // Strict JSON + Origin checks on all /api routes
  app.use('/api', checkOrigin(config));
  app.use('/api', requireJsonContentType);
  app.use('/api', express.json({ limit: '64kb' }));

  app.use('/api/auth', createAuthRouter(config));
  app.use('/api/meals', createMealsRouter(config));
  app.use('/api/me', createMeRouter(config));
  app.use('/api/ideas', createIdeasRouter(config));
  app.use('/api/admin', createAdminRouter(config));

  // Any unmatched /api/* path returns a clean JSON 404
  app.use('/api', (_req, res) => {
    return fail(res, 404, 'not_found', 'API endpoint not found.');
  });

  // Serve built React SPA in production / when client/dist is available (single-service Render deploy)
  const indexHtml = resolve(CLIENT_DIST, 'index.html');
  if (config.env !== 'test' && existsSync(indexHtml)) {
    app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1d' }));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        return res.sendFile(indexHtml);
      }
      return next();
    });
  }

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return fail(res, err.status, err.code, err.message, err.extra);
    }

    if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
      return fail(res, 400, 'bad_json', 'Request body must be valid JSON.');
    }

    if (err?.code === 11000) {
      return fail(res, 409, 'duplicate_record', 'A conflicting record already exists.');
    }

    if (err?.name === 'ValidationError') {
      const fields = {};
      for (const [k, v] of Object.entries(err.errors || {})) {
        fields[k] = v.message;
      }
      return fail(res, 422, 'validation_failed', 'Validation failed.', { fields });
    }

    if (config.env !== 'test') {
      console.error('[server error]', err);
    }
    return fail(res, 500, 'server_error', 'An unexpected server error occurred.');
  });

  return app;
}
