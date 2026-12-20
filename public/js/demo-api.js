import { ApiError } from './errors.js';

/*
 * In-browser stand-in for the PHP API, used only on GitHub Pages (which cannot
 * run PHP) or with ?demo=1. It follows the same URLs, status codes and JSON
 * shapes as the real server so the front end code is identical, but everything
 * lives in memory and is lost on reload. The real checks live in /src/*.php.
 */

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const SORTS = ['week', 'cost-asc', 'cost-desc', 'calories-desc'];
const TEXT_RULE = /^[\p{L}\p{N} ,.'&+]+$/u;
const LATENCY_MS = 350; // short delay so loading states are visible

const SAMPLE = [
  ['Anda paratha & chai', 'Monday', 'Breakfast', 120, 450, 10],
  ['Daal chawal', 'Monday', 'Dinner', 180, 600, 30],
  ['Chana chaat', 'Tuesday', 'Snack', 80, 250, 10],
  ['Shared chicken karahi', 'Tuesday', 'Lunch', 300, 800, 40],
  ['Mess biryani', 'Wednesday', 'Lunch', 250, 750, 0],
  ['Oats with banana', 'Thursday', 'Breakfast', 70, 320, 5],
  ['Mix sabzi & roti', 'Thursday', 'Dinner', 140, 480, 30],
  ['Aloo keema & roti', 'Friday', 'Dinner', 220, 650, 35],
  ['Samosa & chai', 'Saturday', 'Snack', 60, 300, 0],
  ['Egg fried rice', 'Sunday', 'Lunch', 150, 550, 20],
];

const store = {
  users: [{ id: 1, email: 'ayesha@example.com', name: 'Ayesha', password: 'Student#2026', budget: 2000 }],
  meals: [],
  nextUserId: 2,
  nextMealId: 1,
  uid: null,
};
loadSamples(1);

function loadSamples(uid) {
  store.meals = store.meals.filter((m) => m.uid !== uid);
  for (const [name, day, type, cost, calories, prep] of SAMPLE) {
    store.meals.push({ id: store.nextMealId++, uid, name, day, type, cost, calories, prep });
  }
}

const delay = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(new DOMException('Aborted', 'AbortError'));
  }, { once: true });
});

function whole(value, min, max) {
  if (typeof value === 'string' && /^-?\d{1,9}$/.test(value.trim())) value = Number(value.trim());
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : null;
}

function validateMeal(body) {
  const errors = {};
  const clean = {};
  const name = cleanText(body.name);
  if (!name) errors.name = 'Meal name is required.';
  else if (name.length < 2 || name.length > 40) errors.name = 'Meal name must be 2 to 40 characters.';
  else if (!TEXT_RULE.test(name)) errors.name = "Use only letters, numbers, spaces and . , ' & +";
  else clean.name = name;

  if (!DAYS.includes(body.day)) errors.day = 'Choose a day of the week.'; else clean.day = body.day;
  if (!TYPES.includes(body.type)) errors.type = 'Choose Breakfast, Lunch, Dinner or Snack.'; else clean.type = body.type;

  const cost = whole(body.cost, 0, 5000);
  if (cost === null) errors.cost = 'Cost must be a whole number from 0 to 5000.'; else clean.cost = cost;
  const calories = whole(body.calories, 50, 3000);
  if (calories === null) errors.calories = 'Calories must be a whole number from 50 to 3000.'; else clean.calories = calories;

  if (body.prep === undefined || body.prep === null || body.prep === '') clean.prep = 0;
  else {
    const prep = whole(body.prep, 0, 240);
    if (prep === null) errors.prep = 'Prep time must be a whole number from 0 to 240 minutes.'; else clean.prep = prep;
  }
  return { clean, errors };
}

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, budget: u.budget };
}

function requireUser() {
  const user = store.users.find((u) => u.id === store.uid);
  if (!user) throw new ApiError(401, 'unauthenticated', 'Please sign in to continue.');
  return user;
}

