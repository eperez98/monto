import { expect, it } from 'vitest';
import { freshEngine } from '../../test/helpers';
import { setProfile, setSetting } from './core';
import { createAccount, getAccount, listTransactions } from './finance';
import { addDays, today } from '../../lib/dates';
import {
  BAC_INTERNATIONAL,
  approveQuote,
  approvalEvidence,
  closeQuote,
  collectQuote,
  quoteDeadline,
  quotePaymentProof,
  removeQuoteApproval,
  undoQuoteCollection,
  confirmationDue,
  collectionDue,
  expires,
  installments,
  quoteEmails,
  quoteTotal,
  quotes,
  saveQuote,
  type QuoteDraft,
} from './quotes';

const draft: QuoteDraft = {
  company: 'Empresa de ejemplo',
  issuer: 'Ana Ejemplo',
  cedula: 'DEMO-1',
  ruc: '',
  bank: 'Banco de ejemplo',
  accountType: 'savings',
  account: '00001234',
  phone: '+507 6000-0000',
  email: 'demo@example.com',
  terms: { kind: 'split', percent: 30 },
  lines: [{ description: 'Diseño', cents: 12550, basis: 'unit', hundredths: 100 }],
};

it('stores and edits the optional recipient company identification', async () => {
  const { e, actor } = await freshEngine();
  saveQuote(e, actor, draft);
  const [quote] = quotes(e, actor);
  expect(quote.companyId).toBeUndefined();
  saveQuote(e, actor, { ...draft, companyId: '  001-ABC-2  ' }, quote.id);
  expect(quotes(e, actor)[0].companyId).toBe('001-ABC-2');
  saveQuote(e, actor, { ...draft, companyId: '' }, quote.id);
  expect(quotes(e, actor)[0].companyId).toBe('');
  e.close();
});

it('stores the client country and validates, deduplicates and replaces contact emails', async () => {
  const { e, actor } = await freshEngine();
  const contacts = { ...draft, email: undefined, clientCountry: 'CO', emails: ['  billing@example.com ', 'owner@example.com', 'BILLING@example.com'] };
  expect(() => saveQuote(e, actor, { ...contacts, emails: ['wrong'] })).toThrow();
  expect(() => saveQuote(e, actor, { ...contacts, emails: [] })).toThrow();
  expect(() => saveQuote(e, actor, { ...contacts, clientCountry: 'ZZ' })).toThrow();
  saveQuote(e, actor, contacts);
  const [quote] = quotes(e, actor);
  expect(quote.clientCountry).toBe('CO');
  expect(quote.email).toBe('billing@example.com');
  expect(quoteEmails(quote)).toEqual(['billing@example.com', 'owner@example.com']);
  saveQuote(e, actor, { ...draft, clientCountry: null }, quote.id);
  const [updated] = quotes(e, actor);
  expect(updated.clientCountry).toBeNull();
  expect(quoteEmails(updated)).toEqual(['demo@example.com']);
  e.close();
});

it('keeps international wire instructions and an optional note on the quote', async () => {
  const { e, actor } = await freshEngine();
  const hourly: QuoteDraft = {
    ...draft,
    internationalTransfer: { address: '  Dirección de ejemplo  ' },
    extraNote: '  Incluye una revisión.  ',
    lines: [{ description: 'Consultoría', basis: 'hour', hundredths: 250, cents: 4000 }],
  };
  expect(() => saveQuote(e, actor, { ...hourly, internationalTransfer: { address: ' ' } })).toThrow();
  saveQuote(e, actor, hourly);
  const [quote] = quotes(e, actor);
  expect(quoteTotal(quote)).toBe(10000);
  expect(quote).toMatchObject({
    bank: BAC_INTERNATIONAL.bank,
    account: draft.account,
    issuer: draft.issuer,
    internationalTransfer: { address: 'Dirección de ejemplo' },
    extraNote: 'Incluye una revisión.',
  });
  saveQuote(e, actor, { ...draft, internationalTransfer: null, extraNote: null }, quote.id);
  expect(quotes(e, actor)[0]).toMatchObject({ bank: draft.bank, internationalTransfer: null, extraNote: null });
  e.close();
});

