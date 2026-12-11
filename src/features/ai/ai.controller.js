import { askFinancialAssistant } from './ai.service.js';

export function createAiControllers(deps = {}) {
  return {
    async ask(req, res, next) {
      try {
        const result = await askFinancialAssistant(req.body.question, deps);
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        next(err);
      }
    },
  };
}
