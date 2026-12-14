import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import routes from './routes/routes.js';
import { createAccountsRouter } from './features/accounts/accounts.routes.js';
import { createAiRouter } from './features/ai/ai.routes.js';
import { createAuthRouter } from './features/auth/auth.routes.js';
import { createCatalogRouter } from './features/catalog/catalog.routes.js';
import { createOutletsRouter } from './features/outlets/outlets.routes.js';
import { createProductsRouter, createReportsRouter } from './features/reports/reports.routes.js';
import { createUsersRouter } from './features/users/users.routes.js';
import {
  createExpensesRouter,
  createTransactionsRouter,
} from './features/transactions/transactions.routes.js';
import { checkDbConnection } from './shared/db.js';
import { AppError } from './shared/errors.js';
import { logger } from './shared/logger.js';

/**
 * Create and configure the Express application for kiyaku_db without binding a port.
 */
export function createApp({
  checkDb = checkDbConnection,
  authDeps = {},
  outletsDeps = {},
  accountsDeps = {},
  catalogDeps = {},
  transactionsDeps = {},
  reportsDeps = {},
  usersDeps = {},
  aiDeps = {},
} = {}) {
  const app = express();

  app.use(cors({ origin: '*' }));
  app.use(express.json({ limit: '5mb' }));

  app.use((req, res, next) => {
    const reqId = req.headers['x-request-id'] || crypto.randomUUID();
    const start = process.hrtime.bigint();
    req.reqId = reqId;
    res.setHeader('x-request-id', reqId);

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      logger.info({
        reqId,
        userId: req.user?.id ?? null,
        action: `${req.method} ${req.originalUrl}`,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      });
    });

    next();
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ success: true, data: { status: 'ok' } });
  });

  app.get('/readyz', async (_req, res) => {
    try {
      await checkDb();
      res.status(200).json({ success: true, data: { status: 'ready', database: 'connected' } });
    } catch (error) {
      logger.error({ err: error }, 'Readiness probe failed');
      res.status(503).json({
        success: false,
        error: { code: 'ERR_SYS_001', message: 'Database is not ready' },
      });
    }
  });

  app.use('/api/v1/auth', createAuthRouter(authDeps));
  app.use('/api/v1/users', createUsersRouter({ jwtSecret: authDeps.jwtSecret, ...usersDeps }));
  app.use('/api/v1/outlets', createOutletsRouter({ jwtSecret: authDeps.jwtSecret, ...outletsDeps }));
  app.use('/api/v1/accounts', createAccountsRouter({ jwtSecret: authDeps.jwtSecret, ...accountsDeps }));
  app.use('/api/v1/catalog', createCatalogRouter({ jwtSecret: authDeps.jwtSecret, ...catalogDeps }));
  app.use('/api/v1/transactions', createTransactionsRouter({ jwtSecret: authDeps.jwtSecret, ...transactionsDeps }));
  app.use('/api/v1/expenses', createExpensesRouter({ jwtSecret: authDeps.jwtSecret, ...transactionsDeps }));
  app.use('/api/v1/reports', createReportsRouter({ jwtSecret: authDeps.jwtSecret, ...reportsDeps }));
  app.use('/api/v1/products', createProductsRouter({ jwtSecret: authDeps.jwtSecret, ...reportsDeps }));
  app.use('/api/v1/ai', createAiRouter({ jwtSecret: authDeps.jwtSecret, reportsRepo: reportsDeps.repo, ...aiDeps }));

  app.use('/', routes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ERR_NOT_FOUND_001', message: 'Route not found' },
    });
  });

  app.use((err, req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: { code: err.code, message: err.message },
      });
    }

    logger.error({ reqId: req.reqId, err }, 'Unhandled application error');
    const status = err.statusCode || 500;
    const code = err.code || 'ERR_SYS_001';
    const message = status >= 500 ? 'Internal server error' : err.message;

    return res.status(status).json({
      success: false,
      error: { code, message },
    });
  });

  return app;
}
