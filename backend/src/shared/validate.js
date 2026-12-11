import { ValidationError } from './errors.js';

/**
 * Validate req.body using a strict Zod schema and attach parsed data.
 * @param {import('zod').ZodTypeAny} schema
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
      return next(new ValidationError(details));
    }
    req.body = result.data;
    return next();
  };
}
