'use strict';

/* Constants*/
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const STORAGE_KEY = 'student-meal-budget-planner-v1';
const DEFAULT_BUDGET = 2000;
const WARN_RATIO = 0.8; // show a warning once 80% of the budget is planned

/* Student-created sample records*/
const SAMPLE_MEALS = [
  { id: 1,  name: 'Anda paratha & chai',   day: 'Monday',    type: 'Breakfast', cost: 120, calories: 450, prep: 10 },
  { id: 2,  name: 'Daal chawal',           day: 'Monday',    type: 'Dinner',    cost: 180, calories: 600, prep: 30 },
  { id: 3,  name: 'Chana chaat',           day: 'Tuesday',   type: 'Snack',     cost: 80,  calories: 250, prep: 10 },
  { id: 4,  name: 'Shared chicken karahi', day: 'Tuesday',   type: 'Lunch',     cost: 300, calories: 800, prep: 40 },
  { id: 5,  name: 'Mess biryani',          day: 'Wednesday', type: 'Lunch',     cost: 250, calories: 750, prep: 0 },
  { id: 6,  name: 'Oats with banana',      day: 'Thursday',  type: 'Breakfast', cost: 70,  calories: 320, prep: 5 },
  { id: 7,  name: 'Mix sabzi & roti',      day: 'Thursday',  type: 'Dinner',    cost: 140, calories: 480, prep: 30 },
  { id: 8,  name: 'Aloo keema & roti',     day: 'Friday',    type: 'Dinner',    cost: 220, calories: 650, prep: 35 },
  { id: 9,  name: 'Samosa & chai',         day: 'Saturday',  type: 'Snack',     cost: 60,  calories: 300, prep: 0 },
  { id: 10, name: 'Egg fried rice',        day: 'Sunday',    type: 'Lunch',     cost: 150, calories: 550, prep: 20 }
];

/* DOM references */
const $ = (id) => document.getElementById(id);

const budgetForm = $('budgetForm');
const budgetInput = $('weeklyBudget');
const budgetMsg = $('budgetMsg');

const mealForm = $('mealForm');
const mealName = $('mealName');
const mealDay = $('mealDay');
const mealType = $('mealType');
const slotHint = $('slotHint');
const mealMsg = $('mealMsg');

const summarySection = $('summary');
const statusText = $('statusText');
const progressBar = $('budgetProgress');
const dayTableBody = $('dayTableBody');

const filterForm = $('filterForm');
const filterSearch = $('filterSearch');
const filterDay = $('filterDay');
const filterType = $('filterType');
const filterMax = $('filterMax');
const filterSort = $('filterSort');
const filterMsg = $('filterMsg');
const resultCount = $('resultCount');
const mealList = $('mealList');
const emptyState = $('emptyState');
const emptyText = $('emptyText');

/* state */
let state = loadState();

/* Helpers */
const moneyFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });

function formatMoney(amount) {
  return 'Rs ' + moneyFormat.format(Math.round(amount));
}

/* Create an element safely (textContent, never innerHTML, so user text cannot inject markup) */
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

function isValidMeal(m) {
  return m !== null &&
    typeof m === 'object' &&
    Number.isFinite(m.id) &&
    typeof m.name === 'string' &&
    DAYS.includes(m.day) &&
    TYPES.includes(m.type) &&
    Number.isFinite(m.cost) && m.cost >= 0 &&
    Number.isFinite(m.calories) && m.calories >= 0 &&
    Number.isFinite(m.prep) && m.prep >= 0;
}

function freshState() {
  return { budget: DEFAULT_BUDGET, meals: SAMPLE_MEALS.map((m) => ({ ...m })) };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Number.isFinite(parsed.budget) && Array.isArray(parsed.meals) && parsed.meals.every(isValidMeal)) {
        return parsed;
      }
    }
  } catch (error) {
    // Storage blocked or data corrupt: fall back to the sample data below.
  }
  return freshState();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // Private mode or full storage: the app still works for this session.
  }
}

function nextId() {
  return state.meals.reduce((max, m) => Math.max(max, m.id), 0) + 1;
}

