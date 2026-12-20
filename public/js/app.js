import { init, request, setCsrfToken, isDemo, ApiError } from './api.js';

/* ==========================================================
   Student Meal & Budget Planner - browser client
   Talks to the PHP JSON API with fetch + async/await.
   Records live on the server; the browser keeps only the
   colour-theme preference in localStorage.
   ========================================================== */

/* Constants */
const WARN_RATIO = 0.8; // warn once 80% of the budget is planned
const FILTER_DELAY_MS = 250;
const THEME_KEY = 'mbp-theme';

/* DOM references */
const $ = (id) => document.getElementById(id);

const bootStatus = $('bootStatus');
const bootText = $('bootText');
const bootRetry = $('bootRetry');
const authSection = $('authSection');
const authMsg = $('authMsg');
const appSection = $('appSection');
const mainNav = $('mainNav');
const userBar = $('userBar');

const budgetForm = $('budgetForm');
const budgetInput = $('weeklyBudget');
const budgetMsg = $('budgetMsg');

const mealForm = $('mealForm');
const mealName = $('mealName');
const mealDay = $('mealDay');
const mealType = $('mealType');
const mealSubmit = $('mealSubmit');
const cancelEditBtn = $('cancelEdit');
const replaceRow = $('replaceRow');
const slotHint = $('slotHint');
const mealMsg = $('mealMsg');

const summarySection = $('summary');
const statusText = $('statusText');
const summaryRetry = $('summaryRetry');
const progressBar = $('budgetProgress');
const dayTableBody = $('dayTableBody');

const filterForm = $('filterForm');
const filterMax = $('filterMax');
const filterMsg = $('filterMsg');
const resultCount = $('resultCount');
const mealList = $('mealList');
const listLoading = $('listLoading');
const listError = $('listError');
const listErrorText = $('listErrorText');
const emptyState = $('emptyState');
const emptyText = $('emptyText');

/* State */
const state = {
  user: null,
  editingId: null,
  listSeq: 0,        // guards against out-of-order list responses
  slotSeq: 0,        // same, for the slot check
  listAbort: null,   // cancels the previous list request
  filterTimer: null,
};

/* ==========================================================
   Small helpers
   ========================================================== */
const moneyFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });
const formatMoney = (n) => 'Rs ' + moneyFormat.format(Math.round(n));

/** Build an element. Text goes in with textContent, so user data can never become markup. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showMessage(target, text, kind) {
  target.textContent = text;
  target.className = text ? 'message message-' + kind : 'message';
}

/** Disable a button and swap its label while an async job runs. */
async function withBusy(button, busyLabel, job) {
  const original = button.textContent;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = busyLabel;
  try {
    return await job();
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = original;
  }
}

/* ---------- Colour theme (the only thing kept in browser storage) ---------- */
const THEMES = ['auto', 'light', 'dark'];

function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.includes(saved) ? saved : 'auto';
  } catch {
    return 'auto'; // storage blocked: the page still works
  }
}

function applyTheme(theme) {
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  $('themeToggle').textContent = 'Theme: ' + theme[0].toUpperCase() + theme.slice(1);
}

function cycleTheme() {
  const next = THEMES[(THEMES.indexOf(readTheme()) + 1) % THEMES.length];
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* ignore */
  }
  applyTheme(next);
}

/* ---------- Field-level errors from the server ---------- */
function clearFieldErrors(form) {
  form.querySelectorAll('.field-error').forEach((p) => { p.textContent = ''; p.hidden = true; });
  form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
}

/** Show each message under its input. Returns true if at least one was shown. */
function showFieldErrors(form, fields) {
  let first = null;
  for (const [name, message] of Object.entries(fields || {})) {
    const input = form.elements[name];
    if (!input || !message) continue;
    const holder = input.closest('.field') || input.parentElement;
    let p = holder.querySelector('.field-error');
    if (!p) {
      p = el('p', 'field-error');
      p.id = `${form.id}-${name}-error`;
      holder.appendChild(p);
      input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), p.id].filter(Boolean).join(' '));
    }
    p.textContent = message;
    p.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    first ??= input;
  }
  first?.focus();
  return first !== null;
}

