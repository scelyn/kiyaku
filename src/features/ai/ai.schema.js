import { z } from 'zod';

export const AskAiSchema = z
  .object({
    question: z.string().trim().min(2).max(500),
  })
  .strict();
