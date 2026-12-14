import { transactionsRepository } from './transactions.repository.js';

export async function listTransactions(filters = {}, repo = transactionsRepository) {
  return repo.listTransactions(filters);
}

export async function createSale(payload, user, repo = transactionsRepository) {
  return repo.createSale(payload, user.id);
}

export async function completeSale(id, payload, user, repo = transactionsRepository) {
  return repo.completeSale(id, payload, user.id);
}

export async function cancelTransaction(id, user, repo = transactionsRepository) {
  return repo.cancelDraft(id, user.id);
}

export async function recordExpense(payload, user, repo = transactionsRepository) {
  return repo.createExpense(payload, user.id);
}
