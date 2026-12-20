import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { MealIdea } from '../src/models/MealIdea.js';
import { Meal } from '../src/models/Meal.js';
import { makeApp, request, resetData, signIn, startDb, stopDb } from './helpers.js';

const app = makeApp();
let users;
let admin;
let haroon;
let mhbutt;
let pendingIdea; // mhbutt's pending "Maggi with veggies"
let approvedIdea; // an admin-approved idea

before(startDb);
after(stopDb);
beforeEach(async () => {
  users = await resetData();
  [admin, haroon, mhbutt] = await Promise.all([
    signIn(app, 'admin'),
    signIn(app, 'haroon'),
    signIn(app, 'mhbutt'),
  ]);
  pendingIdea = await MealIdea.findOne({ status: 'pending' });
  approvedIdea = await MealIdea.findOne({ status: 'approved', name: 'Roasted chana' });
});

const idea = {
  name: 'Peanut butter toast',
  type: 'Breakfast',
  cost: 70,
  calories: 350,
  prep: 3,
  tags: ['quick', 'budget'],
  notes: 'Two slices.',
};

describe('ideas: normal operations', () => {
  test('students see approved ideas plus their own pending ones', async () => {
    const asHaroon = await haroon.get('/api/ideas').query({ limit: 50 });
    assert.equal(asHaroon.status, 200);
    assert.equal(asHaroon.body.data.total, 10);
    assert.ok(asHaroon.body.data.items.every((i) => i.status === 'approved'));

    const asMhbutt = await mhbutt.get('/api/ideas').query({ limit: 50 });
    assert.equal(asMhbutt.body.data.total, 11);

    const asAdmin = await admin.get('/api/ideas').query({ status: 'pending' });
    assert.equal(asAdmin.body.data.total, 1);
  });

  test('search and filters: text, type, tag, max cost, sort and paging', async () => {
    const tag = await haroon.get('/api/ideas').query({ tag: 'high protein', type: 'Snack' });
    assert.deepEqual(tag.body.data.items.map((i) => i.name), ['Roasted chana']);

    const cheap = await haroon.get('/api/ideas').query({ max: 70, sort: 'cost-asc' });
    assert.deepEqual(cheap.body.data.items.map((i) => i.cost), [40, 60, 70]);

    const text = await haroon.get('/api/ideas').query({ q: 'exams' });
    assert.equal(text.body.data.items[0].name, 'Khichdi with raita');

    const page = await haroon.get('/api/ideas').query({ limit: 4, page: 3 });
    assert.equal(page.body.data.items.length, 2);
    assert.equal(page.body.data.pages, 3);
    assert.ok(page.body.data.tags.includes('budget'));
  });

  test("a student's new idea is saved as pending; an admin's as approved", async () => {
    const s = await haroon.post('/api/ideas').send(idea);
    assert.equal(s.status, 201);
    assert.equal(s.body.data.status, 'pending');
    assert.equal(s.body.data.can.edit, true);

    const a = await admin.post('/api/ideas').send({ ...idea, name: 'Admin toast' });
    assert.equal(a.status, 201);
    assert.equal(a.body.data.status, 'approved');
  });

  test('a student can edit and delete their own pending idea', async () => {
    const put = await mhbutt.put(`/api/ideas/${pendingIdea.id}`).send({ ...idea, name: 'Maggi deluxe' });
    assert.equal(put.status, 200);
    assert.equal(put.body.data.name, 'Maggi deluxe');
    assert.equal(put.body.data.status, 'pending');

    assert.equal((await mhbutt.delete(`/api/ideas/${pendingIdea.id}`)).status, 204);
    assert.equal(await MealIdea.countDocuments({ _id: pendingIdea._id }), 0);
  });

  test('an admin approves an idea and it becomes visible to everyone', async () => {
    const res = await admin
      .patch(`/api/ideas/${pendingIdea.id}/review`)
      .send({ status: 'approved', note: 'Nice one' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'approved');
    assert.equal((await haroon.get(`/api/ideas/${pendingIdea.id}`)).status, 200);
  });

  test('an admin can edit or delete any idea', async () => {
    const put = await admin
      .put(`/api/ideas/${pendingIdea.id}`)
      .send({ ...idea, name: 'Fixed by admin' });
    assert.equal(put.status, 200);
    assert.equal((await admin.delete(`/api/ideas/${approvedIdea.id}`)).status, 204);
  });

  test('adding an approved idea to my plan creates a linked meal', async () => {
    const res = await haroon.post(`/api/ideas/${approvedIdea.id}/plan`).send({ day: 'Wednesday' });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.name, 'Roasted chana');
    assert.equal(res.body.data.type, 'Snack');
    assert.equal(res.body.data.sourceIdea, approvedIdea.id);

    const updated = await MealIdea.findById(approvedIdea._id);
    assert.equal(updated.timesPlanned, approvedIdea.timesPlanned + 1);
  });

  test('adding to a taken slot is 409 unless replace is true', async () => {
    // haroon already has a Tuesday snack (Chana chaat).
    const clash = await haroon.post(`/api/ideas/${approvedIdea.id}/plan`).send({ day: 'Tuesday' });
    assert.equal(clash.status, 409);
    const swap = await haroon
      .post(`/api/ideas/${approvedIdea.id}/plan`)
      .send({ day: 'Tuesday', replace: true });
    assert.equal(swap.status, 201);
    assert.equal(
      await Meal.countDocuments({ owner: users.haroon._id, day: 'Tuesday', type: 'Snack' }),
      1
    );
  });
});