/** One place that turns an ApiError into the right on-screen reaction. */
function handleError(err, { form, target, kind = 'error' } = {}) {
  if (!(err instanceof ApiError)) {
    console.error(err);
    if (target) showMessage(target, 'Something unexpected went wrong. Please try again.', 'error');
    return;
  }
  if (err.status === 401 && err.code === 'unauthenticated') {
    showSignedOut('Your session has ended. Please sign in again.');
    return;
  }
  if (err.code === 'csrf_invalid' || err.code === 'bad_origin') {
    init().then((s) => setCsrfToken(s.csrf)).catch(() => {});
    if (target) showMessage(target, 'Your session token was refreshed. Please submit again.', 'warn');
    return;
  }
  const shown = form ? showFieldErrors(form, err.fields) : false;
  if (target) showMessage(target, err.message, kind);
  return shown;
}

/* ==========================================================
   Signed-in / signed-out views
   ========================================================== */
function showSignedOut(message) {
  state.user = null;
  state.editingId = null;
  bootStatus.hidden = true;
  appSection.hidden = true;
  mainNav.hidden = true;
  userBar.hidden = true;
  authSection.hidden = false;
  showMessage(authMsg, message || '', message ? 'warn' : 'success');
}

async function showSignedIn(user) {
  state.user = user;
  bootStatus.hidden = true;
  authSection.hidden = true;
  appSection.hidden = false;
  mainNav.hidden = false;
  userBar.hidden = false;
  $('userName').textContent = user.name;
  $('printLink').hidden = isDemo(); // plan.php needs PHP
  budgetInput.value = user.budget;
  resetMealForm();
  await Promise.all([loadSummary(), loadMeals()]);
}

/* ==========================================================
   Summary (GET api/summary.php)
   ========================================================== */
function budgetStatus(total, budget) {
  const ratio = budget > 0 ? total / budget : 0;
  const percent = Math.round(ratio * 100);
  if (total === 0) return { level: 'ok', percent, text: 'No meals planned yet. Add one to start tracking your spend.' };
  if (ratio > 1) return { level: 'over', percent, text: 'Over budget by ' + formatMoney(total - budget) + '. Swap an expensive meal for a cheaper one.' };
  if (ratio >= WARN_RATIO) return { level: 'warn', percent, text: 'Careful: ' + percent + '% of your budget is planned. Only ' + formatMoney(budget - total) + ' left.' };
  return { level: 'ok', percent, text: 'On track: ' + percent + '% planned, ' + formatMoney(budget - total) + ' left.' };
}

async function loadSummary() {
  summarySection.setAttribute('aria-busy', 'true');
  summarySection.classList.add('is-loading');
  summaryRetry.hidden = true;
  statusText.textContent = 'Loading your summary…';
  try {
    renderSummary(await request('GET', 'api/summary.php'));
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return handleError(err);
    summarySection.dataset.status = 'over';
    statusText.textContent = err instanceof ApiError ? err.message : 'Could not load the summary.';
    summaryRetry.hidden = false;
  } finally {
    summarySection.setAttribute('aria-busy', 'false');
    summarySection.classList.remove('is-loading');
  }
}

function renderSummary(data) {
  const { budget, totals, days } = data;
  const status = budgetStatus(totals.cost, budget);
  const remaining = budget - totals.cost;
  const allowance = budget / 7;

  summarySection.dataset.status = status.level;
  statusText.textContent = status.text;
  progressBar.value = Math.min(100, status.percent);
  progressBar.textContent = status.percent + '%';

  $('statTotal').textContent = formatMoney(totals.cost);
  $('statBudget').textContent = formatMoney(budget);
  $('statRemainingLabel').textContent = remaining >= 0 ? 'Remaining' : 'Over budget by';
  $('statRemaining').textContent = formatMoney(Math.abs(remaining));
  $('statPercent').textContent = status.percent + '%';
  $('statAllowance').textContent = formatMoney(allowance);
  $('statCalories').textContent = moneyFormat.format(Math.round(totals.calories / 7));

  dayTableBody.replaceChildren();
  for (const row of days) {
    const tr = el('tr');
    const th = el('th', '', row.day);
    th.scope = 'row';
    tr.appendChild(th);
    tr.appendChild(el('td', '', String(row.meals)));
    tr.appendChild(el('td', '', formatMoney(row.cost)));
    tr.appendChild(el('td', '', moneyFormat.format(row.calories)));

    let label = 'No meals';
    let cls = 'none';
    if (row.meals > 0 && row.cost > allowance) { label = 'Above allowance'; cls = 'above'; }
    else if (row.meals > 0) { label = 'Within allowance'; cls = 'within'; }
    tr.appendChild(el('td', cls, label));
    dayTableBody.appendChild(tr);
  }
  $('footMeals').textContent = String(totals.meals);
  $('footCost').textContent = formatMoney(totals.cost);
  $('footCalories').textContent = moneyFormat.format(totals.calories);
}