it('preserves the agreed amount and ACH details in a single receipt', async () => {
  const { e, actor } = await freshEngine();
  saveQuote(e, actor, draft);
  const [{ id }] = quotes(e, actor);
  saveQuote(
    e,
    actor,
    { ...draft, lines: [{ description: 'Diseño final', cents: 15550, basis: 'hour', hundredths: 125 }] },
    id,
  );
  expect(() => collectQuote(e, actor, id, 'ach')).toThrow();
  expect(() => approveQuote(e, actor, id, new Uint8Array([0]))).toThrow();
  const proof = new TextEncoder().encode('%PDF-1.4\nsample');
  approveQuote(e, actor, id, proof);
  expect(approvalEvidence(e, actor, id).bytes).toEqual(proof);
  expect(() => saveQuote(e, actor, draft, id)).toThrow();
  collectQuote(e, actor, id, 'ach');
  const [paid] = quotes(e, actor);
  expect(paid.outcome).toMatchObject({ status: 'paid', receiptId: expect.any(String) });
  expect(paid.account).toBe('00001234');
  expect(paid.lines[0].cents).toBe(15550);
  expect(quoteTotal(paid)).toBe(19438);
  expect(installments(quoteTotal(paid), draft.terms)).toEqual({ initial: 5831, final: 13607 });
  expect(() => saveQuote(e, actor, draft, id)).toThrow();
  expect(() => collectQuote(e, actor, id, 'ach')).toThrow();
  e.close();
});

it('reverts a collection without losing approval and allows recording a new payment without proof', async () => {
  const { e, actor } = await freshEngine();
  saveQuote(e, actor, { ...draft, relationship: 'Cliente', purpose: 'Servicio profesional' });
  const [initial] = quotes(e, actor);
  const evidence = new TextEncoder().encode('%PDF-1.4\napproval');
  const proof = new TextEncoder().encode('%PDF-1.4\npayment');
  expect(quoteDeadline(initial)).toEqual({ kind: 'confirmation', date: confirmationDue(initial.date) });
  approveQuote(e, actor, initial.id, evidence);
  expect(quoteDeadline(quotes(e, actor)[0])).toEqual({ kind: 'collection', date: collectionDue(initial.date) });
  expect(() => collectQuote(e, actor, initial.id, 'yappy', new Uint8Array([1]))).toThrow();
  collectQuote(e, actor, initial.id, 'yappy', proof);
  const [paid] = quotes(e, actor);
  expect(paid.outcome).toMatchObject({ status: 'paid', method: 'yappy', hasProof: true, receiptId: expect.any(String) });
  expect(quotePaymentProof(e, actor, initial.id).bytes).toEqual(proof);
  expect(quoteDeadline(paid)).toBeNull();
  undoQuoteCollection(e, actor, initial.id);
  const [restored] = quotes(e, actor);
  expect(restored).toMatchObject({ approvedOn: paid.approvedOn, outcome: { status: 'approved' }, relationship: 'Cliente', purpose: 'Servicio profesional' });
  expect(approvalEvidence(e, actor, initial.id).bytes).toEqual(evidence);
  expect(() => quotePaymentProof(e, actor, initial.id)).toThrow();
  collectQuote(e, actor, initial.id, 'paypal');
  const [repaid] = quotes(e, actor);
  expect(repaid.outcome).toMatchObject({ status: 'paid', method: 'paypal', hasProof: false });
  if (paid.outcome.status === 'paid' && repaid.outcome.status === 'paid') expect(repaid.outcome.receiptId).not.toBe(paid.outcome.receiptId);
  e.close();
});

it('removes approval evidence so custom validity and payment instructions can be edited', async () => {
  const { e, actor } = await freshEngine();
  const logo = {
    data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB2UAAAAASUVORK5CYII=',
    width: 1,
    height: 1,
  };
  const validUntil = addDays(today(), 4);
  const paypal = { ...draft, bank: '', account: '', logo, validUntil,
    paymentDestination: { kind: 'paypal', email: 'payments@example.com' } } satisfies QuoteDraft;
  expect(() => saveQuote(e, actor, { ...paypal, validUntil: addDays(today(), -1) })).toThrow();
  expect(() => saveQuote(e, actor, { ...paypal, paymentDestination: { kind: 'paypal', email: 'invalid' } })).toThrow();
  expect(() => saveQuote(e, actor, { ...paypal, logo: { ...logo, data: 'https://example.com/logo.png' } })).toThrow();
  saveQuote(e, actor, paypal);
  const [quote] = quotes(e, actor);
  expect(quoteDeadline(quote)?.date).toBe(validUntil);
  expect(quote).toMatchObject({ logo, paymentDestination: paypal.paymentDestination });
  approveQuote(e, actor, quote.id, new TextEncoder().encode('%PDF-1.4\napproval'));
  const pending = removeQuoteApproval(e, actor, quote.id);
  expect(pending.outcome.status).toBe('open');
  expect(pending.approvedOn).toBeUndefined();
  expect(() => approvalEvidence(e, actor, quote.id)).toThrow();
  const newDate = addDays(today(), 19);
  saveQuote(e, actor, { ...paypal, logo: null, validUntil: newDate, paymentDestination: { kind: 'yappy', destination: '+507 6000-0000' } }, quote.id);
  expect(quotes(e, actor)[0]).toMatchObject({ validUntil: newDate, logo: null, paymentDestination: { kind: 'yappy' } });
  e.close();
});

