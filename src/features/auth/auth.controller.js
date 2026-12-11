import { loginUser } from './auth.service.js';

/**
 * Create Express controllers for authentication endpoints.
 * @param {{ findUserByUsername?: Function, jwtSecret?: string }} [deps]
 */
export function createAuthControllers(deps = {}) {
  return {
    async login(req, res, next) {
      try {
        const result = await loginUser(req.body, deps);
        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (err) {
        next(err);
      }
    },

    me(req, res) {
      res.status(200).json({
        success: true,
        data: req.user,
      });
    },
  };
}
