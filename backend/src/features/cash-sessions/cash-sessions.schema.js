import { z } from 'zod';

export const OpenCashSessionSchema = z
  .object({
    openingCash: z.number().int().nonnegative().optional(),
    useCarryOver: z.boolean().default(false),
  })
  .strict();

export const CloseCashSessionSchema = z
  .object({
    actualCash: z.number().int().nonnegative(),
    actualQris: z.number().int().nonnegative(),
  })
  .strict();
