// Starts the API. The server answers right away; the database connects in the background
// (until it is ready, database pages answer "please try again in a few seconds").
import { createApp } from './app.js';
import { connectWithRetry, disconnectDB, markDbReady } from './config/db.js';
import { API_KEY_NOT_SET, config, redactUri } from './config/env.js';
import { ensureIndexes } from './models/index.js';
import { seedAll } from './services/seedService.js';
import { warmUpRealHospitals } from './services/realHospitalService.js';
import { startSpeechModel } from './services/voice/speechToTextService.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`[api] SwasthyaSaathi API is running on http://localhost:${config.port}`);
  if (config.missingApiKeys.length) {
    console.warn(`[api] ${config.missingApiKeys.join(' and ')} not set in .env: every voice answer will be "${API_KEY_NOT_SET}".`);
  }
  // Voice to text loads in the background; typing and the browser microphone work meanwhile.
  startSpeechModel();
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[api] Port ${config.port} is already in use. Close the other program or set PORT in .env.`);
  } else {
    console.error('[api] Could not start:', err.message);
  }
  process.exit(1);
});

async function prepareDatabase() {
  console.log(`[db] Connecting to ${redactUri(config.mongodbUri)} ...`);
  await connectWithRetry(config.mongodbUri, {
    onRetry: (attempt, err) =>
      console.warn(`[db] Not connected yet (try ${attempt}): ${redactUri(err.message)}. Trying again in 3 seconds...`),
  });
  await ensureIndexes();
  if (config.autoSeed) {
    const result = await seedAll();
    console.log(
      result.skipped
        ? `[db] Sample data is up to date (${result.hospitals} hospitals).`
        : `[db] Sample data added: ${result.hospitals} hospitals, ${result.departments} departments, ${result.schedules} OPD timings.`,
    );
  }
  markDbReady();
  console.log('[db] Database is ready.');
  // Real government hospitals from the map, for our cities and areas, so the first searches are quick.
  // Runs in the background; searches work meanwhile (with sample hospitals as the backup).
  warmUpRealHospitals().catch((err) => console.warn('[hospitals] Warm-up stopped:', err.message));
}

prepareDatabase().catch((err) => {
  console.error('[db] Could not prepare the database:', redactUri(String(err?.message ?? err)));
  process.exit(1);
});

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[api] ${signal} received, stopping...`);
  setTimeout(() => process.exit(0), 5000).unref();
  server.close();
  await disconnectDB().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
