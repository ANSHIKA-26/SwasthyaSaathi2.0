import { HttpError } from '../utils/errors.js';

// Checks req.params / req.query / req.body with zod schemas.
// Clean values are stored on req.valid (Express 5 makes req.query read-only).
export const validate = (schemas) => (req, _res, next) => {
  req.valid = req.valid ?? {};
  for (const part of ['params', 'query', 'body']) {
    const schema = schemas[part];
    if (!schema) continue;
    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) {
      return next(
        new HttpError(400, 'Some details are missing or not correct. Please check and try again.', {
          code: 'VALIDATION_ERROR',
          details: result.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        }),
      );
    }
    req.valid[part] = result.data;
  }
  return next();
};