/* calculations*/
function calcTotals(meals) {
  return meals.reduce(
    (sum, m) => ({ cost: sum.cost + m.cost, calories: sum.calories + m.calories, count: sum.count + 1 }),
    { cost: 0, calories: 0, count: 0 }
  );
}

function calcPerDay(meals) {
  return DAYS.map((day) => {
    const totals = calcTotals(meals.filter((m) => m.day === day));
    return { day, cost: totals.cost, calories: totals.calories, count: totals.count };
  });
}

function budgetStatus(total, budget) {
  const ratio = budget > 0 ? total / budget : 0;
  const percent = Math.round(ratio * 100);

  if (total === 0) {
    return { level: 'ok', percent, text: 'No meals planned yet. Add one to start tracking your spend.' };
  }
  if (ratio > 1) {
    return { level: 'over', percent, text: 'Over budget by ' + formatMoney(total - budget) + '. Swap an expensive meal for a cheaper one.' };
  }
  if (ratio >= WARN_RATIO) {
    return { level: 'warn', percent, text: 'Careful: ' + percent + '% of your budget is planned. Only ' + formatMoney(budget - total) + ' left.' };
  }
  return { level: 'ok', percent, text: 'On track: ' + percent + '% planned, ' + formatMoney(budget - total) + ' left.' };
}

/* Conflict check: one meal per day + type slot */
function findSlotConflict(day, type) {
  return state.meals.find((m) => m.day === day && m.type === type) || null;
}

/* Filtering and sorting */
function readFilters() {
  const rawMax = filterMax.value.trim();
  let maxCost = null;
  let error = '';

  if (rawMax !== '') {
    const n = Number(rawMax);
    if (!Number.isFinite(n) || n < 0) {
      error = 'Max cost must be a number that is 0 or more, so that filter is being ignored.';
    } else {
      maxCost = n;
    }
  }

  return {
    query: filterSearch.value.trim().toLowerCase(),
    day: filterDay.value,
    type: filterType.value,
    maxCost,
    sort: filterSort.value,
    error
  };
}

function getVisibleMeals(filters) {
  const matches = state.meals.filter((m) => {
    if (filters.query !== '' && !m.name.toLowerCase().includes(filters.query)) return false;
    if (filters.day !== 'all' && m.day !== filters.day) return false;
    if (filters.type !== 'all' && m.type !== filters.type) return false;
    if (filters.maxCost !== null && m.cost > filters.maxCost) return false;
    return true;
  });

  const byWeek = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || TYPES.indexOf(a.type) - TYPES.indexOf(b.type);

  switch (filters.sort) {
    case 'cost-asc':      return matches.sort((a, b) => a.cost - b.cost || byWeek(a, b));
    case 'cost-desc':     return matches.sort((a, b) => b.cost - a.cost || byWeek(a, b));
    case 'calories-desc': return matches.sort((a, b) => b.calories - a.calories || byWeek(a, b));
    default:              return matches.sort(byWeek);
  }
}

/* Rendering */
function renderSummary() {
  const totals = calcTotals(state.meals);
  const status = budgetStatus(totals.cost, state.budget);
  const remaining = state.budget - totals.cost;

  summarySection.dataset.status = status.level;
  statusText.textContent = status.text;
  progressBar.value = Math.min(100, status.percent);
  progressBar.textContent = status.percent + '%';

  $('statTotal').textContent = formatMoney(totals.cost);
  $('statBudget').textContent = formatMoney(state.budget);
  $('statRemainingLabel').textContent = remaining >= 0 ? 'Remaining' : 'Over budget by';
  $('statRemaining').textContent = formatMoney(Math.abs(remaining));
  $('statPercent').textContent = status.percent + '%';
  $('statAllowance').textContent = formatMoney(state.budget / 7);
  $('statCalories').textContent = moneyFormat.format(Math.round(totals.calories / 7));
}

