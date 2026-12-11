import { describe, expect, it, vi } from 'vitest';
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

  it('routes owner questions without a source field through FastAPI', async () => {
    const fastApiFetch = vi.fn(async () => Response.json({
      answer: 'Laba bersih hari ini Rp200.000.',
      source: 'express',
      status: 'answered',
      amounts_idr: { profit_idr: 200000 },
    }));
    const app = createApp({
      authDeps: { jwtSecret: JWT_SECRET },
      aiDeps: { assistantUrl: 'http://127.0.0.1:8010/api/v1/assistant/chat', fastApiFetch },
    });

    const res = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'Laba hari ini?' });

    expect(res.status).toBe(200);
    expect(res.body.data.answer).toContain('Rp200.000');
    expect(res.body.data.amounts_idr.profit_idr).toBe(200000);
    expect(fastApiFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fastApiFetch.mock.calls[0][1].body))
      .toEqual({ question: 'Laba hari ini?', source: 'express' });
  });

  it('requires FastAPI even if the caller omits the source field', async () => {
    const fastApiFetch = vi.fn();
    const app = createApp({
      authDeps: { jwtSecret: JWT_SECRET },
      aiDeps: { assistantUrl: '', fastApiFetch },
    });

    for (const body of [{ question: 'Laba hari ini?' }, { question: 'Laba hari ini?', source: 'express' }]) {
      const res = await request(app)
        .post('/api/v1/ai/ask')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(body);
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('ERR_AI_002');
    }
    expect(fastApiFetch).not.toHaveBeenCalled();
  });

  it('requests Express as the source and discards a sample response from FastAPI', async () => {
    const fastApiFetch = vi.fn(async () =>
      Response.json({ status: 'answered', source: 'sample', answer: 'Rp150.000' })
    );
    const app = createApp({
      authDeps: { jwtSecret: JWT_SECRET },
      aiDeps: {
        assistantUrl: 'http://127.0.0.1:8010/api/v1/assistant/chat',
        fastApiFetch,
      },
    });

    const res = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'Laba hari ini?', source: 'express' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('ERR_AI_002');
    expect(res.text).not.toContain('Rp150.000');
    expect(fastApiFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fastApiFetch.mock.calls[0][1].body))
      .toEqual({ question: 'Laba hari ini?', source: 'express' });
  });

  it('limits valid chat requests per owner using a rolling minute', async () => {
    const fastApiFetch = vi.fn(async () =>
      Response.json({ status: 'answered', source: 'express', answer: 'Laba Rp200.000.' })
    );
    const app = createApp({
      authDeps: { jwtSecret: JWT_SECRET },
      reportsDeps: { repo: createInMemoryReportsRepo() },
      aiDeps: { assistantUrl: 'http://127.0.0.1:8010/api/v1/assistant/chat', fastApiFetch },
    });
    const otherOwner = signAccessToken(
      { id: '33333333-3333-4333-8333-333333333333', username: 'other-owner', role: 'owner' },
      { jwtSecret: JWT_SECRET }
    );
    const sameOwnerNewToken = signAccessToken(
      { id: '11111111-1111-4111-8111-111111111111', username: 'owner', role: 'owner' },
      { jwtSecret: JWT_SECRET, expiresIn: '2h' }
    );
    const ask = (token = ownerToken, question = 'Laba hari ini?') => request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question, source: 'express' });

    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      expect((await ask(ownerToken, '')).status).toBe(400);
      expect((await ask()).status).toBe(200);
      clock.mockReturnValue(start + 1_000);
      const nextNine = await Promise.all(Array.from({ length: 9 }, () => ask()));
      expect(nextNine.map(reply => reply.status)).toEqual(Array(9).fill(200));

      clock.mockReturnValue(start + 59_000);
      const blocked = await ask(sameOwnerNewToken);
      expect(blocked.status).toBe(429);
      expect(blocked.headers['retry-after']).toBe('1');
      expect(blocked.body.error).toMatchObject({ code: 'ERR_AI_RATE_LIMIT', message: expect.stringContaining('1 detik') });
      expect(fastApiFetch).toHaveBeenCalledTimes(10);

      expect((await ask(otherOwner)).status).toBe(200);
      const report = await request(app).get('/api/v1/reports/daily?date=2026-12-08')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(report.status).toBe(200);
      expect(report.body.data.netProfit).toBe(200000);

      clock.mockReturnValue(start + 60_000);
      expect((await ask()).status).toBe(200);
      expect((await ask()).status).toBe(429);
      expect(fastApiFetch).toHaveBeenCalledTimes(12);
    } finally {
      clock.mockRestore();
    }
  });

  it('handles FastAPI timeout gracefully (503 ERR_AI_002)', async () => {
    const failingFetch = async () => {
      throw new Error('Request timed out');
    };

    const app = createApp({
      authDeps: { jwtSecret: JWT_SECRET },
      aiDeps: { assistantUrl: 'http://127.0.0.1:8010/api/v1/assistant/chat', fastApiFetch: failingFetch },
    });

    const res = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ question: 'Analisis margin produk?' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('ERR_AI_002');
  });
});
