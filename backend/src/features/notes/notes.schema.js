import { z } from 'zod';

export const ParseWhatsappSchema = z
  .object({
    text: z.string().trim().min(1).max(2000),
  })
  .strict();

export const NoteItemInputSchema = z
  .object({
    productId: z.string().uuid(),
    spiceLevel: z.string().trim().min(1).max(30).optional(),
    toppings: z.array(z.string().uuid()).default([]),
    quantity: z.number().int().positive(),
  })
  .strict();

export const CreateNoteSchema = z
  .object({
    customerName: z.string().trim().min(1).max(80).optional(),
    source: z.enum(['walk_in', 'whatsapp', 'grabfood_manual']).default('walk_in'),
    items: z.array(NoteItemInputSchema).min(1),
  })
  .strict();

export const AddNoteItemsSchema = z
  .object({
    items: z.array(NoteItemInputSchema).min(1),
  })
  .strict();

export const PayNoteSchema = z
  .object({
    paymentMethod: z.enum(['cash', 'qris']),
  })
  .strict();
