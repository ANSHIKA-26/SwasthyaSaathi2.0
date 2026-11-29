import mongoose from 'mongoose';
import { config } from './env.js';

mongoose.set('strictQuery', true);

let ready = false;

// True for links like "mongodb+srv://host/my_db" (a database name after the host).
const uriHasDbName = (uri) => /^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri);

export async function connectDB(uri = config.mongodbUri) {
  const options = { serverSelectionTimeoutMS: 10000 };
  if (!uriHasDbName(uri)) options.dbName = config.mongodbDbName;
  await mongoose.connect(uri, options);
  return mongoose.connection;
}

// Keep trying until MongoDB is up (the local one can take a while on the very first run).
export async function connectWithRetry(uri = config.mongodbUri, { delayMs = 3000, onRetry } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await connectDB(uri);
    } catch (err) {
      onRetry?.(attempt, err);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export const markDbReady = () => {
  ready = true;
};

export const isDbReady = () => ready && mongoose.connection.readyState === 1;

export async function disconnectDB() {
  ready = false;
  await mongoose.disconnect();
}
