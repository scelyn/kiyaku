import bcrypt from 'bcryptjs';
import { signAccessToken } from '../../shared/auth.middleware.js';
import { query } from '../../shared/db.js';
import { UnauthorizedError } from '../../shared/errors.js';

/**
 * Default PostgreSQL lookup against kiyaku_db users + roles + user_outlets.
 * @param {string} email
 */
async function defaultFindUserByEmail(email) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.password_hash AS "passwordHash", u.is_active AS "isActive",
            r.code AS "roleCode", r.name AS "roleName"
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE LOWER(u.email) = LOWER($1)
     LIMIT 1`,
    [email]
  );
  const user = rows[0];
  if (!user) return null;

  const { rows: outlets } = await query(
    `SELECT o.id, o.code, o.name, o.outlet_type AS "outletType"
     FROM user_outlets uo
     JOIN outlets o ON o.id = uo.outlet_id
     WHERE uo.user_id = $1 AND o.is_active = true
     ORDER BY o.id ASC`,
    [user.id]
  );

  return { ...user, outlets };
}

/**
 * Authenticate a user by email and password against kiyaku_db and return a signed JWT.
 */
export async function loginUser({ email, password }, deps = {}) {
  const findUser = deps.findUserByEmail || defaultFindUserByEmail;
  const user = await findUser(email);

  if (!user || user.isActive === false) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = signAccessToken(
    { id: user.id, email: user.email, name: user.name, role: user.roleCode },
    { jwtSecret: deps.jwtSecret }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      roleCode: user.roleCode,
      roleName: user.roleName,
      outlets: user.outlets || [],
    },
  };
}
