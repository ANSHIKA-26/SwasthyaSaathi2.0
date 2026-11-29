export class HttpError extends Error {
  constructor(status, message, { code, details } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, code = 'BAD_REQUEST', details) =>
  new HttpError(400, message, { code, details });

export const notFound = (message = 'Not found.') => new HttpError(404, message, { code: 'NOT_FOUND' });

export const conflict = (message, code = 'CONFLICT') => new HttpError(409, message, { code });

export const unavailable = (message, code = 'UNAVAILABLE') => new HttpError(503, message, { code });
