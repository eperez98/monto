import { afterEach, expect, it } from 'vitest';
import { addDays, today } from '../../lib/dates';
import { freshEngine, wasmPath } from '../../test/helpers';
import { Engine } from '../engine';
import type { Account, Actor } from '../types';
import { createMember } from './core';
import { archiveAccount, createAccount, createTransaction, deleteTransaction, getAccount, listTransactions, updateTransaction, type TransactionInput } from './finance';
import { getReconciliation, reconciliationDates, saveReconciliation, validReconciliationCutoff } from './reconciliation';

const opened: Engine[] = [];
afterEach(() => opened.splice(0).forEach((engine) => engine.close()));

async function setup() {
  const { e, actor, adapter } = await freshEngine();
  opened.push(e);
  const bank = createAccount(e, actor, { name: 'Bank', type: 'checking', currency: 'PAB', initialBalance: 10000 });
  const card = createAccount(e, actor, { name: 'Card', type: 'credit_card', currency: 'PAB', initialBalance: -8000 });
  const cutoff = addDays(today(), -1);
  const movement = (input: Partial<TransactionInput> = {}, by = actor) => createTransaction(e, by, {
    accountId: bank.id, description: 'Movement', amount: 1000, type: 'expense', currency: 'PAB', date: cutoff, ...input,
  });
  const review = (account: Account, date = cutoff, by = actor) => getReconciliation(e, by, account.id, date);
  return { e, actor, adapter, bank, card, cutoff, movement, review };
}

it('includes both sides of transfers and card payments through the cutoff, plus other ledger credits and debits', async () => {
  const { bank, card, cutoff, movement, review } = await setup();
  const transfer = movement({ type: 'transfer', toAccountId: card.id, amount: 1500 });
  const payment = movement({ type: 'card_payment', toAccountId: card.id, amount: 2000 });
  movement({ type: 'expense', accountId: card.id, amount: 600 });
  movement({ type: 'refund', accountId: card.id, amount: 200 });
  movement({ type: 'income', amount: 3000 });
  movement({ type: 'loan_disbursement', amount: 500 });
  movement({ type: 'loan_payment', amount: 300 });
  movement({ date: today() });

  expect(review(bank).balance).toBe(9700);
  expect(review(card).balance).toBe(-4900);
  for (const [tx, amount] of [[transfer, 1500], [payment, 2000]] as const) {
    expect(review(bank).movements).toContainEqual(expect.objectContaining({ id: tx.id, delta: -amount }));
    expect(review(card).movements).toContainEqual(expect.objectContaining({ id: tx.id, delta: amount }));
  }
  expect(review(bank, today()).balance).toBe(8700);
  expect(review(bank, addDays(cutoff, -1)).balance).toBe(10000);
  expect(validReconciliationCutoff('2025-02-29')).toBe(false);
  expect(validReconciliationCutoff('2024-02-29')).toBe(true);
  expect(validReconciliationCutoff(addDays(today(), 1))).toBe(false);
});

it('reconciles every eligible movement beyond the transaction list default limit', async () => {
  const { e, bank, cutoff, review } = await setup();
  e.run(`WITH RECURSIVE sequence(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM sequence WHERE n < 1005)
    INSERT INTO transactions (id, type, description, amount, currency, date, account_id, scope, created_at, updated_at)
    SELECT 'test-' || n, 'income', 'Deposit', 1, 'PAB', ?, ?, 'family', ?, ? FROM sequence`, [cutoff, bank.id, cutoff, cutoff]);
  expect(review(bank).movements).toHaveLength(1005);
  expect(review(bank).balance).toBe(11005);
});

it('persists signed statements and confirmations by account and cutoff, and invalidates changed or deleted movements', async () => {
  const { e, actor, adapter, bank, card, cutoff, movement, review } = await setup();
  const tx = movement({ type: 'transfer', toAccountId: card.id, amount: 2000 });
  const reference = review(bank).movements[0].reference;
  const input = { cutoff, currency: bank.currency, statementBalance: -500, confirmed: [reference] };
  saveReconciliation(e, actor, bank.id, input);
  saveReconciliation(e, actor, bank.id, { ...input, cutoff: today(), statementBalance: 500, confirmed: [] });
  saveReconciliation(e, actor, card.id, { ...input, currency: card.currency, statementBalance: -6000, confirmed: [] });
  await e.flush();
  const reopened = await Engine.open(adapter, { wasmUrl: wasmPath });
  opened.push(reopened);

  expect(reconciliationDates(reopened, actor, bank.id)).toEqual([today(), cutoff]);
  expect(getReconciliation(reopened, actor, bank.id, cutoff)).toMatchObject({
    savedStatement: -500, savedBalance: 8000, balance: 8000, movements: [{ id: tx.id, confirmed: true }],
  });
  expect(review(bank, today()).movements[0].confirmed).toBe(false);
  expect(review(card).movements[0].confirmed).toBe(false);
  updateTransaction(e, actor, tx.id, { amount: 2100 });
  expect(review(bank).movements[0].confirmed).toBe(false);
  expect(() => saveReconciliation(e, actor, bank.id, input)).toThrow();
  deleteTransaction(e, actor, tx.id);
  expect(review(bank).movements).toEqual([]);
  expect(review(bank).savedBalance).toBe(8000);
});

