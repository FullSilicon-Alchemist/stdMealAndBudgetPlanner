import mongoose from 'mongoose';
import { DAYS, IDEA_SORTS, IDEA_STATUSES, MEAL_SORTS, ROLES, TYPES } from '../data/samples.js';

const TEXT_PATTERN = /^[\p{L}\p{N} ,.'&+-]+$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TAG_PATTERN = /^[a-z0-9][a-z0-9 -]{0,22}[a-z0-9]$/;

export function isValidObjectId(value) {
  return typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value) && mongoose.Types.ObjectId.isValid(value);
}

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function cleanText(value) {
  if (typeof value !== 'string') return null;
  return value.trim().replace(/\s+/g, ' ');
}

export function wholeNumber(value, min, max) {
  if (typeof value === 'boolean' || value === null || value === undefined || typeof value === 'object') {
    return null;
  }
  let num = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d{1,9}$/.test(trimmed)) return null;
    num = Number.parseInt(trimmed, 10);
  }
  if (typeof num !== 'number' || !Number.isInteger(num) || num < min || num > max) {
    return null;
  }
  return num;
}

export function validateRegistration(body = {}) {
  const fields = {};
  const data = {};

  const displayName = cleanText(body.displayName);
  if (!displayName || displayName.length < 2 || displayName.length > 40) {
    fields.displayName = 'Name must be 2 to 40 characters.';
  } else if (!TEXT_PATTERN.test(displayName)) {
    fields.displayName = "Use only letters, numbers, spaces and . , ' & + -";
  } else {
    data.displayName = displayName;
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length < 5 || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    fields.email = 'Enter a valid email address.';
  } else {
    data.email = email;
  }

  const password = body.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    fields.password = 'Password must be 8 to 72 characters.';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    fields.password = 'Password needs at least one letter and one number.';
  } else {
    data.password = password;
  }

  return { data, fields };
}

export function validateLogin(body = {}) {
  const fields = {};
  const data = {};

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 120 || !EMAIL_PATTERN.test(email)) {
    fields.email = 'Enter a valid email address.';
  } else {
    data.email = email;
  }

  if (typeof body.password !== 'string' || body.password.length === 0 || body.password.length > 72) {
    fields.password = 'Enter your password.';
  } else {
    data.password = body.password;
  }

  return { data, fields };
}

export function validateMeal(body = {}) {
  const fields = {};
  const data = {};

  const name = cleanText(body.name);
  if (!name) {
    fields.name = 'Meal name is required.';
  } else if (name.length < 2 || name.length > 40) {
    fields.name = 'Meal name must be 2 to 40 characters.';
  } else if (!TEXT_PATTERN.test(name)) {
    fields.name = "Use only letters, numbers, spaces and . , ' & + -";
  } else {
    data.name = name;
  }

  if (typeof body.day !== 'string' || !DAYS.includes(body.day)) {
    fields.day = 'Choose a valid day of the week.';
  } else {
    data.day = body.day;
  }

  if (typeof body.type !== 'string' || !TYPES.includes(body.type)) {
    fields.type = 'Choose Breakfast, Lunch, Dinner or Snack.';
  } else {
    data.type = body.type;
  }

  const cost = wholeNumber(body.cost, 0, 5000);
  if (cost === null) {
    fields.cost = 'Cost must be a whole number from 0 to 5000.';
  } else {
    data.cost = cost;
  }

  const calories = wholeNumber(body.calories, 50, 3000);
  if (calories === null) {
    fields.calories = 'Calories must be a whole number from 50 to 3000.';
  } else {
    data.calories = calories;
  }

  if (body.prep === undefined || body.prep === null || body.prep === '') {
    data.prep = 0;
  } else {
    const prep = wholeNumber(body.prep, 0, 240);
    if (prep === null) {
      fields.prep = 'Prep time must be a whole number from 0 to 240 minutes.';
    } else {
      data.prep = prep;
    }
  }

  data.replace = body.replace === true;
  return { data, fields };
}

