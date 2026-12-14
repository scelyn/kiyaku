import { pool, query } from '../../shared/db.js';
import { ValidationError } from '../../shared/errors.js';

export const accountsRepository = {
  async listBalances() {
    const { rows } = await query(
      `SELECT v.account_id AS id, v.account_code AS code, v.account_name AS name,
              v.account_type AS "accountType", v.current_balance::float8 AS "currentBalance",
              a.opening_balance::float8 AS "openingBalance", a.is_active AS "isActive"
       FROM v_account_balances v
       JOIN accounts a ON a.id = v.account_id
       ORDER BY v.account_id ASC`
    );
    return rows;
  },

  async listMutations(limit = 50) {
    const { rows } = await query(
      `SELECT atx.id, atx.transaction_id AS "transactionId", t.transaction_number AS "transactionNumber",
              tt.code AS "typeCode", tt.name AS "typeName", atx.account_id AS "accountId",
              a.code AS "accountCode", a.name AS "accountName", atx.movement_type AS "movementType",
              atx.amount::float8 AS amount, t.notes, t.transaction_date AS "transactionDate",
              atx.created_at AS "createdAt"
       FROM account_transactions atx
       JOIN transactions t ON t.id = atx.transaction_id
       JOIN transaction_types tt ON tt.id = t.transaction_type_id
       JOIN accounts a ON a.id = atx.account_id
       ORDER BY atx.created_at DESC
       LIMIT $1`,
      [limit]
    );
    return rows;
  },

  async createMutation(payload, userId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: typeRows } = await client.query(
        `SELECT id, code FROM transaction_types WHERE code = $1 AND is_active = true`,
        [payload.typeCode]
      );
      const txType = typeRows[0];
      if (!txType) throw new ValidationError(`Unsupported transaction type: ${payload.typeCode}`);

      const isTransfer = ['ACCOUNT_TRANSFER', 'SAVING', 'INVESTMENT'].includes(payload.typeCode);
      const fundingSource = isTransfer ? 'INTERNAL' : 'EXTERNAL';
      const txNumber = `MUT-${Date.now()}`;

      let sourceId = payload.sourceAccountId ?? null;
      let destId = payload.destinationAccountId ?? null;
      if (isTransfer && (!sourceId || !destId || sourceId === destId)) {
        throw new ValidationError('Transfer requires distinct sourceAccountId and destinationAccountId');
      }
      if (!isTransfer && !destId && !sourceId) {
        throw new ValidationError('destinationAccountId or sourceAccountId is required');
      }

      const { rows: txRows } = await client.query(
        `INSERT INTO transactions (
           transaction_number, transaction_type_id, source_account_id, destination_account_id,
           funding_source, funding_source_label, status, gross_amount, platform_fee, net_amount,
           transaction_date, notes, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'DRAFT', $7, 0, $7, CURRENT_DATE, $8, $9)
         RETURNING id, transaction_number AS "transactionNumber"`,
        [
          txNumber,
          txType.id,
          sourceId,
          destId,
          fundingSource,
          payload.fundingSourceLabel ?? null,
          payload.amount,
          payload.notes ?? null,
          userId,
        ]
      );
      const tx = txRows[0];

      if (isTransfer) {
        await client.query(
          `INSERT INTO account_transactions (transaction_id, account_id, movement_type, amount, created_by)
           VALUES ($1, $2, 'OUT', $3, $4), ($1, $5, 'IN', $3, $4)`,
          [tx.id, sourceId, payload.amount, userId, destId]
        );
      } else {
        const movement = payload.direction || (sourceId && !destId ? 'OUT' : 'IN');
        const targetAccountId = destId || sourceId;
        await client.query(
          `INSERT INTO account_transactions (transaction_id, account_id, movement_type, amount, created_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [tx.id, targetAccountId, movement, payload.amount, userId]
        );
      }

      await client.query(`UPDATE transactions SET status = 'COMPLETED', updated_by = $2 WHERE id = $1`, [
        tx.id,
        userId,
      ]);

      await client.query('COMMIT');
      return { id: tx.id, transactionNumber: tx.transactionNumber, status: 'COMPLETED', amount: payload.amount };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
};
