import { HttpError } from '../utils/errors.js';

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The recording is too long. Please speak for a shorter time.', code: 'TOO_LARGE' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request was not valid JSON.', code: 'BAD_JSON' });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'That id is not valid.', code: 'BAD_ID' });
  }
  if (err?.name === 'ValidationError') {
    return res.status(400).json({ error: 'Some details are not correct.', code: 'VALIDATION_ERROR' });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'This already exists.', code: 'DUPLICATE' });
  }
  console.error('[api] Unexpected error:', err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
}
