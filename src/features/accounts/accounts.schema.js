import { z } from 'zod';

export const CreateAccountMutationSchema = z
  .object({
    typeCode: z.enum([
      'INITIAL_CAPITAL',
      'ADDITIONAL_CAPITAL',
      'ACCOUNT_TRANSFER',
      'SAVING',
      'INVESTMENT',
      'BALANCE_ADJUSTMENT',
    ]),
    amount: z.number().positive(),
    sourceAccountId: z.coerce.number().int().positive().optional(),
    destinationAccountId: z.coerce.number().int().positive().optional(),
    direction: z.enum(['IN', 'OUT']).optional(),
    notes: z.string().trim().max(500).optional(),
    fundingSourceLabel: z.string().trim().max(100).optional(),
  })
  .strict();
