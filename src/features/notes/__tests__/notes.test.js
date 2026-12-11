import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../shared/auth.middleware.js';
import { parseWhatsappOrder } from '../whatsapp-parser.js';

const JWT_SECRET = 'test-jwt-secret-minimum-16-chars';

const PRODUCTS = [
  { id: '10000000-0000-4000-8000-000000000001', name: 'Seblak Original', category: 'seblak', sellingPrice: 12000, hppCost: 6500 },
  { id: '10000000-0000-4000-8000-000000000002', name: 'Seblak Komplit', category: 'seblak', sellingPrice: 18000, hppCost: 10000 },
  { id: '20000000-0000-4000-8000-000000000001', name: 'Topping Ceker', category: 'topping', sellingPrice: 4000, hppCost: 2000 },
  { id: '20000000-0000-4000-8000-000000000002', name: 'Topping Bakso', category: 'topping', sellingPrice: 4000, hppCost: 2200 },
  { id: '30000000-0000-4000-8000-000000000001', name: 'Es Teh Manis', category: 'drink', sellingPrice: 5000, hppCost: 1800 },
];

function createInMemoryNotesRepo({ hasOpenSession = true } = {}) {
  const notes = new Map();
  let counter = 1;

  return {
    notes,
    async getActiveProducts() {
      return PRODUCTS;
    },
    async getProductsByIds(ids) {
      return PRODUCTS.filter((p) => ids.includes(p.id));
    },
    async getOpenCashSession() {
      return hasOpenSession
        ? { id: '90000000-0000-4000-8000-000000000001', openingCash: 100000, status: 'open' }
        : null;
    },
    async listNotes({ status } = {}) {
      const all = [...notes.values()];
      return status ? all.filter((n) => n.status === status) : all;
    },
    async getNoteById(id) {
      return notes.get(id) ?? null;
    },
    async createNoteWithItems({ cashSessionId, createdBy, customerName, source, totalAmount, items }) {
      const id = `80000000-0000-4000-8000-00000000000${counter++}`;
      const note = {
        id,
        cashSessionId,
        createdBy,
        customerName: customerName ?? null,
        source,
        status: 'unpaid',
        paymentMethod: null,
        totalAmount,
        items,
      };
      notes.set(id, note);
      return note;
    },
    async addItemsToNote(noteId, { addedAmount, items }) {
      const existing = notes.get(noteId);
      existing.totalAmount += addedAmount;
      existing.items.push(...items);
      return existing;
    },
  };
}

describe('FR-002: WhatsApp Regex Parser', () => {
  it('parses customer name, quantities, spice levels, and toppings', () => {
    const rawText = [
      'Halo kak mau pesan',
      'Nama: Siti',
      '2x Seblak Original level 3 + ceker, bakso',
      '1 Es Teh Manis',
      'catatan random tidak dikenal',
    ].join('\n');

    const result = parseWhatsappOrder(rawText, PRODUCTS);

    expect(result.customerName).toBe('Siti');
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      productId: '10000000-0000-4000-8000-000000000001',
      quantity: 2,
      spiceLevel: 'Level 3',
      estimatedSubtotal: 40000,
    });
    expect(result.items[0].toppings).toHaveLength(2);
    expect(result.items[1]).toMatchObject({
      productId: '30000000-0000-4000-8000-000000000001',
      quantity: 1,
      estimatedSubtotal: 5000,
    });
    expect(result.unmatchedLines).toEqual(['catatan random tidak dikenal']);
  });
});

describe('FR-002: Order Notes API', () => {
  const employeeToken = signAccessToken(
    { id: '22222222-2222-4222-8222-222222222222', username: 'kasir', role: 'employee' },
    { jwtSecret: JWT_SECRET }
  );

  it('previews WhatsApp order via POST /api/v1/notes/parse-whatsapp', async () => {
    const repo = createInMemoryNotesRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo },
    });

    const res = await request(app)
      .post('/api/v1/notes/parse-whatsapp')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ text: '1x Seblak Komplit lv 2 + ceker' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].estimatedSubtotal).toBe(22000);
  });

  it('creates an unpaid order note and allows adding items later', async () => {
    const repo = createInMemoryNotesRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo },
    });

    const createRes = await request(app)
      .post('/api/v1/notes')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        customerName: 'Budi',
        source: 'whatsapp',
        items: [
          {
            productId: '10000000-0000-4000-8000-000000000001',
            spiceLevel: 'Level 2',
            toppings: ['20000000-0000-4000-8000-000000000001'],
            quantity: 2,
          },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('unpaid');
    expect(createRes.body.data.totalAmount).toBe(32000);

    const noteId = createRes.body.data.id;
    const addRes = await request(app)
      .post(`/api/v1/notes/${noteId}/items`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        items: [
          {
            productId: '30000000-0000-4000-8000-000000000001',
            quantity: 1,
          },
        ],
      });

    expect(addRes.status).toBe(200);
    expect(addRes.body.data.totalAmount).toBe(37000);
    expect(addRes.body.data.items).toHaveLength(2);
  });

  it('rejects note creation with unknown keys (400 ERR_VAL_001)', async () => {
    const repo = createInMemoryNotesRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo },
    });

    const res = await request(app)
      .post('/api/v1/notes')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        items: [{ productId: '10000000-0000-4000-8000-000000000001', quantity: 1 }],
        unknownField: true,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ERR_VAL_001');
  });

  it('rejects note creation when no cash session is open (409 ERR_CONFLICT_001)', async () => {
    const repo = createInMemoryNotesRepo({ hasOpenSession: false });
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo },
    });

    const res = await request(app)
      .post('/api/v1/notes')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        items: [{ productId: '10000000-0000-4000-8000-000000000001', quantity: 1 }],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_CONFLICT_001');
  });

  it('rejects adding items to an already paid note (409 ERR_CONFLICT_001)', async () => {
    const repo = createInMemoryNotesRepo();
    repo.notes.set('80000000-0000-4000-8000-000000000099', {
      id: '80000000-0000-4000-8000-000000000099',
      status: 'paid',
      totalAmount: 12000,
      items: [],
    });

    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo },
    });

    const res = await request(app)
      .post('/api/v1/notes/80000000-0000-4000-8000-000000000099/items')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        items: [{ productId: '30000000-0000-4000-8000-000000000001', quantity: 1 }],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_CONFLICT_001');
  });
});
