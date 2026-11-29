// Builds the Express app (kept separate from server.js so tests can start it on any port).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import createApi from './routes/index.js';

const backendDir = path.dirname(fileURLToPath(import.meta.url));
const websiteDir = path.resolve(backendDir, '../frontend/dist');

export function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Only trust "X-Forwarded-For" from this computer (for example the Vite dev server).
  app.set('trust proxy', 'loopback');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          // Map pictures come from OpenStreetMap.
          'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org'],
          'connect-src': ["'self'"],
          // Spoken replies made by the server are played from memory.
          'media-src': ["'self'", 'blob:', 'data:'],
          // The app may run on plain http (on a laptop or in a local Docker), so don't force https.
          'upgrade-insecure-requests': null,
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  app.use(
    '/api',
    cors({
      origin(origin, callback) {
        callback(null, !origin || config.corsOrigins.includes(origin));
      },
    }),
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 1000,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please wait a little and try again.', code: 'RATE_LIMITED' },
    }),
  );

  // Voice recordings can be a few MB; everything else is small.
  app.use('/api/voice', express.json({ limit: '6mb' }));
  app.use('/api/doctor-visits', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createApi(options));

  // After "npm run build", the API server also serves the website.
  if (fs.existsSync(path.join(websiteDir, 'index.html'))) {
    app.use(express.static(websiteDir, { index: false }));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(websiteDir, 'index.html')));
  } else {
    app.get('/', (_req, res) => {
      res
        .type('text/plain')
        .send('SwasthyaSaathi API is running. Open the website at http://localhost:3000 (started by "npm run dev").');
    });
  }

  app.use(errorHandler);
  return app;
}