describe('ideas: invalid and unauthorized operations', () => {
  test('signed-out requests get 401', async () => {
    assert.equal((await request(app).get('/api/ideas')).status, 401);
    assert.equal((await request(app).post('/api/ideas').send(idea)).status, 401);
  });

  test("another student's pending idea is hidden (404) and cannot be changed", async () => {
    assert.equal((await haroon.get(`/api/ideas/${pendingIdea.id}`)).status, 404);
    assert.equal((await haroon.put(`/api/ideas/${pendingIdea.id}`).send(idea)).status, 404);
    assert.equal((await haroon.delete(`/api/ideas/${pendingIdea.id}`)).status, 404);
    assert.equal((await MealIdea.findById(pendingIdea._id)).name, 'Maggi with veggies');
  });

  test('a student cannot edit or delete an approved idea (403)', async () => {
    const put = await haroon.put(`/api/ideas/${approvedIdea.id}`).send(idea);
    assert.equal(put.status, 403);
    assert.equal((await haroon.delete(`/api/ideas/${approvedIdea.id}`)).status, 403);

    // Even the author loses edit rights once it is approved.
    await admin.patch(`/api/ideas/${pendingIdea.id}/review`).send({ status: 'approved' });
    assert.equal((await mhbutt.put(`/api/ideas/${pendingIdea.id}`).send(idea)).status, 403);
  });

  test('students cannot review ideas (403), even their own', async () => {
    const res = await mhbutt
      .patch(`/api/ideas/${pendingIdea.id}/review`)
      .send({ status: 'approved' });
    assert.equal(res.status, 403);
    assert.equal((await MealIdea.findById(pendingIdea._id)).status, 'pending');
  });

  test('review with a bad status is 422', async () => {
    const res = await admin.patch(`/api/ideas/${pendingIdea.id}/review`).send({ status: 'maybe' });
    assert.equal(res.status, 422);
  });

  test('a pending idea cannot be added to a plan (409); a bad day is 422', async () => {
    assert.equal(
      (await mhbutt.post(`/api/ideas/${pendingIdea.id}/plan`).send({ day: 'Monday' })).status,
      409
    );
    assert.equal(
      (await haroon.post(`/api/ideas/${approvedIdea.id}/plan`).send({ day: 'Someday' })).status,
      422
    );
  });

  test('invalid idea data and filters return 422', async () => {
    const res = await haroon
      .post('/api/ideas')
      .send({ ...idea, tags: ['ok', 'x', 'a', 'b', 'c', 'd'], cost: -1 });
    assert.equal(res.status, 422);
    assert.ok(res.body.error.fields.tags);
    assert.ok(res.body.error.fields.cost);
    assert.equal((await haroon.get('/api/ideas').query({ status: 'secret' })).status, 422);
    assert.equal((await haroon.get('/api/ideas').query({ limit: 500 })).status, 422);
  });

  test('a student cannot use the status filter to see hidden ideas', async () => {
    const res = await haroon.get('/api/ideas').query({ status: 'pending' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.total, 0);
  });
});