function renderDayTable() {
  const allowance = state.budget / 7;
  const rows = calcPerDay(state.meals);

  dayTableBody.replaceChildren();

  rows.forEach((row) => {
    const tr = el('tr');
    tr.appendChild(Object.assign(el('th', '', row.day), { scope: 'row' }));
    tr.appendChild(el('td', '', String(row.count)));
    tr.appendChild(el('td', '', formatMoney(row.cost)));
    tr.appendChild(el('td', '', moneyFormat.format(row.calories)));

    let label = 'No meals';
    let cls = 'none';
    if (row.count > 0 && row.cost > allowance) {
      label = 'Above allowance';
      cls = 'above';
    } else if (row.count > 0) {
      label = 'Within allowance';
      cls = 'within';
    }
    tr.appendChild(el('td', cls, label));
    dayTableBody.appendChild(tr);
  });

  const totals = calcTotals(state.meals);
  $('footMeals').textContent = String(totals.count);
  $('footCost').textContent = formatMoney(totals.cost);
  $('footCalories').textContent = moneyFormat.format(totals.calories);
}

function buildMealCard(meal) {
  const li = el('li', 'meal-card');
  li.appendChild(el('h3', '', meal.name));

  const tags = el('ul', 'tags');
  tags.appendChild(el('li', 'tag', meal.day));
  tags.appendChild(el('li', 'tag', meal.type));
  li.appendChild(tags);

  const facts = el('dl', 'meal-facts');
  [
    ['Cost', formatMoney(meal.cost)],
    ['Calories', meal.calories + ' kcal'],
    ['Prep', meal.prep + ' min']
  ].forEach(([term, value]) => {
    const wrap = el('div');
    wrap.appendChild(el('dt', '', term));
    wrap.appendChild(el('dd', '', value));
    facts.appendChild(wrap);
  });
  li.appendChild(facts);

  const remove = el('button', 'btn btn-danger', 'Remove');
  remove.type = 'button';
  remove.dataset.remove = String(meal.id);
  remove.setAttribute('aria-label', 'Remove ' + meal.name + ', ' + meal.day + ' ' + meal.type);
  li.appendChild(remove);

  return li;
}

function renderPlan() {
  const filters = readFilters();
  const visible = getVisibleMeals(filters);
  const total = state.meals.length;

  showMessage(filterMsg, filters.error, 'error');

  mealList.replaceChildren();
  visible.forEach((meal) => mealList.appendChild(buildMealCard(meal)));

  resultCount.textContent = total === 0
    ? 'No meals planned yet.'
    : 'Showing ' + visible.length + ' of ' + total + ' meals.';

  if (visible.length === 0) {
    emptyState.hidden = false;
    emptyText.textContent = total === 0
      ? 'Your plan is empty. Use the "Add a meal" form to plan your first meal.'
      : 'No meals match these filters. Try a different search or press "Clear filters".';
  } else {
    emptyState.hidden = true;
  }
}

function renderAll() {
  renderSummary();
  renderDayTable();
  renderPlan();
  updateSlotHint();
}

function updateSlotHint() {
  const day = mealDay.value;
  const type = mealType.value;

  if (day === '' || type === '') {
    slotHint.textContent = 'Pick a day and meal type to check if the slot is free.';
    slotHint.className = 'help';
    return;
  }

  const conflict = findSlotConflict(day, type);
  if (conflict) {
    slotHint.textContent = day + ' ' + type.toLowerCase() + ' is already planned: ' + conflict.name + '. Tick "Replace" to swap it.';
    slotHint.className = 'help help-warn';
  } else {
    slotHint.textContent = day + ' ' + type.toLowerCase() + ' is free.';
    slotHint.className = 'help help-ok';
  }
}

/* Event handlers */
function handleBudgetSubmit(event) {
  event.preventDefault();

  const value = Number(budgetInput.value);
  if (!Number.isFinite(value) || value < 100 || value > 100000) {
    showMessage(budgetMsg, 'Enter a budget between Rs 100 and Rs 100,000.', 'error');
    budgetInput.focus();
    return;
  }

  state.budget = value;
  saveState();
  renderAll();
  showMessage(budgetMsg, 'Budget saved: ' + formatMoney(value) + ' per week.', 'success');
}

