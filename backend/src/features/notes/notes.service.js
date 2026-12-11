import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { notesRepository } from './notes.repository.js';
import { parseWhatsappOrder } from './whatsapp-parser.js';

/**
 * Resolve product & topping prices and compute item subtotals.
 * @param {Array<{ productId: string, spiceLevel?: string, toppings: string[], quantity: number }>} rawItems
 * @param {typeof notesRepository} repo
 */
async function resolveAndPriceItems(rawItems, repo) {
  const allIds = new Set();
  for (const item of rawItems) {
    allIds.add(item.productId);
    for (const toppingId of item.toppings) {
      allIds.add(toppingId);
    }
  }

  const products = await repo.getProductsByIds([...allIds]);
  const productMap = new Map(products.map((p) => [p.id, p]));

  let totalAmount = 0;
  const pricedItems = rawItems.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new ValidationError(`Product ${item.productId} not found or inactive`);
    }

    const resolvedToppings = item.toppings.map((toppingId) => {
      const topping = productMap.get(toppingId);
      if (!topping) {
        throw new ValidationError(`Topping ${toppingId} not found or inactive`);
      }
      return {
        id: topping.id,
        name: topping.name,
        sellingPrice: topping.sellingPrice,
      };
    });

    const toppingSum = resolvedToppings.reduce((sum, t) => sum + t.sellingPrice, 0);
    const subtotal = (product.sellingPrice + toppingSum) * item.quantity;
    totalAmount += subtotal;

    return {
      productId: product.id,
      productName: product.name,
      spiceLevel: item.spiceLevel ?? null,
      toppings: resolvedToppings,
      quantity: item.quantity,
      subtotal,
    };
  });

  return { pricedItems, totalAmount };
}

export async function previewWhatsappOrder(text, repo = notesRepository) {
  const catalog = await repo.getActiveProducts();
  return parseWhatsappOrder(text, catalog);
}

export async function listNotes(filters = {}, repo = notesRepository) {
  return repo.listNotes(filters);
}

export async function getNoteById(id, repo = notesRepository) {
  const note = await repo.getNoteById(id);
  if (!note) {
    throw new NotFoundError('Order note not found');
  }
  return note;
}

export async function createNote(payload, user, repo = notesRepository) {
  const openSession = await repo.getOpenCashSession();
  if (!openSession) {
    throw new ConflictError('No open cash session found. Owner must open a cash session first.');
  }

  const { pricedItems, totalAmount } = await resolveAndPriceItems(payload.items, repo);

  return repo.createNoteWithItems({
    cashSessionId: openSession.id,
    createdBy: user.id,
    customerName: payload.customerName,
    source: payload.source,
    totalAmount,
    items: pricedItems,
  });
}

export async function addItemsToNote(noteId, payload, repo = notesRepository) {
  const existing = await repo.getNoteById(noteId);
  if (!existing) {
    throw new NotFoundError('Order note not found');
  }
  if (existing.status !== 'unpaid') {
    throw new ConflictError('Cannot add items to a paid order note');
  }

  const { pricedItems, totalAmount } = await resolveAndPriceItems(payload.items, repo);

  return repo.addItemsToNote(noteId, {
    addedAmount: totalAmount,
    items: pricedItems,
  });
}

export async function payOrderNote(noteId, { paymentMethod }, repo = notesRepository) {
  const existing = await repo.getNoteById(noteId);
  if (!existing) {
    throw new NotFoundError('Order note not found');
  }
  if (existing.status === 'paid') {
    throw new ConflictError('Order note is already paid');
  }

  const customerLabel = existing.customerName ? ` (${existing.customerName})` : '';
  const settled = await repo.settleNoteAndRecordIncome({
    noteId,
    cashSessionId: existing.cashSessionId,
    paymentMethod,
    amount: existing.totalAmount,
    description: `Order note settlement${customerLabel}`,
  });

  if (!settled) {
    throw new ConflictError('Order note is already paid');
  }

  return {
    note: { ...settled.note, items: existing.items },
    transaction: settled.transaction,
    receiptSummary: {
      orderNoteId: settled.note.id,
      customerName: settled.note.customerName,
      status: settled.note.status,
      paymentStatusText: 'Pembayaran sudah lunas',
      paymentMethod: settled.note.paymentMethod,
      totalAmount: settled.note.totalAmount,
      paidAt: settled.note.paidAt,
      items: existing.items,
    },
  };
}
