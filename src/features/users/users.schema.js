import { z } from 'zod';

export const CreateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(255),
    password: z.string().min(6).max(128).default('kiyaku-kasir-123'),
    roleCode: z.enum(['ADMIN_PUSAT', 'KASIR']).default('KASIR'),
    outletIds: z.array(z.coerce.number().int().positive()).default([]),
  })
  .strict();

export const UpdateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    roleCode: z.enum(['ADMIN_PUSAT', 'KASIR']).optional(),
    isActive: z.boolean().optional(),
    outletIds: z.array(z.coerce.number().int().positive()).optional(),
  })
  .strict();
