import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { loadConfig } from './config.js';
import {
  getDemoUsers,
  SAMPLE_MEALS,
  SECOND_STUDENT_MEALS,
  SEED_APPROVED_IDEAS,
  SEED_PENDING_IDEA,
} from './data/samples.js';
import { User } from './models/User.js';
import { Meal } from './models/Meal.js';
import { MealIdea } from './models/MealIdea.js';

export const DEMO_USERS = getDemoUsers();

/**
 * Seeds the three default accounts (admin@example.com, mharoonabid@example.com, mhbutt@example.com),
 * sample weekly meals, and curated Community Meal Ideas.
 * Safe to invoke on startup (skips if users already exist unless fresh=true).
 */
export async function seed({ fresh = false, rounds = 12, log = console.log } = {}) {
  const demo = getDemoUsers();

  if (fresh) {
    await Promise.all([Meal.deleteMany({}), MealIdea.deleteMany({}), User.deleteMany({})]);
    log('Cleared existing users, meals, and meal ideas.');
  } else {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      log(`Database already has ${existingCount} user(s); skipping seed. Pass --fresh to rebuild.`);
      return null;
    }
  }

  const [adminHash, haroonHash, mhbuttHash] = await Promise.all([
    bcrypt.hash(demo.admin.password, rounds),
    bcrypt.hash(demo.haroon.password, rounds),
    bcrypt.hash(demo.mhbutt.password, rounds),
  ]);

  const [admin, haroon, mhbutt] = await User.create([
    {
      email: demo.admin.email,
      displayName: demo.admin.displayName,
      role: demo.admin.role,
      weeklyBudget: demo.admin.weeklyBudget,
      passwordHash: adminHash,
    },
    {
      email: demo.haroon.email,
      displayName: demo.haroon.displayName,
      role: demo.haroon.role,
      weeklyBudget: demo.haroon.weeklyBudget,
      passwordHash: haroonHash,
    },
    {
      email: demo.mhbutt.email,
      displayName: demo.mhbutt.displayName,
      role: demo.mhbutt.role,
      weeklyBudget: demo.mhbutt.weeklyBudget,
      passwordHash: mhbuttHash,
    },
  ]);

  await Meal.insertMany([
    ...SAMPLE_MEALS.map((m) => ({ ...m, owner: haroon._id })),
    ...SECOND_STUDENT_MEALS.map((m) => ({ ...m, owner: mhbutt._id })),
  ]);

  await MealIdea.insertMany([
    ...SEED_APPROVED_IDEAS.map((idea, idx) => ({
      ...idea,
      status: 'approved',
      createdBy: idx % 2 === 0 ? admin._id : haroon._id,
      reviewedBy: admin._id,
    })),
    {
      ...SEED_PENDING_IDEA,
      status: 'pending',
      createdBy: mhbutt._id,
      reviewedBy: null,
    },
  ]);

  log(
    `Seeded 3 users (${admin.email}, ${haroon.email}, ${mhbutt.email}), ` +
      `${SAMPLE_MEALS.length + SECOND_STUDENT_MEALS.length} meals, and ` +
      `${SEED_APPROVED_IDEAS.length + 1} community meal ideas.`
  );

  return { admin, haroon, mhbutt };
}

// Allow direct CLI execution: `node src/seed.js [--fresh]`
const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  const config = loadConfig();
  const fresh = process.argv.includes('--fresh');

  mongoose
    .connect(config.mongoUri)
    .then(async () => {
      await mongoose.connection.syncIndexes();
      await seed({ fresh, rounds: config.bcryptRounds });
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
