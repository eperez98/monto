import { z } from 'zod';
import { uid, type Engine } from '../engine';
import type { Actor } from '../types';
import { assertCan } from '../../domain/permissions';
import { getProfile, getSetting, setSetting } from './core';
import { addDays, today } from '../../lib/dates';
import { tr } from '../../lib/i18n';
import { QUOTE_COUNTRIES } from '../../domain/quoteCountries';
import { createTransaction, deleteTransaction, getTransaction, listAccounts } from './finance';

const text = z.string().trim().min(1).max(180);
export const quoteEmail = z.string().trim().email().max(180);
export const QUOTE_EMAIL_LIMIT = 20;
export const BAC_INTERNATIONAL = { bank: 'BAC International Bank', swift: 'BCINPAPAXXX' } as const;
export const QUOTE_NOTE_LIMIT = 1000;
export const QUOTE_PAYMENT_METHODS = ['ach', 'yappy', 'paypal', 'international-ach'] as const;
export type QuotePaymentMethod = typeof QUOTE_PAYMENT_METHODS[number];
export const quoteLogo = z.object({
  data: z.string().max(700_000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/),
  width: z.number().int().min(1).max(480),
  height: z.number().int().min(1).max(480),
});
const paymentDestination = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('paypal'), email: quoteEmail }),
  z.object({ kind: z.literal('yappy'), destination: z.string().trim().min(3).max(80) }),
]);
export type QuoteLogo = z.infer<typeof quoteLogo>;
const line = z
  .object({
    description: z.string().trim().min(1).max(500),
    cents: z.number().int().positive().max(100_000_000_00),
    basis: z.enum(['unit', 'hour', 'day']).default('unit'),
    hundredths: z.number().int().min(1).max(100_000_000).default(100),
  })
  .refine(
    (l) =>
      Number.isSafeInteger(l.cents * l.hundredths) && lineAmount(l.cents, l.hundredths) <= 10_000_000_000,
  );
const draft = z.object({
  company: text,
  relationship: z.string().trim().max(80).optional(),
  purpose: z.string().trim().max(120).optional(),
  validUntil: z.iso.date().optional(),
  logo: quoteLogo.nullish(),
  companyId: z.string().trim().max(80).optional(),
  clientCountry: z.enum(QUOTE_COUNTRIES).nullable().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d ()-]{5,29}$/),
  email: quoteEmail.optional(),
  emails: z.array(quoteEmail).min(1).max(QUOTE_EMAIL_LIMIT).optional(),
  terms: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('start') }),
    z.object({ kind: z.literal('finish') }),
    z.object({ kind: z.literal('split'), percent: z.number().min(0.01).max(99.99).multipleOf(0.01) }),
  ]),
  issuer: text,
  cedula: text,
  ruc: z.string().trim().max(60),
  bank: z.string().trim().max(180),
  accountType: z.enum(['savings', 'checking']),
  account: z.string().trim().max(180),
  paymentDestination: paymentDestination.nullish(),
  internationalTransfer: z.object({ address: z.string().trim().min(1).max(300) }).nullish(),
  extraNote: z.string().trim().min(1).max(QUOTE_NOTE_LIMIT).nullish(),
  lines: z.array(line).min(1).max(50),
}).refine((q) => q.emails !== undefined || q.email !== undefined, { path: ['emails'] })
  .refine((q) => q.paymentDestination ? !q.internationalTransfer : !!q.account && (!!q.internationalTransfer || !!q.bank), {
    path: ['bank'], message: tr('Completa las instrucciones de pago de la cotización.'),
  });
export type QuoteDraft = z.infer<typeof draft>;
type Outcome =
  | { status: 'open' }
  | { status: 'approved' }
  | { status: 'cancelled'; reason: string }
  | { status: 'paid'; paidOn: string; receiptId: string; method?: QuotePaymentMethod; hasProof?: boolean; bankFee?: number; transactionId?: string };
export type Quote = Omit<QuoteDraft, 'phone' | 'email' | 'terms'> &
  Partial<Pick<QuoteDraft, 'phone' | 'email' | 'terms'>> & {
    id: string;
    date: string;
    validUntil?: string;
    approvedOn?: string;
    outcome: Outcome;
  };
export const lineAmount = (rate: number, hundredths: number) => Math.round((rate * hundredths) / 100);
export const quoteTotal = (q: Quote) =>
  q.lines.reduce((sum, l) => sum + lineAmount(l.cents, l.hundredths), 0);
