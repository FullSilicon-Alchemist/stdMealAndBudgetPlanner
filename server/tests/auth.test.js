import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../src/models/User.js';
import { makeApp, request, resetData, signIn, startDb, stopDb, DEMO_USERS } from './helpers.js';

const app = makeApp();

before(startDb);
after(stopDb);
beforeEach(resetData);

describe('auth: normal operations', () => {
  test('register creates a student, hashes the password and sets an HttpOnly cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ displayName: 'Zara Khan', email: 'ZARA@Example.com', password: 'Secret123', role: 'admin' });

    assert.equal(res.status, 201);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.data.user.email, 'zara@example.com');
    assert.equal(res.body.data.user.role, 'student', 'role in the body must be ignored');
    assert.equal(res.body.data.user.passwordHash, undefined);

    const cookie = res.headers['set-cookie'].join(';');
    assert.match(cookie, /mbp_token=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);

    const stored = await User.findOne({ email: 'zara@example.com' }).select('+passwordHash');
    assert.notEqual(stored.passwordHash, 'Secret123');
    assert.match(stored.passwordHash, /^\$2[aby]\$/, 'stored as a bcrypt hash');
  });

  test('login then /me returns the user; logout ends the session', async () => {
    const agent = await signIn(app, 'haroon');
    const me = await agent.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.user.email, 'mharoonabid@example.com');
    assert.equal(me.body.data.user.displayName, 'Muhammad Haroon Abid');
    assert.equal(me.body.data.user.role, 'student');

    const out = await agent.post('/api/auth/logout');
    assert.equal(out.status, 204);
    assert.equal((await agent.get('/api/auth/me')).status, 401);
  });

  test('health endpoint reports the database', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.db, 'up');
  });
});

describe('auth: invalid and unauthorized operations', () => {
  test('registration rejects weak data with 422 and field messages', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ displayName: 'Z', email: 'nope', password: 'short' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'validation_failed');
    assert.ok(res.body.error.fields.displayName);
    assert.ok(res.body.error.fields.email);
    assert.ok(res.body.error.fields.password);
  });

  test('duplicate email returns 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ displayName: 'Copy', email: DEMO_USERS.haroon.email, password: 'Another123' });
    assert.equal(res.status, 409);
  });

  test('wrong password and unknown email both return the same 401', async () => {
    const a = await request(app)
      .post('/api/auth/login')
      .send({ email: DEMO_USERS.haroon.email, password: 'Wrong#123' });
    const b = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@example.com', password: 'Wrong#123' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error.message, b.body.error.message);
  });

  test('/me without a cookie or with a forged token returns 401', async () => {
    assert.equal((await request(app).get('/api/auth/me')).status, 401);
    const forged = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'mbp_token=eyJhbGciOiJIUzI1NiJ9.e30.forged');
    assert.equal(forged.status, 401);
  });

  test('malformed JSON is 400, a non-JSON body is 415, a foreign Origin is 403', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.error.code, 'bad_json');

    const text = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'text/plain')
      .send('email=a');
    assert.equal(text.status, 415);

    const evil = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: DEMO_USERS.haroon.email, password: DEMO_USERS.haroon.password });
    assert.equal(evil.status, 403);
    assert.equal(evil.body.error.code, 'bad_origin');
  });

  test('too many sign-in attempts return 429', async () => {
    const limited = makeApp({ loginRateLimit: 2 });
    const body = { email: DEMO_USERS.haroon.email, password: 'Wrong#123' };
    await request(limited).post('/api/auth/login').send(body);
    await request(limited).post('/api/auth/login').send(body);
    const third = await request(limited).post('/api/auth/login').send(body);
    assert.equal(third.status, 429);
  });

  test('unknown API route returns a JSON 404', async () => {
    const res = await request(app).get('/api/nothing-here');
    assert.equal(res.status, 404);
    assert.equal(res.body.ok, false);
  });
});
