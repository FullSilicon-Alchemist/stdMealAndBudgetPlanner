/**
 * Domain constants, default accounts, ten Assignment 1/2 sample meals,
 * and curated Community Meal Ideas used by the seed script and sample reset.
 */

export const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
export const MEAL_SORTS = ['week', 'cost-asc', 'cost-desc', 'calories-desc'];
export const IDEA_SORTS = ['popular', 'newest', 'cost-asc', 'cost-desc', 'calories-desc'];
export const ROLES = ['student', 'admin'];
export const IDEA_STATUSES = ['pending', 'approved', 'rejected'];

export const DAY_ORDER = Object.fromEntries(DAYS.map((d, i) => [d, i]));
export const TYPE_ORDER = Object.fromEntries(TYPES.map((t, i) => [t, i]));

/**
 * Default accounts for local development, automated tests, and Render demo seeding.
 * Passwords can be overridden with environment variables in production.
 */
export function getDemoUsers() {
  return {
    admin: {
      email: 'admin@example.com',
      displayName: 'Hostel Admin',
      role: 'admin',
      weeklyBudget: 2000,
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin#2026',
    },
    haroon: {
      email: 'mharoonabid@example.com',
      displayName: 'Muhammad Haroon Abid',
      role: 'student',
      weeklyBudget: 2000,
      password: process.env.SEED_STUDENT_PASSWORD || 'Student#2026',
    },
    mhbutt: {
      email: 'mhbutt@example.com',
      displayName: 'MH Butt',
      role: 'student',
      weeklyBudget: 500,
      password: process.env.SEED_SECOND_STUDENT_PASSWORD || 'Hostel#2026',
    },
  };
}

/**
 * The ten student-created sample meals carried forward from Assignments 1 & 2.
 * Total cost: Rs 1,570 (79% of a Rs 2,000 weekly budget).
 */
export const SAMPLE_MEALS = [
  { name: 'Anda paratha & chai', day: 'Monday', type: 'Breakfast', cost: 120, calories: 450, prep: 10 },
  { name: 'Daal chawal', day: 'Monday', type: 'Dinner', cost: 180, calories: 600, prep: 30 },
  { name: 'Chana chaat', day: 'Tuesday', type: 'Snack', cost: 80, calories: 250, prep: 10 },
  { name: 'Shared chicken karahi', day: 'Tuesday', type: 'Lunch', cost: 300, calories: 800, prep: 40 },
  { name: 'Mess biryani', day: 'Wednesday', type: 'Lunch', cost: 250, calories: 750, prep: 0 },
  { name: 'Oats with banana', day: 'Thursday', type: 'Breakfast', cost: 70, calories: 320, prep: 5 },
  { name: 'Mix sabzi & roti', day: 'Thursday', type: 'Dinner', cost: 140, calories: 480, prep: 30 },
  { name: 'Aloo keema & roti', day: 'Friday', type: 'Dinner', cost: 220, calories: 650, prep: 35 },
  { name: 'Samosa & chai', day: 'Saturday', type: 'Snack', cost: 60, calories: 300, prep: 0 },
  { name: 'Egg fried rice', day: 'Sunday', type: 'Lunch', cost: 150, calories: 550, prep: 20 },
];

/**
 * Second student's sample meals (total Rs 650 vs Rs 500 budget -> over budget).
 */
export const SECOND_STUDENT_MEALS = [
  { name: 'Paratha roll', day: 'Monday', type: 'Breakfast', cost: 140, calories: 420, prep: 10 },
  { name: 'Chicken pulao', day: 'Monday', type: 'Dinner', cost: 340, calories: 720, prep: 35 },
  { name: 'Fruit chaat', day: 'Friday', type: 'Snack', cost: 170, calories: 220, prep: 5 },
];

/**
 * Ten curated approved Community Meal Ideas + one pending submission for moderation workflows.
 */
export const SEED_APPROVED_IDEAS = [
  {
    name: 'Roasted chana',
    type: 'Snack',
    cost: 40,
    calories: 180,
    prep: 0,
    tags: ['budget', 'high protein', 'no cook'],
    notes: 'Easy hostel desk snack that stays fresh all week.',
    timesPlanned: 9,
  },
  {
    name: 'Boiled eggs & toast',
    type: 'Breakfast',
    cost: 85,
    calories: 340,
    prep: 10,
    tags: ['high protein', 'quick', 'budget'],
    notes: 'Two boiled eggs with whole-wheat toast and black pepper.',
    timesPlanned: 14,
  },
  {
    name: 'Banana milkshake',
    type: 'Snack',
    cost: 60,
    calories: 260,
    prep: 5,
    tags: ['quick', 'budget', 'vegetarian'],
    notes: 'Filling evening energy boost before late study sessions.',
    timesPlanned: 7,
  },
  {
    name: 'Oats with dates',
    type: 'Breakfast',
    cost: 70,
    calories: 330,
    prep: 5,
    tags: ['budget', 'quick', 'vegetarian'],
    notes: 'Cooked in kettle or microwave with two chopped dates.',
    timesPlanned: 11,
  },
  {
    name: 'Khichdi with raita',
    type: 'Dinner',
    cost: 120,
    calories: 490,
    prep: 25,
    tags: ['budget', 'vegetarian', 'comfort'],
    notes: 'Light, gentle dinner ideal during late-night exams.',
    timesPlanned: 8,
  },
  {
    name: 'Lobia masala & roti',
    type: 'Lunch',
    cost: 150,
    calories: 560,
    prep: 30,
    tags: ['high protein', 'budget', 'vegetarian'],
    notes: 'Hearty plant protein lunch that beats canteen prices.',
    timesPlanned: 10,
  },
  {
    name: 'Egg bhurji & roti',
    type: 'Dinner',
    cost: 130,
    calories: 510,
    prep: 15,
    tags: ['high protein', 'quick', 'hostel'],
    notes: 'Spiced scrambled eggs with onion, tomato and two rotis.',
    timesPlanned: 12,
  },
  {
    name: 'Aloo paratha & dahi',
    type: 'Breakfast',
    cost: 100,
    calories: 480,
    prep: 15,
    tags: ['filling', 'hostel', 'vegetarian'],
    notes: 'Classic weekend breakfast from the dhaba or mess.',
    timesPlanned: 15,
  },
  {
    name: 'Chicken pulao bowl',
    type: 'Lunch',
    cost: 210,
    calories: 680,
    prep: 20,
    tags: ['high protein', 'filling'],
    notes: 'Cheaper alternative to heavy biryani or karahi.',
    timesPlanned: 6,
  },
  {
    name: 'Daal mash & salad',
    type: 'Dinner',
    cost: 145,
    calories: 520,
    prep: 25,
    tags: ['vegetarian', 'filling', 'budget'],
    notes: 'Balanced evening meal with cucumber and onion salad.',
    timesPlanned: 5,
  },
];

export const SEED_PENDING_IDEA = {
  name: 'Maggi with veggies',
  type: 'Snack',
  cost: 95,
  calories: 380,
  prep: 10,
  tags: ['quick', 'hostel', 'late night'],
  notes: 'Add peas and carrots while boiling for a quick midnight meal.',
  status: 'pending',
  timesPlanned: 0,
};
