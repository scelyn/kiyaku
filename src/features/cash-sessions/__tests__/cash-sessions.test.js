import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { signAccessToken } from '../../../shared/auth.middleware.js';

const JWT_SECRET = 'test-jwt-secret-minimum-16-chars';

function createInMemoryCashSessionsRepo() {
  const sessions = [];
  let summaryData = {
    cashIncome: 0,
    cashExpense: 0,
    qrisIncome: 0,
    qrisExpense: 0,
    unpaidNotes: [],
  };
  let counter = 1;

  return {
    setSummaryData(data) {
      summaryData = data;
    },
    async getOpenCashSession() {
      return sessions.find((s) => s.status === 'open') ?? null;
    },
    async getLastClosedCashSession() {
      const closed = sessions.filter((s) => s.status === 'closed');
      return closed[closed.length - 1] ?? null;
    },
    async createOpenSession({ openedBy, openingCash }) {
      const session = {
        id: `90000000-0000-4000-8000-00000000000${counter++}`,
        openedBy,
        openingCash,
        status: 'open',
      };
      sessions.push(session);
      return session;
    },
    async getSessionSummaryData() {
      return summaryData;
    },
    async closeSession(sessionId, { actualCash, actualQris, cashDiscrepancy, qrisDiscrepancy }) {
      const session = sessions.find((s) => s.id === sessionId);
      session.actualCash = actualCash;
      session.actualQris = actualQris;
      session.cashDiscrepancy = cashDiscrepancy;
      session.qrisDiscrepancy = qrisDiscrepancy;
      session.status = 'closed';
      return session;
    },
  };
}

describe('FR-004: Opening Cash & Daily Closing Reconciliation', () => {
  const ownerToken = signAccessToken(
    { id: '11111111-1111-4111-8111-111111111111', username: 'owner', role: 'owner' },
    { jwtSecret: JWT_SECRET }
  );
  const employeeToken = signAccessToken(
    { id: '22222222-2222-4222-8222-222222222222', username: 'kasir', role: 'employee' },
    { jwtSecret: JWT_SECRET }
  );

  it('opens a cash session, reconciles cash/QRIS discrepancies with unpaid warning, and supports carry-over', async () => {
    const repo = createInMemoryCashSessionsRepo();
    repo.setSummaryData({
      cashIncome: 150000,
      cashExpense: 30000,
      qrisIncome: 80000,
      qrisExpense: 0,
      unpaidNotes: [{ id: 'note-1', customerName: 'Andi', totalAmount: 18000 }],
    });

    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      cashSessionsDeps: { repo },
    });

    const openRes = await request(app)
      .post('/api/v1/cash-sessions/open')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ openingCash: 100000 });

    expect(openRes.status).toBe(201);
    expect(openRes.body.data.openingCash).toBe(100000);

    // Expected cash = 100000 + 150000 - 30000 = 220000
    // Expected QRIS = 80000
    const closeRes = await request(app)
      .post('/api/v1/cash-sessions/close')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ actualCash: 215000, actualQris: 80000 });

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.reconciliation).toMatchObject({
      expectedCash: 220000,
      actualCash: 215000,
      cashDiscrepancy: -5000,
      expectedQris: 80000,
      actualQris: 80000,
      qrisDiscrepancy: 0,
      totalDiscrepancy: -5000,
    });
    expect(closeRes.body.data.warnings.unpaidNotesCount).toBe(1);

    const carryOverRes = await request(app)
      .post('/api/v1/cash-sessions/open')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ useCarryOver: true });

    expect(carryOverRes.status).toBe(201);
    expect(carryOverRes.body.data.openingCash).toBe(215000);
  });

  it('rejects closing when no open cash session exists (400 ERR_VAL_001)', async () => {
    const repo = createInMemoryCashSessionsRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      cashSessionsDeps: { repo },
    });

    const res = await request(app)
      .post('/api/v1/cash-sessions/close')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ actualCash: 100000, actualQris: 0 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ERR_VAL_001');
  });

  it('blocks employee from opening or closing cash sessions (403 ERR_AUTH_002)', async () => {
    const repo = createInMemoryCashSessionsRepo();
    const app = createApp({
      checkDb: async () => {},
      authDeps: { jwtSecret: JWT_SECRET },
      cashSessionsDeps: { repo },
    });

    const res = await request(app)
      .post('/api/v1/cash-sessions/open')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ openingCash: 100000 });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ERR_AUTH_002');
  });
});