export function installments(amount: number, terms: QuoteDraft['terms']) {
  const initial =
    terms.kind === 'start'
      ? amount
      : terms.kind === 'finish'
        ? 0
        : Math.round((amount * Math.round(terms.percent * 100)) / 10000);
  return { initial, final: amount - initial };
}
export const expires = (q: Quote) => q.validUntil ?? addDays(q.date, 15);
export const confirmationDue = (date: string) => addDays(date, 10);
export const collectionDue = (date: string) => addDays(date, 15);
export function quoteDeadline(q: Quote) {
  if (q.outcome.status === 'open') {
    const confirmation = confirmationDue(q.date);
    return { kind: 'confirmation' as const, date: expires(q) < confirmation ? expires(q) : confirmation };
  }
  if (q.outcome.status === 'approved') return { kind: 'collection' as const, date: collectionDue(q.date) };
  return null;
}
export const quoteEmails = (q: Pick<Quote, 'email' | 'emails'>) =>
  q.emails ?? (q.email ? [q.email] : []);
function key(e: Engine, actor: Actor) {
  if ((getProfile(e).country ?? 'PA') !== 'PA') throw new Error(tr('Disponible solo en Panamá'));
  return 'quotes:' + actor.id;
}
export function quotes(e: Engine, a: Actor): Quote[] {
  return getSetting(e, key(e, a), { items: [] as Quote[] }).items.map((q) => ({
    ...q,
    lines: q.lines.map((l) => ({ ...l, basis: l.basis ?? 'unit', hundredths: l.hundredths ?? 100 })),
  }));
}
function persist(e: Engine, a: Actor, items: Quote[]) {
  setSetting(e, key(e, a), { items });
}
function openQuote(items: Quote[], id: string) {
  const q = items.find((item) => item.id === id);
  if (!q || q.outcome.status !== 'open')
    throw new Error(tr('Solo puedes modificar una cotización pendiente.'));
  return q;
}
export function saveQuote(e: Engine, a: Actor, input: QuoteDraft, id?: string) {
  assertCan(a.role, 'income.manage');
  const data = draft.parse(input);
  const seen = new Set<string>();
  const emails = quoteEmails(data).filter((email) => {
    const key = email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Keep the first address readable by builds that stored only one email.
  const contact = { email: emails[0], emails, clientCountry: data.clientCountry ?? null, relationship: data.relationship ?? '', purpose: data.purpose ?? '' };
  if (data.internationalTransfer) data.bank = BAC_INTERNATIONAL.bank;
  const items = quotes(e, a);
  const date = today();
  if (data.validUntil && data.validUntil < date) throw new Error(tr('Elige una vigencia igual o posterior a hoy.'));
  const options = { paymentDestination: data.paymentDestination ?? null, logo: data.logo ?? null };
  let saved: Quote;
  if (id) {
    const q = openQuote(items, id);
    const renew = expires(q) < date;
    if (renew) q.date = date;
    const validUntil = data.validUntil ?? (renew ? addDays(date, 15) : expires(q));
    Object.assign(q, data, contact, options, { validUntil });
    saved = q;
  } else {
    saved = { ...data, ...contact, ...options, id: uid(), date, validUntil: data.validUntil ?? addDays(date, 15), outcome: { status: 'open' } };
    items.unshift(saved);
  }
  persist(e, a, items);
  return saved;
}
export function closeQuote(e: Engine, a: Actor, id: string, reason: string) {
  assertCan(a.role, 'income.manage');
  const items = quotes(e, a);
  openQuote(items, id).outcome = { status: 'cancelled', reason: text.parse(reason) };
  persist(e, a, items);
}

export const evidenceLimit = 8 * 1024 * 1024;
function attachment(bytes: Uint8Array, invalid: string) {
  if (bytes.length > evidenceLimit) throw new Error(tr('La evidencia debe pesar como máximo 8 MB.'));
  const starts = (signature: number[]) => signature.every((b, i) => bytes[i] === b);
  const extension = starts([37, 80, 68, 70, 45]) ? 'pdf'
    : starts([137, 80, 78, 71, 13, 10, 26, 10]) ? 'png' : starts([255, 216, 255]) ? 'jpg' : null;
  if (!extension) throw new Error(invalid);
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 32768)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  return { extension, data: btoa(chunks.join('')) };
}
export function approveQuote(e: Engine, a: Actor, id: string, bytes: Uint8Array) {
  assertCan(a.role, 'income.manage');
  const items = quotes(e, a),
    q = openQuote(items, id);
  if (expires(q) < today()) throw new Error(tr('Cotización vencida. Edítala para renovar su vigencia.'));
  const proof = attachment(bytes, tr('Selecciona una captura PNG o JPG, o un PDF firmado.'));
  e.transaction(() => {
    setSetting(e, key(e, a) + ':evidence:' + id, proof);
    q.outcome = { status: 'approved' };
    q.approvedOn = today();
    persist(e, a, items);
  });
}
export function approvalEvidence(e: Engine, a: Actor, id: string) {
  const { data, extension } = getSetting(e, key(e, a) + ':evidence:' + id, { data: '', extension: '' });
  if (!data) throw new Error(tr('Falta la evidencia de aprobación.'));
  return { extension, bytes: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) };
}

