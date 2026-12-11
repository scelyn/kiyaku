import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { parseEnv } from '../env.js';

describe('Environment validation (fail-fast)', () => {
  it('throws when database configuration is missing outside test env', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        PORT: '5700',
      })
    ).toThrow(/DATABASE_URL|PGHOST/);
  });

  it('throws when PORT is invalid', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PORT: 'not-a-port',
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it('accepts valid PG* variables without DATABASE_URL', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      PORT: '5700',
      PGHOST: 'localhost',
      PGUSER: 'postgres',
      PGDATABASE: 'kiyaku_be',
    });

    expect(parsed.PORT).toBe(5700);
    expect(parsed.PGDATABASE).toBe('kiyaku_be');
  });
});

describe('Health & readiness probes', () => {
  it('GET /healthz returns 200 OK with standard envelope', async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get('/healthz');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { status: 'ok' },
    });
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('GET /readyz returns 200 OK when database connection succeeds', async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get('/readyz');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { status: 'ready', database: 'connected' },
    });
  });

  it('GET /readyz returns 503 when database connection fails', async () => {
    const app = createApp({
      checkDb: async () => {
        throw new Error('connection refused');
      },
    });
    const res = await request(app).get('/readyz');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'ERR_SYS_001',
        message: 'Database is not ready',
      },
    });
  });

  it('returns 404 envelope for unknown routes', async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get('/unknown-route');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'ERR_NOT_FOUND_001',
        message: 'Route not found',
      },
    });
  });
});