it('posts optional net ACH income once and reverses the linked movement with the collection', async () => {
  const { e, actor } = await freshEngine();
  const account = createAccount(e, actor, { name: 'Cuenta de ejemplo', type: 'checking', currency: 'USD', initialBalance: 10000 });
  saveQuote(e, actor, draft);
  const [{ id }] = quotes(e, actor);
  approveQuote(e, actor, id, new TextEncoder().encode('%PDF-1.4\napproval'));
  expect(() => collectQuote(e, actor, id, 'international-ach', undefined, { accountId: account.id, bankFee: 15000 })).toThrow();
  expect(() => collectQuote(e, actor, id, 'international-ach', undefined, { accountId: 'not-an-account', bankFee: 1250 })).toThrow();
  expect(quotes(e, actor)[0].outcome.status).toBe('approved');
  expect(listTransactions(e)).toHaveLength(0);
  const paid = collectQuote(e, actor, id, 'international-ach', undefined, { accountId: account.id, bankFee: 1250 });
  expect(paid.outcome).toMatchObject({ status: 'paid', bankFee: 1250, transactionId: expect.any(String) });
  expect(listTransactions(e)).toMatchObject([{ type: 'income', amount: 11300, currency: 'USD', accountId: account.id }]);
  expect(getAccount(e, account.id)?.balance).toBe(21300);
  expect(() => collectQuote(e, actor, id, 'international-ach', undefined, { accountId: account.id, bankFee: 1250 })).toThrow();
  undoQuoteCollection(e, actor, id);
  expect(getAccount(e, account.id)?.balance).toBe(10000);
  expect(listTransactions(e)).toHaveLength(0);
  collectQuote(e, actor, id, 'international-ach', undefined, { bankFee: 1250 });
  expect(listTransactions(e)).toHaveLength(0);
  e.close();
});

it('opens legacy quotes at quantity one and requires reissue after expiration', async () => {
  const { e, actor } = await freshEngine();
  setSetting(e, 'quotes:' + actor.id, {
    items: [
      {
        ...draft,
        lines: [{ description: 'Original', cents: 5010 }],
        id: 'legacy',
        date: '2024-01-25',
        outcome: { status: 'open' },
      },
    ],
  });
  const [q] = quotes(e, actor);
  expect(quoteEmails(q)).toEqual(['demo@example.com']);
  expect(q.clientCountry).toBeUndefined();
  expect(quoteTotal(q)).toBe(5010);
  expect(expires(q)).toBe('2024-02-09');
  expect(() => approveQuote(e, actor, q.id, new TextEncoder().encode('%PDF-'))).toThrow();
  saveQuote(e, actor, draft, q.id);
  expect(expires(quotes(e, actor)[0]) > expires(q)).toBe(true);
  e.close();
});

it('requires a cancellation reason and isolates the issuer and country', async () => {
  const { e, actor } = await freshEngine();
  saveQuote(e, actor, draft);
  const [{ id }] = quotes(e, actor);
  expect(() => closeQuote(e, actor, id, ' ')).toThrow();
  closeQuote(e, actor, id, 'Cambio de alcance');
  expect(quotes(e, actor)[0].outcome).toEqual({ status: 'cancelled', reason: 'Cambio de alcance' });
  expect(() => collectQuote(e, actor, id, 'ach')).toThrow();
  expect(quotes(e, { ...actor, id: 'otro' })).toEqual([]);
  setProfile(e, { country: 'CO' });
  expect(() => saveQuote(e, actor, draft)).toThrow();
  e.close();
});