export function removeQuoteApproval(e: Engine, a: Actor, id: string) {
  assertCan(a.role, 'income.manage');
  const items = quotes(e, a);
  const quote = items.find((item) => item.id === id);
  if (quote?.outcome.status !== 'approved') throw new Error(tr('Solo puedes retirar la aprobación de una cotización aprobada.'));
  e.transaction(() => {
    e.run('DELETE FROM settings WHERE key = ?', [key(e, a) + ':evidence:' + id]);
    delete quote.approvedOn;
    quote.outcome = { status: 'open' };
    persist(e, a, items);
  });
  return quote;
}

export function quoteIncomeAccounts(e: Engine, memberId: string) {
  return listAccounts(e, { visibleTo: memberId }).filter((account) =>
    (account.currency === 'USD' || account.currency === 'PAB') && account.type !== 'credit_card');
}

export function collectQuote(e: Engine, a: Actor, id: string, method: QuotePaymentMethod, bytes?: Uint8Array, options?: { bankFee?: number; accountId?: string }) {
  assertCan(a.role, 'income.manage');
  const items = quotes(e, a);
  const q = items.find((item) => item.id === id);
  if (q?.outcome.status !== 'approved') throw new Error(tr('Primero debes aprobar la cotización.'));
  const paymentMethod = z.enum(QUOTE_PAYMENT_METHODS).parse(method);
  const proof = bytes ? attachment(bytes, tr('Selecciona un comprobante en PDF, PNG o JPG.')) : null;
  const gross = quoteTotal(q);
  const bankFee = paymentMethod === 'international-ach' ? options?.bankFee ?? 0 : 0;
  if (!Number.isSafeInteger(bankFee) || bankFee < 0 || bankFee > gross) throw new Error(tr('La comisión debe estar entre cero y el total cobrado.'));
  const account = options?.accountId ? quoteIncomeAccounts(e, a.id).find((entry) => entry.id === options.accountId) : undefined;
  if (options?.accountId && !account) throw new Error(tr('Selecciona una cuenta de destino válida.'));
  if (account && gross === bankFee) throw new Error(tr('El ingreso neto debe ser mayor que cero para agregarlo a Movimientos.'));
  const paidOn = today();
  e.transaction(() => {
    if (proof) setSetting(e, key(e, a) + ':payment-proof:' + id, proof);
    const transaction = account && createTransaction(e, a, {
      type: 'income',
      description: tr('Cobro de cotización · {company}', { company: q.company }).slice(0, 120),
      accountId: account.id,
      amount: gross - bankFee,
      currency: account.currency,
      date: paidOn,
      paymentMethod: paymentMethod === 'yappy' || paymentMethod === 'ach' ? paymentMethod : paymentMethod === 'international-ach' ? 'transfer' : 'other',
    });
    q.outcome = { status: 'paid', paidOn, receiptId: uid(), method: paymentMethod, hasProof: !!proof, bankFee, transactionId: transaction?.id };
    persist(e, a, items);
  });
  return q;
}

export function undoQuoteCollection(e: Engine, a: Actor, id: string) {
  assertCan(a.role, 'income.manage');
  const items = quotes(e, a);
  const q = items.find((item) => item.id === id);
  if (q?.outcome.status !== 'paid') throw new Error(tr('La cotización debe estar cobrada.'));
  const transactionId = q.outcome.transactionId;
  e.transaction(() => {
    if (transactionId && getTransaction(e, transactionId)) deleteTransaction(e, a, transactionId);
    e.run('DELETE FROM settings WHERE key = ?', [key(e, a) + ':payment-proof:' + id]);
    q.outcome = { status: 'approved' };
    persist(e, a, items);
  });
}

export function quotePaymentProof(e: Engine, a: Actor, id: string) {
  const { data, extension } = getSetting(e, key(e, a) + ':payment-proof:' + id, { data: '', extension: '' });
  if (!data) throw new Error(tr('Esta cotización no tiene comprobante de pago.'));
  return { extension, bytes: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) };
}