const toMeal = (m) => ({ id: m.id, name: m.name, day: m.day, type: m.type, cost: m.cost, calories: m.calories, prep: m.prep });
const slotOf = (uid, day, type) => store.meals.find((m) => m.uid === uid && m.day === day && m.type === type);
const slotError = (existing, meal) => {
  const msg = `${meal.day} ${meal.type.toLowerCase()} already has "${existing.name}".`;
  return new ApiError(409, 'slot_taken', msg, { day: msg });
};

function listMeals(user, params) {
  const q = (params.get('q') || '').trim().toLowerCase();
  const day = params.get('day') || 'all';
  const type = params.get('type') || 'all';
  const maxRaw = params.get('max');
  const sort = params.get('sort') || 'week';

  const errors = {};
  if (q.length > 40) errors.q = 'Search text must be 40 characters or fewer.';
  if (day !== 'all' && !DAYS.includes(day)) errors.day = 'Unknown day.';
  if (type !== 'all' && !TYPES.includes(type)) errors.type = 'Unknown meal type.';
  if (!SORTS.includes(sort)) errors.sort = 'Unknown sort option.';
  const max = maxRaw === null || maxRaw === '' ? null : whole(maxRaw, 0, 1000000);
  if (maxRaw !== null && maxRaw !== '' && max === null) errors.max = 'Max cost must be a whole number of 0 or more.';
  if (Object.keys(errors).length) throw new ApiError(422, 'validation_failed', 'One of the filters is not valid.', errors);

  const week = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || TYPES.indexOf(a.type) - TYPES.indexOf(b.type);
  const mine = store.meals.filter((m) => m.uid === user.id);
  const meals = mine
    .filter((m) => (q === '' || m.name.toLowerCase().includes(q))
      && (day === 'all' || m.day === day)
      && (type === 'all' || m.type === type)
      && (max === null || m.cost <= max))
    .sort((a, b) => {
      if (sort === 'cost-asc') return a.cost - b.cost || week(a, b);
      if (sort === 'cost-desc') return b.cost - a.cost || week(a, b);
      if (sort === 'calories-desc') return b.calories - a.calories || week(a, b);
      return week(a, b);
    })
    .map(toMeal);
  return { meals, count: meals.length, total: mine.length };
}

function summary(user) {
  const mine = store.meals.filter((m) => m.uid === user.id);
  const days = DAYS.map((day) => {
    const rows = mine.filter((m) => m.day === day);
    return { day, meals: rows.length, cost: rows.reduce((s, m) => s + m.cost, 0), calories: rows.reduce((s, m) => s + m.calories, 0) };
  });
  const totals = days.reduce((t, d) => ({ meals: t.meals + d.meals, cost: t.cost + d.cost, calories: t.calories + d.calories }), { meals: 0, cost: 0, calories: 0 });
  return { budget: user.budget, totals, days };
}

