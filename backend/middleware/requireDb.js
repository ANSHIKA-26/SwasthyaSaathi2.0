import { isDbReady } from '../config/db.js';

export function requireDb(_req, res, next) {
  if (isDbReady()) return next();
  return res.status(503).json({
    error: 'The app is still starting. Please try again in a few seconds.',
    code: 'DB_NOT_READY',
  });
}
