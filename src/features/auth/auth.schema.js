import { z } from 'zod';

export const LoginSchema = z
  .object({
    username: z.string().trim().min(1).max(60),
    password: z.string().min(1).max(128),
  })
  .strict();