export function validateMealFilters(query = {}) {
  const fields = {};
  const data = { q: '', day: 'all', type: 'all', max: null, sort: 'week' };

  if (query.q !== undefined && query.q !== '') {
    const q = cleanText(query.q);
    if (q === null || q.length > 40) {
      fields.q = 'Search text must be 40 characters or fewer.';
    } else {
      data.q = q;
    }
  }

  if (query.day !== undefined && query.day !== '' && query.day !== 'all') {
    if (typeof query.day !== 'string' || !DAYS.includes(query.day)) {
      fields.day = 'Unknown day.';
    } else {
      data.day = query.day;
    }
  }

  if (query.type !== undefined && query.type !== '' && query.type !== 'all') {
    if (typeof query.type !== 'string' || !TYPES.includes(query.type)) {
      fields.type = 'Unknown meal type.';
    } else {
      data.type = query.type;
    }
  }

  if (query.max !== undefined && query.max !== '') {
    const max = wholeNumber(query.max, 0, 1000000);
    if (max === null) {
      fields.max = 'Max cost must be a whole number of 0 or more.';
    } else {
      data.max = max;
    }
  }

  if (query.sort !== undefined && query.sort !== '') {
    if (typeof query.sort !== 'string' || !MEAL_SORTS.includes(query.sort)) {
      fields.sort = 'Unknown sort option.';
    } else {
      data.sort = query.sort;
    }
  }

  return { data, fields };
}

export function validateSlotQuery(query = {}) {
  const fields = {};
  const data = {};

  if (typeof query.day !== 'string' || !DAYS.includes(query.day)) {
    fields.day = 'Choose a valid day of the week.';
  } else {
    data.day = query.day;
  }

  if (typeof query.type !== 'string' || !TYPES.includes(query.type)) {
    fields.type = 'Choose Breakfast, Lunch, Dinner or Snack.';
  } else {
    data.type = query.type;
  }

  return { data, fields };
}

export function validateBudget(body = {}) {
  const budget = wholeNumber(body.budget, 100, 100000);
  if (budget === null) {
    return {
      data: {},
      fields: { budget: 'Budget must be a whole number from 100 to 100,000.' },
    };
  }
  return { data: { budget }, fields: {} };
}

export function validateIdea(body = {}) {
  const fields = {};
  const data = {};

  const name = cleanText(body.name);
  if (!name) {
    fields.name = 'Idea name is required.';
  } else if (name.length < 2 || name.length > 40) {
    fields.name = 'Idea name must be 2 to 40 characters.';
  } else if (!TEXT_PATTERN.test(name)) {
    fields.name = "Use only letters, numbers, spaces and . , ' & + -";
  } else {
    data.name = name;
  }

  if (typeof body.type !== 'string' || !TYPES.includes(body.type)) {
    fields.type = 'Choose Breakfast, Lunch, Dinner or Snack.';
  } else {
    data.type = body.type;
  }

  const cost = wholeNumber(body.cost, 0, 5000);
  if (cost === null) {
    fields.cost = 'Cost must be a whole number from 0 to 5000.';
  } else {
    data.cost = cost;
  }

  const calories = wholeNumber(body.calories, 50, 3000);
  if (calories === null) {
    fields.calories = 'Calories must be a whole number from 50 to 3000.';
  } else {
    data.calories = calories;
  }

  if (body.prep === undefined || body.prep === null || body.prep === '') {
    data.prep = 0;
  } else {
    const prep = wholeNumber(body.prep, 0, 240);
    if (prep === null) {
      fields.prep = 'Prep time must be a whole number from 0 to 240 minutes.';
    } else {
      data.prep = prep;
    }
  }

  // Tags: optional array of up to 5 lowercase tags, each 2-24 chars
  if (body.tags === undefined || body.tags === null) {
    data.tags = [];
  } else {
    let rawTags = body.tags;
    if (typeof rawTags === 'string') {
      rawTags = rawTags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (!Array.isArray(rawTags)) {
      fields.tags = 'Tags must be a list of short labels.';
    } else if (rawTags.length > 5) {
      fields.tags = 'Use at most 5 tags.';
    } else {
      const cleaned = [];
      let badTag = false;
      for (const item of rawTags) {
        if (typeof item !== 'string') {
          badTag = true;
          break;
        }
        const t = item.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!TAG_PATTERN.test(t)) {
          badTag = true;
          break;
        }
        if (!cleaned.includes(t)) cleaned.push(t);
      }
      if (badTag) {
        fields.tags = 'Each tag must be 2 to 24 letters, numbers, spaces or hyphens.';
      } else {
        data.tags = cleaned;
      }
    }
  }

  if (body.notes === undefined || body.notes === null || body.notes === '') {
    data.notes = '';
  } else {
    const notes = cleanText(body.notes);
    if (notes === null || notes.length > 200) {
      fields.notes = 'Notes must be 200 characters or fewer.';
    } else {
      data.notes = notes;
    }
  }

  return { data, fields };
}

