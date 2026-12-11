import bcrypt from 'bcryptjs';
import { query } from '../../shared/db.js';
import { UnauthorizedError } from '../../shared/errors.js';
import { signAccessToken } from '../../shared/auth.middleware.js';

/**
 * Look up a user record by username from PostgreSQL.
 * @param {string} username
 */
export async function defaultFindUserByUsername(username) {
  const { rows } = await query(
    'SELECT id, username, password_hash AS "passwordHash", role FROM users WHERE username = $1 LIMIT 1',
    [username]
  );
  return rows[0] ?? null;
}

/**
 * Authenticate a user by username & password and return a JWT token.
 * @param {{ username: string, password: string }} credentials
 * @param {{ findUserByUsername?: typeof defaultFindUserByUsername, jwtSecret?: string }} [deps]
 */
export async function loginUser(credentials, deps = {}) {
  const findUser = deps.findUserByUsername || defaultFindUserByUsername;
  const user = await findUser(credentials.username);

  if (!user) {
    throw new UnauthorizedError('Invalid username or password');
  }

  const isMatch = await bcrypt.compare(credentials.password, user.passwordHash);
  if (!isMatch) {
    throw new UnauthorizedError('Invalid username or password');
  }

  const safeUser = {
    id: user.id,
    username: user.username,
    role: user.role,
  };

  const token = signAccessToken(safeUser, { jwtSecret: deps.jwtSecret });

  return { token, user: safeUser };
}