/* ==========================================================
   Meal list (GET api/meals.php with filters)
   ========================================================== */
function buildQuery() {
  const params = new URLSearchParams();
  const data = new FormData(filterForm);
  for (const [key, value] of data) {
    const text = String(value).trim();
    if (text !== '') params.set(key, text);
  }
  return params.toString();
}

/** One function decides which of the four list states is visible. */
function setListState(name, message = '') {
  const loading = name === 'loading';
  listLoading.hidden = !loading;
  listError.hidden = name !== 'error';
  emptyState.hidden = name !== 'empty';
  mealList.hidden = name === 'error' || name === 'empty';
  mealList.classList.toggle('is-loading', loading);
  mealList.setAttribute('aria-busy', String(loading));
  if (name === 'error') listErrorText.textContent = message;
  if (name === 'empty') emptyText.textContent = message;
}

async function loadMeals() {
  state.listAbort?.abort();
  const controller = new AbortController();
  state.listAbort = controller;
  const seq = ++state.listSeq;

  showMessage(filterMsg, '', 'success');
  if (!filterMax.checkValidity()) {
    showMessage(filterMsg, 'Max cost must be a whole number of 0 or more.', 'error');
    return;
  }
  setListState('loading');

  try {
    const data = await request('GET', 'api/meals.php?' + buildQuery(), undefined, { signal: controller.signal });
    if (seq !== state.listSeq) return;
    renderMeals(data);
  } catch (err) {
    if (err.name === 'AbortError' || seq !== state.listSeq) return;
    if (err instanceof ApiError && err.status === 401) return handleError(err);
    if (err instanceof ApiError && err.status === 422) {
      setListState('ready');
      mealList.replaceChildren();
      resultCount.textContent = '';
      showMessage(filterMsg, err.message, 'error');
      return;
    }
    resultCount.textContent = '';
    setListState('error', err instanceof ApiError ? err.message : 'Could not load your meals.');
  }
}

function renderMeals({ meals, count, total }) {
  mealList.replaceChildren(...meals.map(buildMealCard));
  resultCount.textContent = total === 0 ? 'No meals planned yet.' : `Showing ${count} of ${total} meals.`;

  if (count === 0) {
    setListState('empty', total === 0
      ? 'Your plan is empty. Use the "Add a meal" form, or press "Reset sample data" to load ten example meals.'
      : 'No meals match these filters. Try a different search or press "Clear filters".');
  } else {
    setListState('ready');
  }
}

function buildMealCard(meal) {
  const li = el('li', 'meal-card');
  li.dataset.id = String(meal.id);
  li.appendChild(el('h3', '', meal.name));

  const tags = el('ul', 'tags');
  tags.appendChild(el('li', 'tag', meal.day));
  tags.appendChild(el('li', 'tag', meal.type));
  li.appendChild(tags);

  const facts = el('dl', 'meal-facts');
  [['Cost', formatMoney(meal.cost)], ['Calories', meal.calories + ' kcal'], ['Prep', meal.prep + ' min']].forEach(([term, value]) => {
    const wrap = el('div');
    wrap.appendChild(el('dt', '', term));
    wrap.appendChild(el('dd', '', value));
    facts.appendChild(wrap);
  });
  li.appendChild(facts);

  const actions = el('div', 'btn-group');
  const label = `${meal.name}, ${meal.day} ${meal.type}`;

  const edit = el('button', 'btn btn-secondary', 'Edit');
  edit.type = 'button';
  edit.dataset.action = 'edit';
  edit.setAttribute('aria-label', 'Edit ' + label);

  const remove = el('button', 'btn btn-danger', 'Remove');
  remove.type = 'button';
  remove.dataset.action = 'remove';
  remove.setAttribute('aria-label', 'Remove ' + label);

  actions.append(edit, remove);
  li.appendChild(actions);
  li.meal = meal; // keep the record for the Edit button
  return li;
}

/* ==========================================================
   Create / update (POST or PUT api/meals.php)
   ========================================================== */
function resetMealForm() {
  state.editingId = null;
  mealForm.reset();
  clearFieldErrors(mealForm);
  $('add-heading').textContent = '3. Add a meal';
  mealSubmit.textContent = 'Add to plan';
  cancelEditBtn.hidden = true;
  replaceRow.hidden = false;
  checkSlot();
}

