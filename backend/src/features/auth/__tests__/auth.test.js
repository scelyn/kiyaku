import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';

async function buildTestApp() {
  const ownerHash = await bcrypt.hash('owner-pass-123', 10);
  const employeeHash = await bcrypt.hash('kasir-pass-123', 10);

  const users = new Map([
    ['owner', { id: '11111111-1111-4111-8111-111111111111', username: 'owner', passwordHash: ownerHash, role: 'owner' }],
    ['kasir', { id: '22222222-2222-4222-8222-222222222222', username: 'kasir', passwordHash: employeeHash, role: 'employee' }],
  ]);

  return createApp({
    checkDb: async () => {},
    authDeps: {
      findUserByUsername: async (username) => users.get(username) ?? null,
      jwtSecret: 'test-jwt-secret-minimum-16-chars',
    },
  });
}

describe('FR-001: Authentication & RBAC', () => {
  it('logs in owner with valid credentials and returns JWT', async () => {
    const app = await buildTestApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'owner', password: 'owner-pass-123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      username: 'owner',
      role: 'owner',
    });
  });

  it('rejects login with invalid password (401 ERR_AUTH_001)', async () => {
    const app = await buildTestApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'owner', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'ERR_AUTH_001',
        message: 'Invalid username or password',
      },
    });
  });

  it('rejects login payload with unknown keys via Zod strict (400 ERR_VAL_001)', async () => {
    const app = await buildTestApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'owner', password: 'owner-pass-123', extraField: 'hack' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ERR_VAL_001');
  });

  it('rejects protected endpoints without Bearer token (401 ERR_AUTH_001)', async () => {
    const app = await buildTestApp();
    const res = await request(app).get('/api/v1/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ERR_AUTH_001');
  });

  it('blocks employee from owner-only endpoints: reports, HPP, and delete transaction (403 ERR_AUTH_002)', async () => {
    const app = await buildTestApp();
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'kasir', password: 'kasir-pass-123' });

    const employeeToken = loginRes.body.data.token;

    const reportRes = await request(app)
      .get('/api/v1/reports/daily')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(reportRes.status).toBe(403);
    expect(reportRes.body.error.code).toBe('ERR_AUTH_002');

    const hppRes = await request(app)
      .get('/api/v1/products/hpp')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(hppRes.status).toBe(403);
    expect(hppRes.body.error.code).toBe('ERR_AUTH_002');

    const deleteTxRes = await request(app)
      .delete('/api/v1/transactions/33333333-3333-4333-8333-333333333333')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(deleteTxRes.status).toBe(403);
    expect(deleteTxRes.body.error.code).toBe('ERR_AUTH_002');
  });

  it('allows employee to access /api/v1/auth/me', async () => {
    const app = await buildTestApp();
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'kasir', password: 'kasir-pass-123' });

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        id: '22222222-2222-4222-8222-222222222222',
        username: 'kasir',
        role: 'employee',
      },
    });
  });
});
