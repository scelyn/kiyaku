import { AppError } from '../../shared/errors.js';

export function createAiControllers(deps = {}) {
  return {
    async ask(req, res, next) {
      try {
        const assistantUrl = (deps.assistantUrl ?? process.env.FASTAPI_CHAT_URL)?.trim();
        if (!assistantUrl) throw new Error('assistant URL missing');

        const response = await (deps.fastApiFetch ?? fetch)(assistantUrl, {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            Authorization: req.get('Authorization'),
          },
          body: JSON.stringify({ question: req.body.question, source: 'express' }),
          signal: AbortSignal.timeout(14000),
        });
        if (!response.ok) throw new Error('assistant unavailable');
        const result = await response.json();
        if (typeof result?.answer !== 'string' ||
            !['answered', 'out_of_scope', 'needs_clarification', 'no_data'].includes(result.status) ||
            (['answered', 'no_data'].includes(result.status) && result.source !== 'express')) {
          throw new Error('invalid assistant response');
        }
        res.status(200).json({ success: true, data: result });
      } catch {
        next(new AppError(503, 'ERR_AI_002', 'Asisten sedang tidak tersedia. Coba lagi sebentar.'));
      }
    },
  };
}
