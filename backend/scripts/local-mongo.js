// Starts a local MongoDB for development, so nothing needs to be installed by hand.
// Skipped when MONGODB_URI is set in .env (for example MongoDB Atlas) or when port 27017 is already in use.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';

const PORT = 27017;
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const portInUse = () =>
  new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port: PORT });
    const finish = (inUse) => {
      socket.destroy();
      resolve(inUse);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(1000, () => finish(false));
  });

if (config.usingCustomMongo) {
  console.log('[db] MONGODB_URI is set in .env, so the local database is not needed.');
  process.exit(0);
}
if (await portInUse()) {
  console.log(`[db] A MongoDB is already running on port ${PORT}. Using it.`);
  process.exit(0);
}

const { MongoMemoryServer } = await import('mongodb-memory-server');
const dbPath = path.join(backendDir, '.data', 'db');
fs.mkdirSync(dbPath, { recursive: true });

console.log('[db] Starting a local MongoDB (the first time it downloads about 100 MB, please wait)...');
const mongod = await MongoMemoryServer.create({
  instance: { ip: '127.0.0.1', port: PORT, dbPath, storageEngine: 'wiredTiger' },
});
console.log(`[db] Local MongoDB is running on ${mongod.getUri()} (data is kept in backend/.data/db).`);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await mongod.stop({ doCleanup: false }).catch(() => {});
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
