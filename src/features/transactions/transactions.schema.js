import { z } from 'zod';

export const SaleItemSchema = z
  .object({
    productId: z.coerce.number().int().positive(),
    quantity: z.number().positive(),
    customComponents: z
      .array(
        z.object({
          componentId: z.coerce.number().int().positive(),
          quantity: z.number().positive().default(1),
        })
      )
      .default([]),
  })
  .strict();

export const CreateSaleSchema = z
  .object({
    outletId: z.coerce.number().int().positive(),
    salesChannelCode: z.enum(['OFFLINE', 'WHATSAPP', 'GOFOOD', 'GRABFOOD']).default('OFFLINE'),
    paymentMethodCode: z.enum(['CASH', 'BANK_TRANSFER', 'QRIS', 'OTHER']).default('CASH'),
    accountCode: z.enum(['CASH', 'BANK', 'QRIS']).default('CASH'),
    platformFee: z.number().nonnegative().default(0),
    status: z.enum(['DRAFT', 'COMPLETED']).default('COMPLETED'),
    notes: z.string().trim().max(500).optional(),
    items: z.array(SaleItemSchema).min(1),
  })
  .strict();

export const CompleteSaleSchema = z
  .object({
    paymentMethodCode: z.enum(['CASH', 'BANK_TRANSFER', 'QRIS', 'OTHER']).default('CASH'),
    accountCode: z.enum(['CASH', 'BANK', 'QRIS']).default('CASH'),
  })
  .strict();

export const CreateExpenseSchema = z
  .object({
    outletId: z.coerce.number().int().positive().optional(),
    expenseCategoryId: z.coerce.number().int().positive().default(2),
    accountCode: z.enum(['CASH', 'BANK', 'QRIS']).default('CASH'),
    amount: z.number().positive(),
    description: z.string().trim().min(1).max(255),
  })
  .strict();
