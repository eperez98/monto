import { assertCan } from '../../domain/permissions';
import { addDays, fromISO, today, toISO } from '../../lib/dates';
import { tr } from '../../lib/i18n';
import { nowISO, type Engine } from '../engine';
import type { Account, Actor, Transaction } from '../types';
import { getProfile, getSetting, setSetting } from './core';
import { adjustAccountBalance, countTransactions, getAccount, isLiability, listTransactions } from './finance';

interface Adjustment {
  appliedAt: string;
  memberId: string;
  before: number;
  after: number;
}

interface Review {
  statementBalance: number;
  montoBalance: number;
  confirmed: string[];
  adjustments: Adjustment[];
}

function reviewAccount(e: Engine, actor: Actor, id: string) {
  assertCan(actor.role, 'view');
  const profile = getProfile(e);
  const account = getAccount(e, id);
  if (!account || (profile.mode === 'family' && account.ownerMemberId && account.ownerMemberId !== actor.id)) {
    throw new Error(tr('Cuenta no encontrada'));
  }
  return { account, individual: profile.mode === 'individual' };
}

const reviewKey = (account: Account) => `reconciliation:${account.id}:${account.currency}`;
const reviewsFor = (e: Engine, account: Account) => getSetting<Record<string, Review>>(e, reviewKey(account), {});

export function reconciliationDates(e: Engine, actor: Actor, id: string): string[] {
  const { account } = reviewAccount(e, actor, id);
  return Object.keys(reviewsFor(e, account)).sort().reverse();
}

export function validReconciliationCutoff(cutoff: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(cutoff) && cutoff <= today() && toISO(fromISO(cutoff)) === cutoff;
}

// Match the account ledger, including credits from incoming transfers and card payments.
function effectOnAccount(tx: Transaction, id: string): number {
  const incoming = tx.toAccountId === id && (tx.type === 'transfer' || tx.type === 'card_payment') ? tx.amount : 0;
  if (tx.accountId !== id) return incoming;
  const credit = tx.type === 'income' || tx.type === 'refund' || tx.type === 'loan_disbursement';
  return incoming + (credit ? tx.amount : -tx.amount);
}

function readCutoff(e: Engine, actor: Actor, id: string, cutoff: string) {
  if (!validReconciliationCutoff(cutoff)) throw new Error(tr('Fecha no válida'));
  const { account, individual } = reviewAccount(e, actor, id);
  const reviews = reviewsFor(e, account);
  const review = reviews[cutoff];
  const confirmed = new Set(review?.confirmed);
  const movements = [];
  const hiddenConfirmations: string[] = [];
  let hasHiddenMovements = false;
  let balance = account.initialBalance;
  for (const tx of listTransactions(e, { accountId: id, to: cutoff, limit: -1 })) {
    const delta = effectOnAccount(tx, id);
    if (delta === 0) continue;
    balance += delta;
    const reference = JSON.stringify([tx.id, tx.updatedAt, tx.date, tx.type, tx.description, delta]);
    if (!individual && tx.scope !== 'family' && tx.memberId !== actor.id) {
      hasHiddenMovements = true;
      if (confirmed.has(reference)) hiddenConfirmations.push(reference);
    } else {
      movements.push({ id: tx.id, date: tx.date, type: tx.type, description: tx.description, delta, reference, confirmed: confirmed.has(reference) });
    }
  }
  const hasFutureMovements = cutoff === today() && countTransactions(e, { accountId: id, from: addDays(cutoff, 1) }) > 0;
  return { account, balance, movements, hasHiddenMovements, hasFutureMovements, review, reviews, hiddenConfirmations };
}

export function getReconciliation(e: Engine, actor: Actor, id: string, cutoff: string) {
  const { balance, movements, hasHiddenMovements, hasFutureMovements, review } = readCutoff(e, actor, id, cutoff);
  return {
    balance, movements, hasHiddenMovements, hasFutureMovements,
    savedStatement: review?.statementBalance ?? null,
    savedBalance: review?.montoBalance ?? null,
    lastAdjustment: review?.adjustments.at(-1) ?? null,
  };
}

interface ReviewInput {
  cutoff: string;
  statementBalance: number;
  confirmed: string[];
  currency: Account['currency'];
  adjustment?: { expectedBalance: number; expectedType: Account['type'] };
}

export function saveReconciliation(e: Engine, actor: Actor, id: string, input: ReviewInput) {
  assertCan(actor.role, 'account.manage');
  if (!Number.isSafeInteger(input.statementBalance)) throw new Error(tr('Saldo no válido'));

  e.transaction(() => {
    const { account, balance, movements, hasHiddenMovements, hasFutureMovements, review, reviews, hiddenConfirmations } =
      readCutoff(e, actor, id, input.cutoff);
    const signedDelta = input.statementBalance - balance;
    if (input.currency !== account.currency || !Number.isSafeInteger(balance) || !Number.isSafeInteger(signedDelta)) {
      throw new Error(tr('El saldo o la moneda de la cuenta cambió. Revisa la comparación.'));
    }
    const available = new Set(movements.map((movement) => movement.reference));
    if (input.confirmed.some((reference) => !available.has(reference))) {
      throw new Error(tr('Algunos movimientos cambiaron. Revisa las confirmaciones.'));
    }

    const adjustments = [...(review?.adjustments ?? [])];
    let montoBalance = balance;
    if (input.adjustment) {
      if (input.cutoff !== today() || account.archived || hasHiddenMovements || hasFutureMovements) {
        throw new Error(tr('El ajuste requiere el corte de hoy, una cuenta activa y todos sus movimientos visibles y sin fechas futuras.'));
      }
      if (input.adjustment.expectedBalance !== balance || input.adjustment.expectedType !== account.type || balance !== account.balance) {
        throw new Error(tr('El saldo o la moneda de la cuenta cambió. Revisa la comparación.'));
      }
      if (signedDelta !== 0) {
        const displayedDelta = isLiability(account) ? -signedDelta : signedDelta;
        if (!Number.isSafeInteger(account.initialBalance + signedDelta)) throw new Error(tr('Saldo no válido'));
        montoBalance = adjustAccountBalance(e, actor, id, displayedDelta > 0 ? 'add' : 'subtract', Math.abs(displayedDelta)).balance;
        adjustments.push({ appliedAt: nowISO(), memberId: actor.id, before: balance, after: montoBalance });
      }
    }

    reviews[input.cutoff] = {
      statementBalance: input.statementBalance,
      montoBalance,
      confirmed: [...new Set([...input.confirmed, ...hiddenConfirmations])],
      adjustments,
    };
    setSetting(e, reviewKey(account), reviews);
  });
}
