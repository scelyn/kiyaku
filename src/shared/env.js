import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().max(65535).default(5700),
    HOST: z.string().trim().min(1).default('localhost'),
    DATABASE_URL: z.string().trim().min(1).optional(),
    PGHOST: z.string().trim().min(1).optional(),
    PGPORT: z.coerce.number().int().positive().max(65535).default(5432),
    PGUSER: z.string().trim().min(1).optional(),
    PGPASSWORD: z.string().optional(),
    PGDATABASE: z.string().trim().min(1).optional(),
    JWT_SECRET: z.string().min(16).optional(),
    JWT_EXPIRES_IN: z.string().trim().min(1).default('1d'),
    GEMINI_API_KEY: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'test') {
      const hasConnectionString = Boolean(data.DATABASE_URL);
      const hasPgVars = Boolean(data.PGHOST && data.PGUSER && data.PGDATABASE);
      if (!hasConnectionString && !hasPgVars) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Either DATABASE_URL or PGHOST, PGUSER, and PGDATABASE must be set',
          path: ['DATABASE_URL'],
        });
      }
    }

    if (data.NODE_ENV === 'production' && !data.JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'JWT_SECRET is required in production',
        path: ['JWT_SECRET'],
      });
    }
  });

/**
 * Parse and validate environment variables fail-fast using Zod.
 * @param {Record<string, string | undefined>} source
 */
export function parseEnv(source = process.env) {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
