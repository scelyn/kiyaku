import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';

const JWT_SECRET = 'test-secret-for-kiyaku-db-123456';

async function getToken(app, roleCode = 'ADMIN_PUSAT') {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: roleCode === 'ADMIN_PUSAT' ? 'owner@kiyaku.id' : 'kasir@kiyaku.id', password: 'pw' });
  return res.body.data.token;
}

describe('Transactions, Outlets, Accounts, & Catalog (kiyaku_db)', () => {
  it('creates a SALE transaction and records an EXPENSE', async () => {
    const hash = await bcrypt.hash('pw', 10);
    const app = createApp({
      authDeps: {
        jwtSecret: JWT_SECRET,
        findUserByEmail: async (email) => ({
          id: 1,
          name: 'Admin',
          email,
          passwordHash: hash,
          isActive: true,
          roleCode: 'ADMIN_PUSAT',
          roleName: 'Admin Pusat',
        }),
      },
      transactionsDeps: {
        repo: {
          listTransactions: async () => [{ id: 10, transactionNumber: 'TRX-1', status: 'COMPLETED', netAmount: 24000 }],
          createSale: async (payload) => ({
            id: 10,
            transactionNumber: 'TRX-1',
            status: payload.status,
            grossAmount: 24000,
            platformFee: 0,
            netAmount: 24000,
          }),
          createExpense: async (payload) => ({
            id: 11,
            transactionNumber: 'EXP-1',
            status: 'COMPLETED',
            amount: payload.amount,
            description: payload.description,
          }),
        },
      },
      outletsDeps: {
        repo: {
          list: async () => [{ id: 1, code: 'OUT-01', name: 'Warung Pusat Rumah', outletType: 'CENTRAL' }],
        },
      },
      accountsDeps: {
        repo: {
          listBalances: async () => [{ id: 1, code: 'CASH', name: 'Kas Tunai', currentBalance: 24000 }],
        },
      },
    });

    const token = await getToken(app);

    const saleRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        outletId: 1,
        salesChannelCode: 'OFFLINE',
        paymentMethodCode: 'CASH',
        accountCode: 'CASH',
        items: [{ productId: 1, quantity: 2 }],
      });
    expect(saleRes.status).toBe(201);
    expect(saleRes.body.data.netAmount).toBe(24000);

    const expRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({ outletId: 1, expenseCategoryId: 1, accountCode: 'CASH', amount: 15000, description: 'Beli gas' });
    expect(expRes.status).toBe(201);
    expect(expRes.body.data.amount).toBe(15000);

    const outletsRes = await request(app).get('/api/v1/outlets').set('Authorization', `Bearer ${token}`);
    expect(outletsRes.status).toBe(200);

    const accRes = await request(app).get('/api/v1/accounts').set('Authorization', `Bearer ${token}`);
    expect(accRes.status).toBe(200);
    expect(accRes.body.data[0].currentBalance).toBe(24000);
  });
});