function handleMealSubmit(event) {
  event.preventDefault();
  showMessage(mealMsg, '', 'success');

  const data = new FormData(mealForm);
  const name = String(data.get('name')).trim().replace(/\s+/g, ' ');
  const day = String(data.get('day'));
  const type = String(data.get('type'));
  const cost = Number(data.get('cost'));
  const calories = Number(data.get('calories'));
  const prepRaw = String(data.get('prep')).trim();
  const prep = prepRaw === '' ? 0 : Number(prepRaw);
  const replace = data.get('replace') === 'on';

  /* Checks the browser cannot do on its own */
  if (name.length < 2) {
    showMessage(mealMsg, 'Meal name needs at least 2 characters that are not spaces.', 'error');
    mealName.focus();
    return;
  }
  if (!DAYS.includes(day) || !TYPES.includes(type)) {
    showMessage(mealMsg, 'Choose a valid day and meal type.', 'error');
    return;
  }
  if (![cost, calories, prep].every(Number.isFinite) || cost < 0 || calories < 0 || prep < 0) {
    showMessage(mealMsg, 'Cost, calories and prep time must be numbers of 0 or more.', 'error');
    return;
  }

  /* Conflict check */
  const conflict = findSlotConflict(day, type);
  if (conflict && !replace) {
    showMessage(mealMsg, day + ' ' + type.toLowerCase() + ' already has "' + conflict.name + '". Tick "Replace" or choose another slot.', 'error');
    return;
  }
  if (conflict) {
    state.meals = state.meals.filter((m) => m.id !== conflict.id);
  }

  state.meals.push({ id: nextId(), name, day, type, cost, calories, prep });
  saveState();
  renderAll();

  const totals = calcTotals(state.meals);
  const status = budgetStatus(totals.cost, state.budget);
  let text = 'Added "' + name + '" to ' + day + ' ' + type.toLowerCase() + '.';
  let kind = 'success';
  if (status.level === 'over') {
    text += ' Heads up: you are now over budget.';
    kind = 'warn';
  } else if (status.level === 'warn') {
    text += ' You are close to your budget.';
    kind = 'warn';
  }

  mealForm.reset();
  updateSlotHint();
  showMessage(mealMsg, text, kind);
  mealName.focus();
}

function handleListClick(event) {
  const button = event.target.closest('button[data-remove]');
  if (!button) return;

  const id = Number(button.dataset.remove);
  const meal = state.meals.find((m) => m.id === id);
  if (!meal) return;

  state.meals = state.meals.filter((m) => m.id !== id);
  saveState();
  renderAll();
  showMessage(filterMsg, 'Removed "' + meal.name + '" from your plan.', 'success');
}

function handleResetFilters() {
  filterForm.reset();
  renderPlan();
}

function handleResetSample() {
  if (!window.confirm('Replace your current plan with the 10 sample meals?')) return;
  state = freshState();
  saveState();
  budgetInput.value = state.budget;
  filterForm.reset();
  renderAll();
  showMessage(filterMsg, 'Sample data restored.', 'success');
}

function handleClearAll() {
  if (state.meals.length === 0) {
    showMessage(filterMsg, 'There are no meals to clear.', 'warn');
    return;
  }
  if (!window.confirm('Remove all meals from your plan?')) return;
  state.meals = [];
  saveState();
  filterForm.reset();
  renderAll();
  showMessage(filterMsg, 'All meals removed.', 'success');
}

/* Wire up events and start */
budgetForm.addEventListener('submit', handleBudgetSubmit);
mealForm.addEventListener('submit', handleMealSubmit);
mealDay.addEventListener('change', updateSlotHint);
mealType.addEventListener('change', updateSlotHint);

filterForm.addEventListener('input', renderPlan);   // live filtering as the user types
filterForm.addEventListener('change', renderPlan);
filterForm.addEventListener('submit', (event) => event.preventDefault());
$('resetFilters').addEventListener('click', handleResetFilters);

mealList.addEventListener('click', handleListClick);
$('resetSample').addEventListener('click', handleResetSample);
$('clearAll').addEventListener('click', handleClearAll);

budgetInput.value = state.budget;
renderAll();