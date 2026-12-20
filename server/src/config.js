import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = resolve(__dirname, '..');

/**
 * Minimal zero-dependency .env loader.
 * Real environment variables (e.g. Render dashboard / CI) always take precedence.
 */
export function loadEnvFile(filePath = resolve(SERVER_DIR, '.env')) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (!key || process.env[key] !== undefined) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

export function loadConfig() {
  loadEnvFile();

  const env = process.env.NODE_ENV || 'development';
  const port = Number.parseInt(process.env.PORT || '4000', 10) || 4000;
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/meal_planner';
  const jwtSecret = process.env.JWT_SECRET || '';
  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '2h';
  const bcryptRounds = Number.parseInt(process.env.BCRYPT_ROUNDS || '12', 10) || 12;
  const loginRateLimit = Number.parseInt(process.env.LOGIN_RATE_LIMIT || '10', 10) || 10;
  const autoSeed = process.env.AUTO_SEED !== 'false';

  const originList = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://localhost:4000')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (process.env.RENDER_EXTERNAL_URL) {
    const renderOrigin = process.env.RENDER_EXTERNAL_URL.trim().replace(/\/+$/, '');
    if (renderOrigin && !originList.includes(renderOrigin)) {
      originList.push(renderOrigin);
    }
  }

  if (env !== 'test') {
    if (!jwtSecret || jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be set and at least 32 characters long.');
    }
    if (env === 'production' && jwtSecret.includes('replace-me')) {
      throw new Error('JWT_SECRET cannot use the placeholder value in production.');
    }
  }

  return {
    env,
    port,
    mongoUri,
    jwtSecret: jwtSecret || 'dev-only-fallback-secret-never-used-in-production-32+',
    jwtExpiresIn,
    bcryptRounds,
    loginRateLimit,
    allowedOrigins: originList,
    autoSeed,
  };
}
