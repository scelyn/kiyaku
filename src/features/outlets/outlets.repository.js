import { query } from '../../shared/db.js';

export const outletsRepository = {
  async list() {
    const { rows } = await query(
      `SELECT id, code, name, outlet_type AS "outletType", address, is_active AS "isActive",
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM outlets
       ORDER BY id ASC`
    );
    return rows;
  },

  async create({ code, name, outletType, address }) {
    const { rows } = await query(
      `INSERT INTO outlets (code, name, outlet_type, address)
       VALUES ($1, $2, $3, $4)
       RETURNING id, code, name, outlet_type AS "outletType", address, is_active AS "isActive",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [code.toUpperCase(), name, outletType, address ?? null]
    );
    return rows[0];
  },

  async update(id, fields) {
    const { rows } = await query(
      `UPDATE outlets
       SET name = COALESCE($2, name),
           outlet_type = COALESCE($3, outlet_type),
           address = COALESCE($4, address),
           is_active = COALESCE($5, is_active)
       WHERE id = $1
       RETURNING id, code, name, outlet_type AS "outletType", address, is_active AS "isActive",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [
        id,
        fields.name ?? null,
        fields.outletType ?? null,
        fields.address === undefined ? null : fields.address,
        fields.isActive ?? null,
      ]
    );
    return rows[0] || null;
  },
};
