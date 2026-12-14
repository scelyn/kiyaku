import { z } from 'zod';

export const CreateIngredientSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(150),
    unit: z.string().trim().min(1).max(30),
    latestUnitCost: z.number().nonnegative(),
  })
  .strict();

export const CreateProductSchema = z
  .object({
    categoryId: z.coerce.number().int().positive().optional(),
    categoryName: z.string().trim().min(1).max(100).optional(),
    sku: z.string().trim().min(2).max(50).optional(),
    name: z.string().trim().min(2).max(150),
    unit: z.string().trim().min(1).max(30).default('porsi'),
    hppMethod: z.enum(['FIXED', 'CUSTOM']).default('FIXED'),
    imageUrl: z.string().max(4_000_000).nullable().optional(),
    prices: z
      .array(
        z.object({
          salesChannelCode: z.enum(['OFFLINE', 'WHATSAPP', 'GOFOOD', 'GRABFOOD']),
          price: z.number().nonnegative(),
        })
      )
      .min(1),
    recipe: z
      .object({
        yieldQuantity: z.number().positive().default(1),
        details: z
          .array(
            z.object({
              ingredientId: z.coerce.number().int().positive().optional(),
              ingredientName: z.string().trim().min(1).max(150).optional(),
              unitCost: z.number().nonnegative().optional(),
              quantity: z.number().positive(),
              unit: z.string().trim().min(1).max(30),
            })
          )
          .min(1),
      })
      .optional(),
  })
  .strict();

export const UpdateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    isActive: z.boolean().optional(),
    imageUrl: z.string().max(4_000_000).nullable().optional(),
    sellingPriceOffline: z.number().nonnegative().optional(),
    sellingPriceOnline: z.number().nonnegative().optional(),
  })
  .strict();
