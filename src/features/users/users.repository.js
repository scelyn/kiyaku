import bcrypt from 'bcryptjs';
import { pool, query } from '../../shared/db.js';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors.js';

export const usersRepository = {
  async list() {
    const { rows: users } = await query(
      `SELECT u.id, u.name, u.email, u.is_active AS "isActive",
              r.code AS "roleCode", r.name AS "roleName",
              u.created_at AS "createdAt", u.updated_at AS "updatedAt"
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.id ASC`
    );

    const { rows: assignments } = await query(
      `SELECT uo.user_id AS "userId", o.id AS "outletId", o.name AS "outletName"
       FROM user_outlets uo
       JOIN outlets o ON o.id = uo.outlet_id
       ORDER BY o.id ASC`
    );

    return users.map((u) => ({
      ...u,
      outlets: assignments.filter((a) => a.userId === u.id).map((a) => ({ id: a.outletId, name: a.outletName })),
    }));
  },

  async create(payload) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: roleRows } = await client.query(`SELECT id, code, name FROM roles WHERE code = $1`, [
        payload.roleCode,
      ]);
      const role = roleRows[0];
      if (!role) throw new ValidationError(`Invalid roleCode: ${payload.roleCode}`);

      const { rows: dup } = await client.query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [
        payload.email,
      ]);
      if (dup[0]) throw new ConflictError('Email is already registered');

      const passwordHash = await bcrypt.hash(payload.password, 10);
      const { rows: userRows } = await client.query(
        `INSERT INTO users (role_id, name, email, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, is_active AS "isActive", created_at AS "createdAt"`,
        [role.id, payload.name, payload.email.toLowerCase(), passwordHash]
      );
      const created = userRows[0];

      for (const outletId of payload.outletIds) {
        await client.query(
          `INSERT INTO user_outlets (user_id, outlet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [created.id, outletId]
        );
      }

      await client.query('COMMIT');
      return { ...created, roleCode: role.code, roleName: role.name };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async update(id, payload) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      let roleId = null;
      if (payload.roleCode) {
        const { rows: roleRows } = await client.query(`SELECT id FROM roles WHERE code = $1`, [
          payload.roleCode,
        ]);
        if (!roleRows[0]) throw new ValidationError(`Invalid roleCode: ${payload.roleCode}`);
        roleId = roleRows[0].id;
      }

      const { rows: updatedRows } = await client.query(
        `UPDATE users
         SET name = COALESCE($2, name),
             role_id = COALESCE($3, role_id),
             is_active = COALESCE($4, is_active)
         WHERE id = $1
         RETURNING id, name, email, is_active AS "isActive"`,
        [id, payload.name ?? null, roleId, payload.isActive ?? null]
      );
      const updated = updatedRows[0];
      if (!updated) throw new NotFoundError('User not found');

      if (payload.outletIds) {
        await client.query(`DELETE FROM user_outlets WHERE user_id = $1`, [id]);
        for (const outletId of payload.outletIds) {
          await client.query(
            `INSERT INTO user_outlets (user_id, outlet_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [id, outletId]
          );
        }
      }

      await client.query('COMMIT');
      return updated;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
};
