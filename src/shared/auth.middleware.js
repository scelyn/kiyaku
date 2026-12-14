import jwt from 'jsonwebtoken';
import { env } from './env.js';
import { ForbiddenError, UnauthorizedError } from './errors.js';
import { logger } from './logger.js';

const DEV_FALLBACK_SECRET = 'dev-only-insecure-secret-change-in-env';

/**
 * Resolve JWT secret from explicit override or validated environment.
 * @param {string} [overrideSecret]
 */
export function resolveJwtSecret(overrideSecret) {
  if (overrideSecret) return overrideSecret;
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production');
  }
  logger.warn('JWT_SECRET is not set; using development fallback secret');
  return DEV_FALLBACK_SECRET;
}

/**
 * Sign a JWT access token for an authenticated user.
 * @param {{ id: string, username: string, role: string }} user
 * @param {{ jwtSecret?: string, expiresIn?: string }} [options]
 */
export function signAccessToken(user, options = {}) {
  const secret = resolveJwtSecret(options.jwtSecret);
  const expiresIn = options.expiresIn || env.JWT_EXPIRES_IN;
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    secret,
    { expiresIn }
  );
}

/**
 * Express middleware verifying Bearer JWT and populating req.user.
 * @param {{ jwtSecret?: string }} [options]
 */
export function createAuthenticateMiddleware(options = {}) {
  return (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new UnauthorizedError('Missing or invalid Bearer token'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new UnauthorizedError('Missing or invalid Bearer token'));
    }

    try {
      const secret = resolveJwtSecret(options.jwtSecret);
      const payload = jwt.verify(token, secret);
      req.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: payload.role,
      };
      return next();
    } catch {
      return next(new UnauthorizedError('Invalid or expired token'));
    }
  };
}

/**
 * Restrict route access to specific user roles.
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('You do not have permission to access this resource'));
    }
    return next();
  };
}
