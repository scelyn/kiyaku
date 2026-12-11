import { AppError } from '../../shared/errors.js';

const MAX_REQUESTS = 10;
const WINDOW_MS = 60_000;

/** Limit valid assistant requests per authenticated owner in a rolling window. */
export function createAiRateLimit() {
  const requestsByOwner = new Map();
  let nextCleanup = 0;

  return (req, res, next) => {
    const now = Date.now();
    const cutoff = now - WINDOW_MS;
    if (now >= nextCleanup) {
      for (const [owner, timestamps] of requestsByOwner) {
        if (timestamps.at(-1) <= cutoff) requestsByOwner.delete(owner);
      }
      nextCleanup = now + WINDOW_MS;
    }

    const owner = req.user.id;
    const recent = requestsByOwner.get(owner)?.filter(timestamp => timestamp > cutoff) ?? [];
    if (recent.length >= MAX_REQUESTS) {
      const retryAfter = Math.ceil((recent[0] - cutoff) / 1000);
      res.set('Retry-After', String(retryAfter));
      return next(new AppError(
        429,
        'ERR_AI_RATE_LIMIT',
        `Batas 10 pertanyaan Asisten Usaha dalam 60 detik tercapai. Coba lagi dalam ${retryAfter} detik.`
      ));
    }

    recent.push(now);
    requestsByOwner.set(owner, recent);
    next();
  };
}
