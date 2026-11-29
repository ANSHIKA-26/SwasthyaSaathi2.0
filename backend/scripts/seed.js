// Rewrites the sample hospitals, departments and OPD timings: npm run seed
import { connectDB, disconnectDB } from '../config/db.js';
import { config, redactUri } from '../config/env.js';
import { ensureIndexes } from '../models/index.js';
import { seedAll } from '../services/seedService.js';

try {
  console.log(`[seed] Connecting to ${redactUri(config.mongodbUri)} ...`);
  await connectDB();
  await ensureIndexes();
  const result = await seedAll({ force: true });
  console.log(
    `[seed] Done: ${result.hospitals} hospitals, ${result.departments} departments, ${result.schedules} OPD timings.`,
  );
  await disconnectDB();
} catch (err) {
  console.error('[seed] Failed:', redactUri(String(err?.message ?? err)));
  process.exitCode = 1;
  await disconnectDB().catch(() => {});
}
