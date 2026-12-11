import { z } from 'zod';

export const CreateExpenseSchema = z
  .object({
    paymentMethod: z.enum(['cash', 'qris']),
    amount: z.number().int().positive(),
    description: z.string().trim().min(1).max(255),
  })
  .strict();
