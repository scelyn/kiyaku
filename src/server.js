import { createApp } from './app.js';
import { pool } from './shared/db.js';
import { env } from './shared/env.js';
import { logger } from './shared/logger.js';

const app = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info({ host: env.HOST, port: env.PORT }, 'Kiyaku-be server started');
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down server gracefully');
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
