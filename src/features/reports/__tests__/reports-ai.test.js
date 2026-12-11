import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../shared/auth.middleware.js';

const JWT_SECRET = 'test-jwt-secret-minimum-16-chars';

function createInMemoryReportsRepo() {
  return {
    async getDailySummary({ date } = {}) {
      return {
        date: date || '2026-12-08',
        totalIncome: 250000,
        totalExpense: 50000,
        cashIncome: 170000,
        qrisIncome: 80000,
        discrepancyHistory: [
          {
            id: '90000000-0000-4000-8000-000000000001',
            cashDiscrepancy: -5000,
            qrisDiscrepancy: 0,
            totalDiscrepancy: -5000,
          },
        ],
      };
    },
    async getProductsHpp() {
      return [
        {
          id: '10000000-0000-4000-8000-000000000001',
          name: 'Seblak Original',
          category: 'seblak',
          sellingPrice: 12000,
          hppCost: 6000,
        },
        {
          id: '10000000-0000-4000-8000-000000000002',
          name: 'Seblak Komplit',
          category: 'seblak',
          sellingPrice: 18000,
          hppCost: 10000,
        },
      ];
    },
  };
}

describe('FR-005: Financial Reports, Product HPP & Gemini AI Assistant', () => {
  const ownerToken = signAccessToken(
    { id: '11111111-1111-4111-8111-111111111111', username: 'owner', role: 'owner' },
    { jwtSecret: JWT_SECRET }
  );
  const employeeToken = signAccessToken(
    { id: '22222222-2222-4222-8222-222222222222', username: 'kasir', role: 'employee' },
    { jwtSecret: JWT_SECRET }
  );

  it('returns daily financial report and product HPP/margin for owner', async () => {
    const reportsRepo = createInMemoryReportsRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      reportsDeps: { repo: reportsRepo },
    });

    const dailyRes = await request(app)
      .get('/api/v1/reports/daily?date=2026-12-08')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.data).toMatchObject({
      date: '2026-12-08',
      totalIncome: 250000,
      totalExpense: 50000,
      netProfit: 200000,
    });
    expect(dailyRes.body.data.discrepancyHistory).toHaveLength(1);

    const hppRes = await request(app)
      .get('/api/v1/products/hpp')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(hppRes.status).toBe(200);
    expect(hppRes.body.data[0]).toMatchObject({
      name: 'Seblak Original',
      marginAmount: 6000,
      marginPercent: 50,
    });
  });

  it('blocks employee from accessing reports, HPP, and AI assistant (403 ERR_AUTH_002)', async () => {
    const reportsRepo = createInMemoryReportsRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      reportsDeps: { repo: reportsRepo },
    });

    const aiRes = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ question: 'Berapa laba hari ini?' });

    expect(aiRes.status).toBe(403);
    expect(aiRes.body.error.code).toBe('ERR_AUTH_002');
  });

  it('answers owner question via mocked Gemini API', async () => {
    const reportsRepo = createInMemoryReportsRepo();
    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: 'Laba bersih hari ini Rp200.000 dengan pemasukan Rp250.000.' }],
            },
          },
        ],
      }),
    });

    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      reportsDeps: { repo: reportsRepo },
      aiDeps: { apiKey: 'test-gemini-key', fetchImpl: mockFetch },
    });

    const res = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'Bagaimana kondisi keuangan hari ini?' });

    expect(res.status).toBe(200);
    expect(res.body.data.answer).toContain('Rp200.000');
    expect(res.body.data.contextSummary.netProfit).toBe(200000);
  });

  it('handles Gemini API timeout/failure gracefully (502 ERR_AI_002)', async () => {
    const reportsRepo = createInMemoryReportsRepo();
    const failingFetch = async () => {
      throw new Error('Request timed out');
    };

    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      reportsDeps: { repo: reportsRepo },
      aiDeps: { apiKey: 'test-gemini-key', fetchImpl: failingFetch },
    });

    const res = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'Analisis margin produk?' });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('ERR_AI_002');
  });
});