function startEdit(meal) {
  state.editingId = meal.id;
  clearFieldErrors(mealForm);
  showMessage(mealMsg, '', 'success');
  mealName.value = meal.name;
  mealDay.value = meal.day;
  mealType.value = meal.type;
  $('mealCost').value = meal.cost;
  $('mealCalories').value = meal.calories;
  $('mealPrep').value = meal.prep;
  $('mealReplace').checked = false;
  $('add-heading').textContent = '3. Edit meal';
  mealSubmit.textContent = 'Save changes';
  cancelEditBtn.hidden = false;
  replaceRow.hidden = true;
  checkSlot();
  mealForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  mealName.focus();
}

function readMealForm() {
  const data = new FormData(mealForm);
  const prep = String(data.get('prep')).trim();
  return {
    name: String(data.get('name')).trim().replace(/\s+/g, ' '),
    day: String(data.get('day')),
    type: String(data.get('type')),
    cost: Number(data.get('cost')),
    calories: Number(data.get('calories')),
    prep: prep === '' ? null : Number(prep),
  };
}

async function handleMealSubmit(event) {
  event.preventDefault();
  clearFieldErrors(mealForm);
  showMessage(mealMsg, '', 'success');

  const editing = state.editingId !== null;
  const payload = readMealForm();
  if (!editing) payload.replace = $('mealReplace').checked;

  try {
    const saved = await withBusy(mealSubmit, 'Saving…', () => editing
      ? request('PUT', 'api/meals.php?id=' + state.editingId, payload)
      : request('POST', 'api/meals.php', payload));

    resetMealForm();
    await Promise.all([loadSummary(), loadMeals()]);

    const verb = editing ? 'Updated' : 'Added';
    showMessage(mealMsg, `${verb} "${saved.name}" (${saved.day} ${saved.type.toLowerCase()}).`, 'success');
    mealName.focus();
  } catch (err) {
    handleError(err, { form: mealForm, target: mealMsg });
  }
}

/** Ask the server whether the chosen day + type slot is free (async availability check). */
async function checkSlot() {
  const day = mealDay.value;
  const type = mealType.value;
  const seq = ++state.slotSeq;

  if (!day || !type) {
    slotHint.textContent = 'Pick a day and meal type to check if the slot is free.';
    slotHint.className = 'help';
    return;
  }
  slotHint.textContent = 'Checking availability…';
  slotHint.className = 'help';

  try {
    const query = new URLSearchParams({ day, type });
    const data = await request('GET', 'api/meals.php?' + query);
    if (seq !== state.slotSeq) return;
    const other = data.meals.find((m) => m.id !== state.editingId);
    if (other) {
      slotHint.textContent = state.editingId !== null
        ? `${day} ${type.toLowerCase()} is already used by "${other.name}". Pick another slot.`
        : `${day} ${type.toLowerCase()} is already planned: ${other.name}. Tick "Replace" to swap it.`;
      slotHint.className = 'help help-warn';
    } else {
      slotHint.textContent = `${day} ${type.toLowerCase()} is free.`;
      slotHint.className = 'help help-ok';
    }
  } catch (err) {
    if (seq !== state.slotSeq) return;
    slotHint.textContent = 'Could not check the slot right now. The server will check again when you save.';
    slotHint.className = 'help';
  }
}

/* ==========================================================
   Delete, reset, clear
   ========================================================== */
async function removeMeal(meal) {
  if (!window.confirm(`Remove "${meal.name}" from your plan?`)) return;
  try {
    await request('DELETE', 'api/meals.php?id=' + meal.id);
    if (state.editingId === meal.id) resetMealForm();
    await Promise.all([loadSummary(), loadMeals()]);
    showMessage(filterMsg, `Removed "${meal.name}".`, 'success');
  } catch (err) {
    handleError(err, { target: filterMsg });
  }
}

async function resetSample() {
  if (!window.confirm('Replace your current plan with the 10 sample meals?')) return;
  try {
    await withBusy($('resetSample'), 'Resetting…', () => request('POST', 'api/sample.php', {}));
    resetMealForm();
    filterForm.reset();
    await Promise.all([loadSummary(), loadMeals()]);
    showMessage(filterMsg, 'Sample data restored.', 'success');
  } catch (err) {
    handleError(err, { target: filterMsg });
  }
}

async function clearAll() {
  if (!window.confirm('Remove all meals from your plan?')) return;
  try {
    const result = await withBusy($('clearAll'), 'Clearing…', () => request('DELETE', 'api/meals.php?all=1'));
    resetMealForm();
    filterForm.reset();
    await Promise.all([loadSummary(), loadMeals()]);
    showMessage(filterMsg, result.deleted === 0 ? 'There were no meals to clear.' : 'All meals removed.', result.deleted === 0 ? 'warn' : 'success');
  } catch (err) {
    handleError(err, { target: filterMsg });
  }
}

