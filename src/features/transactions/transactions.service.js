import { ConflictError, NotFoundError } from '../../shared/errors.js';
import { transactionsRepository } from './transactions.repository.js';

export async function recordExpense(payload, repo = transactionsRepository) {
  const openSession = await repo.getOpenCashSession();
  if (!openSession) {
    throw new ConflictError('No open cash session found. Owner must open a cash session first.');
  }

  return repo.createExpense({
    cashSessionId: openSession.id,
    paymentMethod: payload.paymentMethod,
    amount: payload.amount,
    description: payload.description,
  });
}

export async function removeTransaction(id, repo = transactionsRepository) {
  const deleted = await repo.deleteTransactionById(id);
  if (!deleted) {
    throw new NotFoundError('Transaction not found');
  }
  return { deletedId: id };
}