it('enforces account visibility and review permissions while keeping private movement details out of shared comparisons', async () => {
  const { e, actor, bank, cutoff, movement, review } = await setup();
  const adultMember = createMember(e, actor, { name: 'Ana', role: 'adult' });
  const adult: Actor = { id: adultMember.id, role: adultMember.role };
  const personal = createAccount(e, adult, {
    name: 'Private', currency: 'PAB', type: 'checking', initialBalance: 0, ownerMemberId: adult.id,
  });
  const privateTx = movement({}, adult);
  const sharedTx = movement({ scope: 'family' }, adult);
  const adultReference = review(bank, cutoff, adult).movements.find((tx) => tx.id === privateTx.id)!.reference;
  const input = { cutoff, currency: bank.currency, statementBalance: 8000, confirmed: [] };
  saveReconciliation(e, adult, bank.id, { ...input, confirmed: [adultReference] });
  expect(review(bank)).toMatchObject({ balance: 8000, hasHiddenMovements: true, movements: [{ id: sharedTx.id }] });
  expect(() => review(personal)).toThrow();
  expect(() => reconciliationDates(e, actor, personal.id)).toThrow();
  expect(() => saveReconciliation(e, actor, personal.id, input)).toThrow();
  expect(() => saveReconciliation(e, { ...actor, role: 'readonly' }, bank.id, input)).toThrow();
  expect(() => saveReconciliation(e, actor, bank.id, { ...input, confirmed: [adultReference] })).toThrow();
  saveReconciliation(e, actor, bank.id, input);
  expect(review(bank, cutoff, adult).movements.find((tx) => tx.id === privateTx.id)?.confirmed).toBe(true);
});

it('requires a separate current-cutoff adjustment and leaves ledger movements and saved historical snapshots intact', async () => {
  const { e, actor, card, cutoff, review } = await setup();
  const input = { cutoff, currency: card.currency, statementBalance: 1000, confirmed: [] };
  const adjustment = { expectedBalance: -8000, expectedType: card.type };
  saveReconciliation(e, actor, card.id, input);
  expect(() => saveReconciliation(e, actor, card.id, { ...input, adjustment })).toThrow();
  expect(getAccount(e, card.id)?.balance).toBe(-8000);

  const current = { ...input, cutoff: today() };
  expect(() => saveReconciliation(e, actor, card.id, { ...current, adjustment: { ...adjustment, expectedBalance: -7000 } })).toThrow();
  expect(reconciliationDates(e, actor, card.id)).toEqual([cutoff]);
  saveReconciliation(e, actor, card.id, { ...current, adjustment });
  expect(getAccount(e, card.id)?.balance).toBe(1000);
  expect(listTransactions(e)).toHaveLength(0);
  expect(review(card, today())).toMatchObject({
    balance: 1000, savedBalance: 1000, savedStatement: 1000, lastAdjustment: { before: -8000, after: 1000, memberId: actor.id },
  });
  expect(review(card)).toMatchObject({ balance: 1000, savedBalance: -8000 });
  expect(() => saveReconciliation(e, actor, card.id, { ...current, adjustment })).toThrow();
});

it('blocks current adjustments with future postings, private postings, or an archived account', async () => {
  const { e, actor, bank, movement, review } = await setup();
  const input = { cutoff: today(), currency: bank.currency, statementBalance: 500, confirmed: [] };
  const adjust = () => saveReconciliation(e, actor, bank.id, {
    ...input, adjustment: { expectedBalance: review(bank, today()).balance, expectedType: bank.type },
  });
  const future = movement({ date: addDays(today(), 1) });
  expect(review(bank, today()).hasFutureMovements).toBe(true);
  expect(adjust).toThrow();
  deleteTransaction(e, actor, future.id);

  const member = createMember(e, actor, { name: 'Luz', role: 'member' });
  const privateTx = movement({ date: today() }, { id: member.id, role: member.role });
  expect(adjust).toThrow();
  deleteTransaction(e, actor, privateTx.id);
  archiveAccount(e, actor, bank.id);
  expect(adjust).toThrow();
  expect(reconciliationDates(e, actor, bank.id)).toEqual([]);
});
