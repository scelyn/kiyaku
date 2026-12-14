import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';

const JWT_SECRET = 'test-secret-for-kiyaku-db-123456';

describe('Authentication & RBAC (kiyaku_db)', () => {
  it('logs in ADMIN_PUSAT with valid email & password and returns JWT', async () => {
    const hash = await bcrypt.hash('kiyaku-owner-123', 10);
    const app = createApp({
      authDeps: {
        jwtSecret: JWT_SECRET,
        findUserByEmail: async (email) =>
          email === 'owner@kiyaku.id'
            ? {
                id: 1,
                name: 'Siti Rahmawati',
                email: 'owner@kiyaku.id',
                passwordHash: hash,
                isActive: true,
                roleCode: 'ADMIN_PUSAT',
                roleName: 'Admin Pusat',
                outlets: [{ id: 1, code: 'OUT-01', name: 'Warung Pusat Rumah', outletType: 'CENTRAL' }],
              }
            : null,
      },
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@kiyaku.id', password: 'kiyaku-owner-123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user.roleCode).toBe('ADMIN_PUSAT');
    expect(res.body.data.user.email).toBe('owner@kiyaku.id');
  });

  it('rejects login with invalid password (401)', async () => {
    const hash = await bcrypt.hash('kiyaku-owner-123', 10);
    const app = createApp({
      authDeps: {
        jwtSecret: JWT_SECRET,
        findUserByEmail: async () => ({
          id: 1,
          name: 'Siti Rahmawati',
          email: 'owner@kiyaku.id',
          passwordHash: hash,
          isActive: true,
          roleCode: 'ADMIN_PUSAT',
          roleName: 'Admin Pusat',
        }),
      },
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@kiyaku.id', password: 'wrong' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('ERR_AUTH_001');
  });

  it('rejects unknown fields via Zod strict (400)', async () => {
    const app = createApp({ authDeps: { jwtSecret: JWT_SECRET } });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@kiyaku.id', password: '123', extra: true });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ERR_VAL_001');
  });

  it('blocks KASIR from ADMIN_PUSAT-only endpoints (accounts, reports, HPP, AI) with 403', async () => {
    const hash = await bcrypt.hash('kiyaku-kasir-123', 10);
    const app = createApp({
      authDeps: {
        jwtSecret: JWT_SECRET,
        findUserByEmail: async () => ({
          id: 2,
          name: 'Kasir Kiyaku',
          email: 'kasir@kiyaku.id',
          passwordHash: hash,
          isActive: true,
          roleCode: 'KASIR',
          roleName: 'Kasir',
        }),
      },
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'kasir@kiyaku.id', password: 'kiyaku-kasir-123' });
    const token = loginRes.body.data.token;

    const accountsRes = await request(app)
      .get('/api/v1/accounts')
      .set('Authorization', `Bearer ${token}`);
    expect(accountsRes.status).toBe(403);

    const reportsRes = await request(app)
      .get('/api/v1/reports/daily')
      .set('Authorization', `Bearer ${token}`);
    expect(reportsRes.status).toBe(403);

    const aiRes = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'Omzet hari ini?' });
    expect(aiRes.status).toBe(403);
  });
});
