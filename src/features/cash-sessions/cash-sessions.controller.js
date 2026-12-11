import {
  closeCashSession,
  getCurrentCashSession,
  openCashSession,
} from './cash-sessions.service.js';

export function createCashSessionsControllers(repo) {
  return {
    async open(req, res, next) {
      try {
        const session = await openCashSession(req.body, req.user, repo);
        res.status(201).json({ success: true, data: session });
      } catch (err) {
        next(err);
      }
    },

    async close(req, res, next) {
      try {
        const result = await closeCashSession(req.body, repo);
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },

    async current(_req, res, next) {
      try {
        const session = await getCurrentCashSession(repo);
        res.status(200).json({ success: true, data: session });
      } catch (err) {
        next(err);
      }
    },
  };
}
