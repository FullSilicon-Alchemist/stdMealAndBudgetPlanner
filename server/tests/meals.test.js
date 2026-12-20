import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Meal } from '../src/models/Meal.js';
import { makeApp, request, resetData, signIn, startDb, stopDb } from './helpers.js';

const app = makeApp();
let users;
let haroon;
let mhbutt;

before(startDb);
after(stopDb);
beforeEach(async () => {
  users = await resetData();
  haroon = await signIn(app, 'haroon');
  mhbutt = await signIn(app, 'mhbutt');
});

const newMeal = {
  name: 'Chicken shawarma',
  day: 'Saturday',
  type: 'Dinner',
  cost: 280,
  calories: 700,
  prep: 0,
};

describe('meals: normal operations', () => {
  test('lists only my meals, in week order', async () => {
    const res = await haroon.get('/api/meals');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.total, 10);
    assert.equal(res.body.data.items[0].name, 'Anda paratha & chai');
    assert.equal(res.body.data.items.at(-1).day, 'Sunday');
  });

  test('filters by search text, day, type and max cost; sorts by cost', async () => {
    const q = await haroon.get('/api/meals').query({ q: 'chai' });
    assert.deepEqual(
      q.body.data.items.map((m) => m.name).sort(),
      ['Anda paratha & chai', 'Samosa & chai']
    );

    const day = await haroon.get('/api/meals').query({ day: 'Thursday', type: 'Dinner' });
    assert.deepEqual(day.body.data.items.map((m) => m.name), ['Mix sabzi & roti']);

    const cheap = await haroon.get('/api/meals').query({ max: 80, sort: 'cost-desc' });
    assert.deepEqual(cheap.body.data.items.map((m) => m.cost), [80, 70, 60]);
  });

  test('regex characters in search are treated as plain text', async () => {
    const res = await haroon.get('/api/meals').query({ q: '.*' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.items.length, 0);
  });

  test('create returns 201 and the meal; read it back by id', async () => {
    const created = await haroon.post('/api/meals').send(newMeal);
    assert.equal(created.status, 201);
    assert.equal(created.body.data.name, 'Chicken shawarma');

    const read = await haroon.get(`/api/meals/${created.body.data.id}`);
    assert.equal(read.status, 200);
    assert.equal(read.body.data.cost, 280);
  });

  test('update changes the record and a later read shows the new values', async () => {
    const { body } = await haroon.get('/api/meals').query({ q: 'Daal' });
    const id = body.data.items[0].id;
    const res = await haroon.put(`/api/meals/${id}`).send({
      name: 'Daal chawal & salad',
      day: 'Monday',
      type: 'Dinner',
      cost: 200,
      calories: 650,
      prep: 30,
    });
    assert.equal(res.status, 200);
    const again = await haroon.get(`/api/meals/${id}`);
    assert.equal(again.body.data.name, 'Daal chawal & salad');
    assert.equal(again.body.data.cost, 200);
  });

  test('a taken slot returns 409; replace=true swaps the meal', async () => {
    const clash = { ...newMeal, day: 'Monday', type: 'Dinner' };
    const conflict = await haroon.post('/api/meals').send(clash);
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.existing.name, 'Daal chawal');

    const swap = await haroon.post('/api/meals').send({ ...clash, replace: true });
    assert.equal(swap.status, 201);
    assert.equal(
      await Meal.countDocuments({ owner: users.haroon._id, day: 'Monday', type: 'Dinner' }),
      1
    );
  });

  test('delete returns 204, then the meal is gone (404)', async () => {
    const { body } = await haroon.get('/api/meals');
    const id = body.data.items[0].id;
    assert.equal((await haroon.delete(`/api/meals/${id}`)).status, 204);
    assert.equal((await haroon.get(`/api/meals/${id}`)).status, 404);
  });

  test('clear all needs ?all=true; sample reset restores ten meals', async () => {
    assert.equal((await haroon.delete('/api/meals')).status, 400);
    const cleared = await haroon.delete('/api/meals').query({ all: 'true' });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.data.deleted, 10);

    const empty = await haroon.get('/api/meals');
    assert.equal(empty.body.data.total, 0);

    const reset = await haroon.post('/api/meals/sample');
    assert.equal(reset.status, 200);
    assert.equal(reset.body.data.total, 10);
  });

  test('slot check reports whether a slot is free', async () => {
    const taken = await haroon.get('/api/meals/slot').query({ day: 'Monday', type: 'Dinner' });
    assert.equal(taken.body.data.free, false);
    const free = await haroon.get('/api/meals/slot').query({ day: 'Sunday', type: 'Dinner' });
    assert.equal(free.body.data.free, true);
  });

  test('summary totals and per-day breakdown come from an aggregation', async () => {
    const res = await haroon.get('/api/me/summary');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.budget, 2000);
    assert.equal(res.body.data.totals.meals, 10);
    assert.equal(res.body.data.totals.cost, 1570);
    assert.equal(res.body.data.days.length, 7);
    assert.deepEqual(res.body.data.days[0], {
      day: 'Monday',
      meals: 2,
      cost: 300,
      calories: 1050,
    });
    assert.equal(res.body.data.types.find((t) => t.type === 'Lunch').cost, 700);
    assert.ok(res.body.data.swaps.length > 0, 'cheaper ideas are suggested');
  });

  test('budget can be saved', async () => {
    const res = await haroon.put('/api/me/budget').send({ budget: 2500 });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.weeklyBudget, 2500);
  });
});

