import { ConflictError, ValidationError } from '../../shared/errors.js';
import { cashSessionsRepository } from './cash-sessions.repository.js';

export async function openCashSession(payload, user, repo = cashSessionsRepository) {
  const existingOpen = await repo.getOpenCashSession();
  if (existingOpen) {
    throw new ConflictError('A cash session is already open');
  }

  let openingCash = payload.openingCash;
  if (openingCash === undefined) {
    if (!payload.useCarryOver) {
      throw new ValidationError('openingCash is required when useCarryOver is false');
    }
    const lastClosed = await repo.getLastClosedCashSession();
    openingCash = lastClosed?.actualCash ?? 0;
  }

  return repo.createOpenSession({
    openedBy: user.id,
    openingCash,
  });
}

export async function closeCashSession(payload, repo = cashSessionsRepository) {
  const openSession = await repo.getOpenCashSession();
  if (!openSession) {
    throw new ValidationError('No open cash session found to close');
  }

  const summary = await repo.getSessionSummaryData(openSession.id);

  const expectedCash = openSession.openingCash + summary.cashIncome - summary.cashExpense;
  const expectedQris = summary.qrisIncome - summary.qrisExpense;
  const cashDiscrepancy = payload.actualCash - expectedCash;
  const qrisDiscrepancy = payload.actualQris - expectedQris;
  const totalDiscrepancy = cashDiscrepancy + qrisDiscrepancy;

  const closedSession = await repo.closeSession(openSession.id, {
    actualCash: payload.actualCash,
    actualQris: payload.actualQris,
    cashDiscrepancy,
    qrisDiscrepancy,
  });

  return {
    session: closedSession,
    reconciliation: {
      openingCash: openSession.openingCash,
      cashIncome: summary.cashIncome,
      cashExpense: summary.cashExpense,
      expectedCash,
      actualCash: payload.actualCash,
      cashDiscrepancy,
      qrisIncome: summary.qrisIncome,
      qrisExpense: summary.qrisExpense,
      expectedQris,
      actualQris: payload.actualQris,
      qrisDiscrepancy,
      totalDiscrepancy,
    },
    warnings: {
      unpaidNotesCount: summary.unpaidNotes.length,
      unpaidNotes: summary.unpaidNotes,
    },
  };
}

export async function getCurrentCashSession(repo = cashSessionsRepository) {
  return repo.getOpenCashSession();
}
