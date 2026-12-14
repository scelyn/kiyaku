import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';

const JWT_SECRET = 'test-secret-for-kiyaku-db-123456';

describe('Reports, HPP, & AI Assistant (kiyaku_db)', () => {
  it('returns daily report, HPP margin, and Gemini AI response', async () => {
    const hash = await bcrypt.hash('pw', 10);
    const reportsRepo = {
      getSummary: async () => ({
        date: '2026-12-13',
        totalIncome: 120000,
        totalExpense: 30000,
        totalHpp: 50000,
        grossProfit: 70000,
        netProfit: 90000,
        totalOrders: 5,
        byOutlet: [],
        accountBalances: [{ code: 'CASH', name: 'Kas Tunai', balance: 90000 }],
      }),
      getProductsHpp: async () => [
        { id: 1, sku: 'KYK-SBL-01', name: 'Seblak Original', categoryName: 'Seblak', hppMethod: 'FIXED', sellingPrice: 12000, hppCost: 6000 },
      ],
    };

    const app = createApp({
      authDeps: {
        jwtSecret: JWT_SECRET,
        findUserByEmail: async () => ({
          id: 1,
          name: 'Admin',
          email: 'owner@kiyaku.id',
          passwordHash: hash,
          isActive: true,
          roleCode: 'ADMIN_PUSAT',
          roleName: 'Admin Pusat',
        }),
      },
      reportsDeps: { repo: reportsRepo },
      aiDeps: {
        apiKey: 'dummy-key',
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Laba bersih hari ini Rp 90.000.' }] } }],
          }),
        }),
      },
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@kiyaku.id', password: 'pw' });
    const token = loginRes.body.data.token;

    const dailyRes = await request(app).get('/api/v1/reports/daily').set('Authorization', `Bearer ${token}`);
    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.data.netProfit).toBe(90000);

    const hppRes = await request(app).get('/api/v1/products/hpp').set('Authorization', `Bearer ${token}`);
    expect(hppRes.status).toBe(200);
    expect(hppRes.body.data[0].marginPercent).toBe(50);

    const aiRes = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Bagaimana laba hari ini?' });
    expect(aiRes.status).toBe(200);
    expect(aiRes.body.data.answer).toContain('90.000');
  });
});