describe('meals: invalid and unauthorized operations', () => {
  test('signed-out requests are rejected with 401', async () => {
    assert.equal((await request(app).get('/api/meals')).status, 401);
    assert.equal((await request(app).post('/api/meals').send(newMeal)).status, 401);
    assert.equal((await request(app).get('/api/me/summary')).status, 401);
    assert.equal((await request(app).put('/api/me/budget').send({ budget: 900 })).status, 401);
  });

  test('server-side validation returns 422 with a message per field', async () => {
    const res = await haroon.post('/api/meals').send({
      name: '<script>',
      day: 'Funday',
      type: 'Brunch',
      cost: 12.5,
      calories: 10,
      prep: 999,
    });
    assert.equal(res.status, 422);
    const f = res.body.error.fields;
    for (const key of ['name', 'day', 'type', 'cost', 'calories', 'prep']) {
      assert.ok(f[key], `${key} error`);
    }

    const missing = await haroon.post('/api/meals').send({});
    assert.equal(missing.status, 422);

    const objectInjection = await haroon.post('/api/meals').send({ ...newMeal, name: { $gt: '' } });
    assert.equal(objectInjection.status, 422);
  });

  test('invalid filters and budgets return 422', async () => {
    assert.equal((await haroon.get('/api/meals').query({ day: 'Funday' })).status, 422);
    assert.equal((await haroon.get('/api/meals').query({ sort: 'random' })).status, 422);
    assert.equal((await haroon.get('/api/meals').query({ max: '-5' })).status, 422);
    assert.equal((await haroon.put('/api/me/budget').send({ budget: 50 })).status, 422);
  });

  test("updating or deleting another user's meal returns 404 and leaves it untouched", async () => {
    const theirs = await Meal.findOne({ owner: users.mhbutt._id });
    const id = theirs._id.toString();

    assert.equal((await haroon.get(`/api/meals/${id}`)).status, 404);
    const put = await haroon.put(`/api/meals/${id}`).send({ ...newMeal, name: 'Hacked' });
    assert.equal(put.status, 404);
    assert.equal((await haroon.delete(`/api/meals/${id}`)).status, 404);

    const still = await Meal.findById(id);
    assert.equal(still.name, theirs.name);

    // mhbutt can still see it.
    assert.equal((await mhbutt.get(`/api/meals/${id}`)).status, 200);
  });

  test('clearing all meals only clears my own', async () => {
    await haroon.delete('/api/meals').query({ all: 'true' });
    assert.equal(await Meal.countDocuments({ owner: users.mhbutt._id }), 3);
  });

  test('a malformed id returns 400 and a missing one 404', async () => {
    assert.equal((await haroon.get('/api/meals/not-an-id')).status, 400);
    assert.equal((await haroon.put('/api/meals/123').send(newMeal)).status, 400);
    assert.equal((await haroon.get('/api/meals/0123456789abcdef01234567')).status, 404);
  });
});