export function validateIdeaFilters(query = {}) {
  const fields = {};
  const data = {
    q: '',
    type: 'all',
    tag: '',
    max: null,
    status: 'all',
    sort: 'popular',
    page: 1,
    limit: 12,
  };

  if (query.q !== undefined && query.q !== '') {
    const q = cleanText(query.q);
    if (q === null || q.length > 40) {
      fields.q = 'Search text must be 40 characters or fewer.';
    } else {
      data.q = q;
    }
  }

  if (query.type !== undefined && query.type !== '' && query.type !== 'all') {
    if (typeof query.type !== 'string' || !TYPES.includes(query.type)) {
      fields.type = 'Unknown meal type.';
    } else {
      data.type = query.type;
    }
  }

  if (query.tag !== undefined && query.tag !== '') {
    const tag = cleanText(query.tag)?.toLowerCase();
    if (!tag || tag.length > 24 || !TAG_PATTERN.test(tag)) {
      fields.tag = 'Invalid tag filter.';
    } else {
      data.tag = tag;
    }
  }

  if (query.max !== undefined && query.max !== '') {
    const max = wholeNumber(query.max, 0, 1000000);
    if (max === null) {
      fields.max = 'Max cost must be a whole number of 0 or more.';
    } else {
      data.max = max;
    }
  }

  if (query.status !== undefined && query.status !== '' && query.status !== 'all') {
    if (typeof query.status !== 'string' || !IDEA_STATUSES.includes(query.status)) {
      fields.status = 'Unknown status filter.';
    } else {
      data.status = query.status;
    }
  }

  if (query.sort !== undefined && query.sort !== '') {
    if (typeof query.sort !== 'string' || !IDEA_SORTS.includes(query.sort)) {
      fields.sort = 'Unknown sort option.';
    } else {
      data.sort = query.sort;
    }
  }

  if (query.page !== undefined && query.page !== '') {
    const page = wholeNumber(query.page, 1, 1000);
    if (page === null) {
      fields.page = 'Page must be a positive whole number.';
    } else {
      data.page = page;
    }
  }

  if (query.limit !== undefined && query.limit !== '') {
    const limit = wholeNumber(query.limit, 1, 50);
    if (limit === null) {
      fields.limit = 'Limit must be a whole number from 1 to 50.';
    } else {
      data.limit = limit;
    }
  }

  return { data, fields };
}

export function validateIdeaReview(body = {}) {
  const fields = {};
  const data = {};

  if (body.status !== 'approved' && body.status !== 'rejected') {
    fields.status = 'Review decision must be approved or rejected.';
  } else {
    data.status = body.status;
  }

  if (body.note === undefined || body.note === null || body.note === '') {
    data.note = '';
  } else {
    const note = cleanText(body.note);
    if (note === null || note.length > 160) {
      fields.note = 'Review note must be 160 characters or fewer.';
    } else {
      data.note = note;
    }
  }

  return { data, fields };
}

export function validateIdeaPlan(body = {}) {
  const fields = {};
  const data = {};

  if (typeof body.day !== 'string' || !DAYS.includes(body.day)) {
    fields.day = 'Choose a valid day of the week.';
  } else {
    data.day = body.day;
  }

  data.replace = body.replace === true;
  return { data, fields };
}

export function validateAdminOverviewFilters(query = {}) {
  const fields = {};
  const data = { q: '', over: false };

  if (query.q !== undefined && query.q !== '') {
    const q = cleanText(query.q);
    if (q === null || q.length > 60) {
      fields.q = 'Search text must be 60 characters or fewer.';
    } else {
      data.q = q;
    }
  }

  if (query.over !== undefined && query.over !== '') {
    if (query.over === 'true' || query.over === '1') {
      data.over = true;
    } else if (query.over === 'false' || query.over === '0') {
      data.over = false;
    } else {
      fields.over = 'Filter "over" must be true or false.';
    }
  }

  return { data, fields };
}

export function validateRoleChange(body = {}) {
  if (typeof body.role !== 'string' || !ROLES.includes(body.role)) {
    return {
      data: {},
      fields: { role: 'Role must be student or admin.' },
    };
  }
  return { data: { role: body.role }, fields: {} };
}