/** Same signature and results as the real request(): returns data or throws ApiError. */
export async function demoRequest(method, url, body, signal) {
  await delay(LATENCY_MS, signal);
  const u = new URL(url, location.href);
  const route = u.pathname.split('/').pop();
  const p = u.searchParams;

  if (route === 'session.php' && method === 'GET') {
    const user = store.users.find((x) => x.id === store.uid);
    return { user: user ? publicUser(user) : null, csrf: 'demo-token' };
  }

  if (route === 'auth.php' && method === 'POST') {
    if (body?.action === 'logout') { store.uid = null; return { user: null, csrf: 'demo-token' }; }

    if (body?.action === 'login') {
      const email = cleanText(body.email)?.toLowerCase() || '';
      const fields = {};
      if (!email) fields.email = 'Email is required.';
      if (!body.password) fields.password = 'Password is required.';
      if (Object.keys(fields).length) throw new ApiError(422, 'validation_failed', 'Enter your email and password.', fields);
      const user = store.users.find((x) => x.email === email && x.password === body.password);
      if (!user) throw new ApiError(401, 'invalid_credentials', 'Email or password is incorrect.');
      store.uid = user.id;
      return { user: publicUser(user), csrf: 'demo-token' };
    }

    if (body?.action === 'register') {
      const errors = {};
      const name = cleanText(body.display_name);
      const email = cleanText(body.email)?.toLowerCase() || '';
      const pw = typeof body.password === 'string' ? body.password : '';
      if (!name || name.length < 2 || name.length > 40) errors.display_name = 'Name must be 2 to 40 characters.';
      else if (!TEXT_RULE.test(name)) errors.display_name = "Use only letters, numbers, spaces and . , ' & +";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) errors.email = 'Enter a valid email address.';
      if (pw.length < 8 || pw.length > 72) errors.password = 'Password must be 8 to 72 characters.';
      else if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) errors.password = 'Password needs at least one letter and one number.';
      if (Object.keys(errors).length) throw new ApiError(422, 'validation_failed', 'Please fix the highlighted fields.', errors);
      if (store.users.some((x) => x.email === email)) {
        throw new ApiError(409, 'email_taken', 'That email is already registered.', { email: 'That email is already registered.' });
      }
      const user = { id: store.nextUserId++, email, name, password: pw, budget: 2000 };
      store.users.push(user);
      store.uid = user.id;
      return { user: publicUser(user), csrf: 'demo-token' };
    }
    throw new ApiError(422, 'unknown_action', 'Unknown action.');
  }

  if (route === 'summary.php' && method === 'GET') return summary(requireUser());

  if (route === 'budget.php' && method === 'PUT') {
    const user = requireUser();
    const budget = whole(body?.budget, 100, 100000);
    if (budget === null) throw new ApiError(422, 'validation_failed', 'Please fix the highlighted fields.', { budget: 'Budget must be a whole number from 100 to 100,000.' });
    user.budget = budget;
    return { budget };
  }

  if (route === 'sample.php' && method === 'POST') {
    loadSamples(requireUser().id);
    return { loaded: SAMPLE.length };
  }

  if (route === 'meals.php') {
    const user = requireUser();

    if (method === 'GET') return listMeals(user, p);

    if (method === 'POST') {
      const { clean, errors } = validateMeal(body || {});
      if (Object.keys(errors).length) throw new ApiError(422, 'validation_failed', 'Please fix the highlighted fields.', errors);
      const existing = slotOf(user.id, clean.day, clean.type);
      if (existing && body.replace !== true) throw slotError(existing, clean);
      if (existing) store.meals = store.meals.filter((m) => m.id !== existing.id);
      const meal = { id: store.nextMealId++, uid: user.id, ...clean };
      store.meals.push(meal);
      return toMeal(meal);
    }

    if (method === 'PUT') {
      const id = whole(p.get('id'), 1, Number.MAX_SAFE_INTEGER);
      if (id === null) throw new ApiError(422, 'invalid_id', 'A valid meal id is required.');
      const { clean, errors } = validateMeal(body || {});
      if (Object.keys(errors).length) throw new ApiError(422, 'validation_failed', 'Please fix the highlighted fields.', errors);
      const meal = store.meals.find((m) => m.id === id && m.uid === user.id);
      if (!meal) throw new ApiError(404, 'not_found', 'That meal was not found.');
      const clash = slotOf(user.id, clean.day, clean.type);
      if (clash && clash.id !== id) throw slotError(clash, clean);
      Object.assign(meal, clean);
      return toMeal(meal);
    }

    if (method === 'DELETE') {
      if (p.get('all') === '1') {
        const before = store.meals.length;
        store.meals = store.meals.filter((m) => m.uid !== user.id);
        return { deleted: before - store.meals.length };
      }
      const id = whole(p.get('id'), 1, Number.MAX_SAFE_INTEGER);
      if (id === null) throw new ApiError(422, 'invalid_id', 'A valid meal id is required.');
      const idx = store.meals.findIndex((m) => m.id === id && m.uid === user.id);
      if (idx === -1) throw new ApiError(404, 'not_found', 'That meal was not found.');
      store.meals.splice(idx, 1);
      return { deleted: 1 };
    }
  }

  throw new ApiError(404, 'not_found', 'Unknown endpoint.');
}
