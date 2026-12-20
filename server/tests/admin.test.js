import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, request, resetData, signIn, startDb, stopDb } from './helpers.js';

const app = makeApp();
let users;
let admin;
let haroon;

before(startDb);
after(stopDb);
beforeEach(async () => {
  users = await resetData();
  [admin, haroon] = await Promise.all([signIn(app, 'admin'), signIn(app, 'haroon')]);
});

describe('admin: normal operations', () => {
  test('overview returns totals and one row per user with planned spend', async () => {
    const res = await admin.get('/api/admin/overview');
    assert.equal(res.status, 200);
    const { totals, users: rows } = res.body.data;
    assert.equal(totals.users, 3);
    assert.equal(totals.meals, 13);
    assert.deepEqual(totals.ideas, { pending: 1, approved: 10, rejected: 0 });
    assert.equal(totals.overBudgetUsers, 1);

    const mhbutt = rows.find((u) => u.email === 'mhbutt@example.com');
    assert.equal(mhbutt.planned, 650);
    assert.equal(mhbutt.overBudget, true);
    assert.equal(rows[0].email, 'mhbutt@example.com', 'over-budget users are listed first');
    assert.equal(rows.find((u) => u.email === 'mharoonabid@example.com').planned, 1570);
    assert.ok(rows.every((u) => u.passwordHash === undefined));
  });

  test('overview can be searched and filtered to over-budget users', async () => {
    const q = await admin.get('/api/admin/overview').query({ q: 'haroon' });
    assert.deepEqual(q.body.data.users.map((u) => u.email), ['mharoonabid@example.com']);
    const over = await admin.get('/api/admin/overview').query({ over: 'true' });
    assert.deepEqual(over.body.data.users.map((u) => u.email), ['mhbutt@example.com']);
  });

  test('an admin can promote a student', async () => {
    const res = await admin
      .patch(`/api/admin/users/${users.haroon.id}/role`)
      .send({ role: 'admin' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.role, 'admin');
    // The change applies to Haroon's existing session straight away.
    assert.equal((await haroon.get('/api/admin/overview')).status, 200);
  });
});

describe('admin: invalid and unauthorized operations', () => {
  test('students get 403 and signed-out visitors 401', async () => {
    assert.equal((await haroon.get('/api/admin/overview')).status, 403);
    assert.equal(
      (await haroon.patch(`/api/admin/users/${users.haroon.id}/role`).send({ role: 'admin' }))
        .status,
      403
    );
    assert.equal((await request(app).get('/api/admin/overview')).status, 401);
  });

  test('a demoted admin loses access on the next request', async () => {
    const second = await signIn(app, 'haroon');
    await admin.patch(`/api/admin/users/${users.haroon.id}/role`).send({ role: 'admin' });
    assert.equal((await second.get('/api/admin/overview')).status, 200);
    await admin.patch(`/api/admin/users/${users.haroon.id}/role`).send({ role: 'student' });
    assert.equal((await second.get('/api/admin/overview')).status, 403);
  });

  test('admins cannot change their own role (409); bad role 422; bad id 400; unknown user 404', async () => {
    assert.equal(
      (await admin.patch(`/api/admin/users/${users.admin.id}/role`).send({ role: 'student' }))
        .status,
      409
    );
    assert.equal(
      (await admin.patch(`/api/admin/users/${users.haroon.id}/role`).send({ role: 'owner' }))
        .status,
      422
    );
    assert.equal(
      (await admin.patch('/api/admin/users/xyz/role').send({ role: 'admin' })).status,
      400
    );
    assert.equal(
      (await admin.patch('/api/admin/users/0123456789abcdef01234567/role').send({ role: 'admin' }))
        .status,
      404
    );
  });

  test('invalid overview filters return 422', async () => {
    assert.equal((await admin.get('/api/admin/overview').query({ over: 'maybe' })).status, 422);
  });
});