/* ==========================================================
   Budget (PUT api/budget.php)
   ========================================================== */
async function handleBudgetSubmit(event) {
  event.preventDefault();
  clearFieldErrors(budgetForm);
  showMessage(budgetMsg, '', 'success');
  try {
    const result = await withBusy(budgetForm.querySelector('button[type="submit"]'), 'Saving…',
      () => request('PUT', 'api/budget.php', { budget: Number(budgetInput.value) }));
    state.user.budget = result.budget;
    await loadSummary();
    showMessage(budgetMsg, 'Budget saved: ' + formatMoney(result.budget) + ' per week.', 'success');
  } catch (err) {
    handleError(err, { form: budgetForm, target: budgetMsg });
  }
}

/* ==========================================================
   Authentication (POST api/auth.php)
   ========================================================== */
async function submitAuth(form, payload, busyLabel) {
  clearFieldErrors(form);
  showMessage(authMsg, '', 'success');
  try {
    const data = await withBusy(form.querySelector('button[type="submit"]'), busyLabel,
      () => request('POST', 'api/auth.php', payload));
    setCsrfToken(data.csrf);
    form.reset();
    await showSignedIn(data.user);
  } catch (err) {
    handleError(err, { form, target: authMsg });
  }
}

function handleLogin(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  submitAuth(event.currentTarget, { action: 'login', email: String(data.get('email')).trim(), password: String(data.get('password')) }, 'Signing in…');
}

function handleRegister(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  submitAuth(event.currentTarget, {
    action: 'register',
    display_name: String(data.get('display_name')).trim(),
    email: String(data.get('email')).trim(),
    password: String(data.get('password')),
  }, 'Creating account…');
}

async function handleLogout() {
  try {
    const data = await withBusy($('logoutBtn'), 'Signing out…', () => request('POST', 'api/auth.php', { action: 'logout' }));
    setCsrfToken(data.csrf);
    showSignedOut('You have been signed out.');
  } catch (err) {
    handleError(err, { target: filterMsg });
  }
}

/* ==========================================================
   Wire up events and start
   ========================================================== */
function bindEvents() {
  $('themeToggle').addEventListener('click', cycleTheme);

  $('loginForm').addEventListener('submit', handleLogin);
  $('registerForm').addEventListener('submit', handleRegister);
  $('logoutBtn').addEventListener('click', handleLogout);

  budgetForm.addEventListener('submit', handleBudgetSubmit);
  mealForm.addEventListener('submit', handleMealSubmit);
  mealDay.addEventListener('change', checkSlot);
  mealType.addEventListener('change', checkSlot);
  cancelEditBtn.addEventListener('click', () => { resetMealForm(); showMessage(mealMsg, 'Edit cancelled.', 'warn'); });

  // Live filtering: text waits for a short pause, selects and numbers react at once.
  filterForm.addEventListener('input', (event) => {
    clearTimeout(state.filterTimer);
    state.filterTimer = setTimeout(loadMeals, event.target.type === 'search' ? FILTER_DELAY_MS : 0);
  });
  filterForm.addEventListener('submit', (event) => event.preventDefault());
  $('resetFilters').addEventListener('click', () => { filterForm.reset(); loadMeals(); });

  mealList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const meal = button.closest('li.meal-card')?.meal;
    if (!meal) return;
    if (button.dataset.action === 'edit') startEdit(meal);
    if (button.dataset.action === 'remove') removeMeal(meal);
  });

  $('listRetry').addEventListener('click', loadMeals);
  summaryRetry.addEventListener('click', loadSummary);
  $('resetSample').addEventListener('click', resetSample);
  $('clearAll').addEventListener('click', clearAll);
  bootRetry.addEventListener('click', boot);
}

async function boot() {
  bootStatus.hidden = false;
  bootRetry.hidden = true;
  bootText.textContent = 'Connecting to the server…';
  try {
    const session = await init();
    $('demoBanner').hidden = !isDemo();
    if (session.user) await showSignedIn(session.user);
    else showSignedOut('');
  } catch (err) {
    bootText.textContent = err instanceof ApiError
      ? err.message
      : 'Could not start the planner.';
    bootRetry.hidden = false;
  }
}

applyTheme(readTheme());
bindEvents();
boot();
