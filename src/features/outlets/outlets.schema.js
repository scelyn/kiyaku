import { z } from 'zod';

export const CreateOutletSchema = z
  .object({
    code: z.string().trim().min(2).max(30),
    name: z.string().trim().min(2).max(150),
    outletType: z.enum(['CENTRAL', 'BRANCH']),
    address: z.string().trim().max(500).optional(),
  })
  .strict();

export const UpdateOutletSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    outletType: z.enum(['CENTRAL', 'BRANCH']).optional(),
    address: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
