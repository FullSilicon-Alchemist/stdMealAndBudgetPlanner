import mongoose from 'mongoose';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { seed } from './seed.js';

async function start() {
  const config = loadConfig();

  console.log(`Connecting to MongoDB (${config.env})...`);
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  } catch (err) {
    console.error('\nCould not connect to MongoDB.');
    console.error('Make sure MongoDB is running (e.g. run "npm run db" in another terminal) or set MONGODB_URI in server/.env.\n');
    throw err;
  }
  await mongoose.connection.syncIndexes();
  console.log('Connected to MongoDB.');

  if (config.autoSeed) {
    await seed({ fresh: false, rounds: config.bcryptRounds });
  }

  const app = createApp(config);
  const server = app.listen(config.port, () => {
    console.log(`Student Meal & Budget Planner running at http://localhost:${config.port} (${config.env})`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
