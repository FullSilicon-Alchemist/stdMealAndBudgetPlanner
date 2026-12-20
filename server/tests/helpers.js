/**
 * Test helpers: an in-memory MongoDB (or MONGODB_TEST_URI), a fresh app and
 * seeded demo data for every test file.
 */
import { existsSync } from 'node:fs';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { seed, DEMO_USERS } from '../src/seed.js';

process.env.NODE_ENV = 'test';

export const TEST_CONFIG = {
  env: 'test',
  jwtSecret: 'test-secret-that-is-definitely-longer-than-32-chars',
  jwtExpiresIn: '1h',
  bcryptRounds: 4, // fast hashing in tests only
  allowedOrigins: ['http://localhost:5173'],
  loginRateLimit: 1000,
};

let memory = null;

export async function startDb() {
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    const systemBinary = process.env.MONGOMS_SYSTEM_BINARY ?? (existsSync('/usr/bin/mongod') ? '/usr/bin/mongod' : undefined);
    memory = await MongoMemoryServer.create(systemBinary ? { binary: { systemBinary } } : {});
    uri = memory.getUri('meal_planner_test');
  }
  await mongoose.connect(uri);
  await mongoose.connection.syncIndexes();
}

export async function resetData() {
  await mongoose.connection.db.dropDatabase();
  await mongoose.connection.syncIndexes();
  return seed({ fresh: true, rounds: 4, log: () => {} });
}

export async function stopDb() {
  await mongoose.disconnect();
  if (memory) await memory.stop();
}

export function makeApp(overrides = {}) {
  return createApp({ ...TEST_CONFIG, ...overrides });
}

/** A supertest agent that keeps the auth cookie, already signed in as a demo user. */
export async function signIn(app, who) {
  const agent = request.agent(app);
  const u = DEMO_USERS[who];
  const res = await agent.post('/api/auth/login').send({ email: u.email, password: u.password });
  if (res.status !== 200) throw new Error(`Could not sign in as ${who}: ${res.status}`);
  return agent;
}

export { request, DEMO_USERS };
