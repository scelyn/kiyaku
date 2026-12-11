import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../shared/auth.middleware.js';

const JWT_SECRET = 'test-jwt-secret-minimum-16-chars';

function createTestRepos() {
  const notes = new Map([
    [
      '80000000-0000-4000-8000-000000000001',
      {
        id: '80000000-0000-4000-8000-000000000001',
        cashSessionId: '90000000-0000-4000-8000-000000000001',
        customerName: 'Siti',
        status: 'unpaid',
        paymentMethod: null,
        totalAmount: 32000,
        items: [{ productName: 'Seblak Original', quantity: 2, subtotal: 32000 }],
      },
    ],
  ]);

  const transactions = new Map();
  let txCounter = 1;

  const notesRepo = {
    async getNoteById(id) {
      return notes.get(id) ?? null;
    },
    async settleNoteAndRecordIncome({ noteId, cashSessionId, paymentMethod, amount, description }) {
      const note = notes.get(noteId);
      if (!note || note.status !== 'unpaid') return null;

      note.status = 'paid';
      note.paymentMethod = paymentMethod;
      note.paidAt = '2026-12-08T01:00:00.000Z';

      const txId = `70000000-0000-4000-8000-00000000000${txCounter++}`;
      const tx = {
        id: txId,
        cashSessionId,
        orderNoteId: noteId,
        type: 'income',
        paymentMethod,
        amount,
        description,
      };
      transactions.set(txId, tx);
      return { note, transaction: tx };
    },
  };

  const transactionsRepo = {
    async getOpenCashSession() {
      return { id: '90000000-0000-4000-8000-000000000001', status: 'open' };
    },
    async createExpense({ cashSessionId, paymentMethod, amount, description }) {
      const txId = `70000000-0000-4000-8000-00000000000${txCounter++}`;
      const tx = {
        id: txId,
        cashSessionId,
        orderNoteId: null,
        type: 'expense',
        paymentMethod,
        amount,
        description,
      };
      transactions.set(txId, tx);
      return tx;
    },
    async deleteTransactionById(id) {
      return transactions.delete(id);
    },
  };

  return { notesRepo, transactionsRepo, transactions };
}

describe('FR-003: Note Settlement & Operational Expenses', () => {
  const ownerToken = signAccessToken(
    { id: '11111111-1111-4111-8111-111111111111', username: 'owner', role: 'owner' },
    { jwtSecret: JWT_SECRET }
  );
  const employeeToken = signAccessToken(
    { id: '22222222-2222-4222-8222-222222222222', username: 'kasir', role: 'employee' },
    { jwtSecret: JWT_SECRET }
  );

  it('settles an unpaid note atomically, records income, and prevents double-pay', async () => {
    const { notesRepo, transactionsRepo } = createTestRepos();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo: notesRepo },
      transactionsDeps: { repo: transactionsRepo },
    });

    const payRes = await request(app)
      .post('/api/v1/notes/80000000-0000-4000-8000-000000000001/pay')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ paymentMethod: 'qris' });

    expect(payRes.status).toBe(200);
    expect(payRes.body.data.note.status).toBe('paid');
    expect(payRes.body.data.transaction).toMatchObject({
      type: 'income',
      paymentMethod: 'qris',
      amount: 32000,
    });
    expect(payRes.body.data.receiptSummary.paymentStatusText).toBe('Pembayaran sudah lunas');

    const doublePayRes = await request(app)
      .post('/api/v1/notes/80000000-0000-4000-8000-000000000001/pay')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ paymentMethod: 'cash' });

    expect(doublePayRes.status).toBe(409);
    expect(doublePayRes.body.error.code).toBe('ERR_CONFLICT_001');
  });

  it('allows owner to record operational expense and delete transaction, while blocking employee', async () => {
    const { notesRepo, transactionsRepo } = createTestRepos();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      notesDeps: { repo: notesRepo },
      transactionsDeps: { repo: transactionsRepo },
    });

    const employeeExpenseRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ paymentMethod: 'cash', amount: 25000, description: 'Beli gas LPG' });

    expect(employeeExpenseRes.status).toBe(403);
    expect(employeeExpenseRes.body.error.code).toBe('ERR_AUTH_002');

    const ownerExpenseRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ paymentMethod: 'cash', amount: 25000, description: 'Beli gas LPG' });

    expect(ownerExpenseRes.status).toBe(201);
    expect(ownerExpenseRes.body.data).toMatchObject({
      type: 'expense',
      paymentMethod: 'cash',
      amount: 25000,
      description: 'Beli gas LPG',
    });

    const txId = ownerExpenseRes.body.data.id;
    const deleteRes = await request(app)
      .delete(`/api/v1/transactions/${txId}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.deletedId).toBe(txId);
  });
});
