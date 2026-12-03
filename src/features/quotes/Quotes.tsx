import { Fragment, useState } from 'react';
import {
  Button,
  Card,
  Field,
  IconButton,
  Input,
  MoneyInput,
  Modal,
  PageHeader,
  Select,
  Textarea,
  useConfirm,
} from '../../components/ui';
import { useActor, useCan, useEngine, useMutate, useProfile, useQuery } from '../../hooks/useDb';
import {
  BAC_INTERNATIONAL,
  QUOTE_EMAIL_LIMIT,
  QUOTE_NOTE_LIMIT,
  QUOTE_PAYMENT_METHODS,
  approveQuote,
  approvalEvidence,
  evidenceLimit,
  expires,
  confirmationDue,
  collectionDue,
  quoteDeadline,
  collectQuote,
  undoQuoteCollection,
  quotePaymentProof,
  quoteIncomeAccounts,
  quoteLogo,
  removeQuoteApproval,
  installments,
  lineAmount,
  quoteEmail,
  quoteEmails,
  quoteTotal,
  closeQuote,
  quotes,
  saveQuote,
  type Quote,
  type QuoteDraft,
  type QuotePaymentMethod,
  type QuoteLogo,
} from '../../db/repo/quotes';
import { centsToInput, formatMoney, parseMoney } from '../../lib/money';
import { locale, tr } from '../../lib/i18n';
import { QUOTE_COUNTRIES } from '../../domain/quoteCountries';
import { buildPDF, exportPDF, type Report, type ReportTable } from '../../services/export';
import { useApp } from '../../store/app';
import { Icon } from '../../icons';

import { openFile, saveFile } from '../../services/files';
import { addDays, formatDate, today } from '../../lib/dates';

const countryNames = new Intl.DisplayNames(locale, { type: 'region' });
const countries = QUOTE_COUNTRIES.map((code) => ({ code, name: countryNames.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name, locale));
const QUOTE_CURRENCY = 'USD';
const quoteMoney = (cents: number) => formatMoney(cents, QUOTE_CURRENCY);

const basisLabels = () => ({ unit: tr('Por unidad'), hour: tr('Por hora'), day: tr('Por día') });
const transferNotice = () => tr('La transferencia debe ser mayor a USD 40 para cubrir las comisiones de este servicio.');
const quoteNotice = () => tr('Confirma la cotización dentro de 10 días. El plazo máximo de cobro es de 15 días desde su emisión.');
const paymentLabels = () => ({ ach: 'ACH', yappy: 'Yappy', paypal: 'PayPal', 'international-ach': tr('ACH internacional') });
const proposedMethod = (q: Quote): QuotePaymentMethod => q.paymentDestination?.kind ?? (q.internationalTransfer ? 'international-ach' : 'ach');
const paymentMethod = (q: Quote) => paymentLabels()[proposedMethod(q)];
const destinationRows = (q: Quote): Array<[string, string]> => {
  if (q.paymentDestination?.kind === 'paypal') return [[tr('Correo de PayPal'), q.paymentDestination.email]];
  if (q.paymentDestination?.kind === 'yappy') return [[tr('Teléfono o usuario de Yappy'), q.paymentDestination.destination]];
  return [
    [tr('Nombre del banco'), q.bank],
    [tr('Tipo de cuenta'), typeLabel(q.accountType)],
    [tr('Número de cuenta'), q.account],
    ...(q.internationalTransfer ? [
      [tr('Nombre completo del beneficiario'), q.issuer],
      [tr('Dirección del beneficiario'), q.internationalTransfer.address],
      [tr('Código SWIFT'), BAC_INTERNATIONAL.swift],
      [tr('Aviso de BAC'), transferNotice()],
    ] as Array<[string, string]> : []),
  ];
};

async function pickQuoteLogo(): Promise<QuoteLogo | null> {
  const file = await openFile([{ name: tr('Logo de la cotización'), extensions: ['png', 'jpg', 'jpeg'] }]);
  if (!file) return null;
  if (file.data.length > evidenceLimit) throw new Error(tr('La evidencia debe pesar como máximo 8 MB.'));
  const bytes = new Uint8Array(file.data);
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!png && !jpeg) throw new Error(tr('Selecciona un logo en PNG o JPG.'));
  const image = await createImageBitmap(new Blob([bytes], { type: png ? 'image/png' : 'image/jpeg' }));
  try {
    const scale = Math.min(1, 350 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return quoteLogo.parse({ data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height });
  } finally {
    image.close();
  }
}
const filePart = (value: string, fallback: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 48).replace(/^-|-$/g, '') || fallback;
const issuerSignature = (issuer: string) =>
  /^erick (?:a\.?|arturo) perez(?: cazorla)?$/i.test(issuer.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' '))
    ? 'Erick A. Perez' : undefined;
const rateLabel = (basis: QuoteDraft['lines'][number]['basis']) =>
  basis === 'hour' ? tr('Precio por hora (USD)') : basis === 'day' ? tr('Precio por día (USD)') : tr('Precio por unidad (USD)');
const termLabels = () => ({
  start: tr('Pago único al iniciar la tarea'),
  finish: tr('Pago al finalizar la tarea, dentro de 15 días'),
  split: tr('Anticipo al iniciar y saldo al finalizar'),
});
function paymentText(amount: number, terms: QuoteDraft['terms']) {
  if (terms.kind !== 'split') return termLabels()[terms.kind];
  const { initial, final } = installments(amount, terms);
  return tr('Al iniciar: {p}% ({a}). Al finalizar: {f}% ({b}).', {
    p: terms.percent,
    a: quoteMoney(initial),
    f: Number((100 - terms.percent).toFixed(2)),
    b: quoteMoney(final),
  });
}
const labels = () => ({
  company: tr('Empresa destinataria'),
  companyId: tr('Número de identificación de la empresa'),
  relationship: tr('Relación'),
  purpose: tr('Razón'),
  phone: tr('Teléfono de contacto'),
  issuer: tr('Nombre del emisor'),
  cedula: tr('Cédula'),
  ruc: tr('RUC (opcional)'),
  bank: tr('Nombre del banco'),
  account: tr('Número de cuenta'),
});
const typeLabel = (type: QuoteDraft['accountType']) => (type === 'savings' ? tr('Ahorros') : tr('Corriente'));
const total = quoteTotal;
const status = (q: Quote) =>
  q.outcome.status === 'paid'
    ? tr('Cobrada')
    : q.outcome.status === 'cancelled'
      ? tr('Cancelada')
      : q.outcome.status === 'approved'
        ? tr('Aprobada')
        : expires(q) < today()
          ? tr('Vencida')
          : tr('Pendiente');

type QuoteDocument = 'quote' | 'invoice' | 'receipt';

async function download(q: Quote, kind: QuoteDocument = 'quote') {
  const payment = q.outcome.status === 'paid' ? q.outcome : null;
  const receipt = kind === 'receipt' ? payment : null;
  const invoice = kind === 'invoice';
  const stamped = !!payment && !receipt;
  const heading = invoice ? tr('Factura de servicios') : receipt ? tr('Recibo') : tr('Cotización - Servicios Profesionales');
  const hourly = q.lines.every((line) => line.basis === 'hour');
  const table = (name: string, rows: [string, string][]): ReportTable => ({
    name,
    columns: [
      { key: 'field', label: tr('Detalle') },
      { key: 'value', label: tr('Información') },
    ],
    rows: rows.map(([field, value]) => ({ field, value })),
  });
  const report: Report = {
      title: heading,
      logo: q.logo ?? undefined,
      statusStamp: stamped ? tr('COBRADO / PAGADO') : undefined,
      signatures: kind === 'quote' ? [tr('Firma de aprobación del cliente'), tr('Firma del profesional')] : undefined,
      professionalSignature: kind === 'quote' ? issuerSignature(q.issuer) : undefined,
      subtitle: q.company + ' · ' + (receipt?.paidOn ?? q.date),
      tables: [
        table(tr('Datos del documento'), [
          [tr('Cotización'), q.id],
          ...(invoice ? [
            [tr('Referencia de factura'), 'FS-' + q.id],
            [tr('Saldo pendiente (USD)'), quoteMoney(payment ? 0 : total(q))],
          ] as [string, string][] : []),
          ...(receipt ? [[tr('Recibo'), receipt.receiptId] as [string, string]] : []),
          [tr('Empresa destinataria'), q.company],
          ...(stamped ? [[tr('Fecha de cobro'), formatDate(payment.paidOn)] as [string, string]] : []),
          ...(payment?.method ? [[tr('Método de pago'), paymentLabels()[payment.method]] as [string, string]] : []),
          ...(payment?.method === 'international-ach' && payment.bankFee !== undefined ? [
            [tr('Comisión bancaria (USD)'), quoteMoney(payment.bankFee)],
            [tr('Ingreso neto (USD)'), quoteMoney(total(q) - payment.bankFee)],
          ] as [string, string][] : []),
          ...(q.relationship ? [[tr('Relación'), q.relationship] as [string, string]] : []),
          ...(q.purpose ? [[tr('Razón'), q.purpose] as [string, string]] : []),
          ...(q.clientCountry ? [[tr('País del cliente'), countryNames.of(q.clientCountry) ?? q.clientCountry] as [string, string]] : []),
          ...(q.companyId ? [[tr('Número de identificación de la empresa'), q.companyId] as [string, string]] : []),
          ...(q.phone ? [[tr('Teléfono de contacto'), q.phone] as [string, string]] : []),
          ...quoteEmails(q).map((email): [string, string] => [tr('Correo de contacto'), email]),
          ...(kind === 'quote' && (q.validUntil || q.outcome.status === 'open')
            ? [[tr('Válida hasta'), expires(q)] as [string, string]]
            : []),
          ...(kind === 'quote' && q.outcome.status === 'open' ? [[tr('Aviso de la cotización'), quoteNotice()] as [string, string]] : []),
          ...(kind === 'quote' ? [[tr('Confirmar antes del'), formatDate(expires(q) < confirmationDue(q.date) ? expires(q) : confirmationDue(q.date))] as [string, string]] : []),
          ...(kind === 'quote' || (invoice && !payment) ? [[tr('Cobrar a más tardar el'), formatDate(collectionDue(q.date))] as [string, string]] : []),
          ...(q.approvedOn ? [[tr('Fecha de aprobación'), q.approvedOn] as [string, string]] : []),
          ...(q.terms
            ? [[tr('Condiciones de pago'), paymentText(total(q), q.terms)] as [string, string]]
            : []),
          [tr('Nombre del emisor'), q.issuer],
          [tr('Cédula'), q.cedula],
          ...(q.ruc ? [['RUC', q.ruc] as [string, string]] : []),
          [tr('Estado'), invoice ? (payment ? tr('Cobro recibido') : tr('Pendiente de cobro')) : status(q)],
          ...(q.outcome.status === 'cancelled' ? [[tr('Motivo'), q.outcome.reason] as [string, string]] : []),
        ]),
        {
          name: tr('Servicios'),
          columns: [
            { key: 'description', label: tr('Descripción') },
            { key: 'basis', label: tr('Tarifa') },
            { key: 'qty', label: hourly ? tr('Horas') : tr('Cantidad') },
            { key: 'rate', label: hourly ? rateLabel('hour') : tr('Precio (USD)'), align: 'right' },
            { key: 'value', label: tr('Importe (USD)'), align: 'right' },
          ],
          rows: [
            ...q.lines.map((l) => ({
              description: l.description,
              basis: basisLabels()[l.basis],
              qty: l.hundredths / 100,
              rate: quoteMoney(l.cents),
              value: quoteMoney(lineAmount(l.cents, l.hundredths)),
            })),
            { description: tr('Total (USD)'), value: quoteMoney(total(q)) },
          ],
        },
        ...(!payment?.method ? [table(tr('Instrucciones de pago'), [
          [tr('Método de pago'), paymentMethod(q)],
          ...destinationRows(q),
        ])] : []),
        ...(!receipt && q.extraNote ? [table(tr('Nota extra'), [[tr('Nota extra'), q.extraNote]])] : []),
      ],
  };
  if (receipt) return exportPDF(report, 'recibo-' + receipt.receiptId);
  const relationship = filePart(q.relationship || q.company, 'cliente');
  const purpose = filePart(q.purpose || q.lines[0]?.description || '', 'servicio');
  const prefix = invoice ? 'factura-servicios' : 'cotizacion';
  const suffix = invoice ? (payment ? '-cobro-recibido' : '-pendiente') : stamped ? '-pagado' : '';
  return saveFile(`${prefix}-${q.date}-${relationship}-${purpose}${suffix}.pdf`, await buildPDF(report),
    [{ name: 'PDF', extensions: ['pdf'] }], 'application/pdf');
}

function Editor({ quote, onClose }: { quote?: Quote; onClose: () => void }) {
  const mutate = useMutate();
  const toast = useApp((s) => s.toast);
  const [fields, setFields] = useState({
    company: quote?.company ?? '',
    companyId: quote?.companyId ?? '',
    relationship: quote?.relationship ?? '',
    purpose: quote?.purpose ?? '',
    phone: quote?.phone ?? '',
    issuer: quote?.issuer ?? '',
    cedula: quote?.cedula ?? '',
    ruc: quote?.ruc ?? '',
    bank: quote?.bank ?? '',
    account: quote?.account ?? '',
  });
  const [clientCountry, setClientCountry] = useState(quote?.clientCountry ?? '');
  const [emails, setEmails] = useState(() => {
    const saved = quote ? quoteEmails(quote) : [];
    return (saved.length ? saved : ['']).map((value) => ({ id: crypto.randomUUID(), value }));
  });
  const [accountType, setType] = useState<QuoteDraft['accountType']>(quote?.accountType ?? 'savings');
  const [method, setMethod] = useState<QuotePaymentMethod>(quote ? proposedMethod(quote) : 'ach');
  const international = method === 'international-ach';
  const bankPayment = method === 'ach' || international;
  const [paypal, setPaypal] = useState(quote?.paymentDestination?.kind === 'paypal' ? quote.paymentDestination.email : '');
  const [yappy, setYappy] = useState(quote?.paymentDestination?.kind === 'yappy' ? quote.paymentDestination.destination : '');
  const [validUntil, setValidUntil] = useState(quote && expires(quote) >= today() ? expires(quote) : addDays(today(), 15));
  const [logo, setLogo] = useState(quote?.logo ?? null);
  const chooseLogo = async () => {
    try { const picked = await pickQuoteLogo(); if (picked) setLogo(picked); }
    catch (err) { toast({ kind: 'error', title: tr('No se pudo abrir esa imagen.'), body: (err as Error).message }); }
  };
  const [address, setAddress] = useState(quote?.internationalTransfer?.address ?? '');
  const [includeNote, setIncludeNote] = useState(!!quote?.extraNote);
  const [extraNote, setExtraNote] = useState(quote?.extraNote ?? '');
  const [kind, setKind] = useState<QuoteDraft['terms']['kind']>(quote?.terms?.kind ?? 'start');
  const [percent, setPercent] = useState(String(quote?.terms?.kind === 'split' ? quote.terms.percent : 50));
  const terms: QuoteDraft['terms'] = kind === 'split' ? { kind, percent: Number(percent) } : { kind };
  const blankLine = {
    description: '',
    price: '',
    basis: 'unit' as QuoteDraft['lines'][number]['basis'],
    qty: '1',
  };
  const [lines, setLines] = useState(
    quote?.lines.map((l) => ({
      description: l.description,
      price: centsToInput(l.cents),
      basis: l.basis,
      qty: String(l.hundredths / 100),
    })) ?? [blankLine],
  );
  const names = labels();
  const entered = lines.map((l) => ({
    description: l.description,
    cents: parseMoney(l.price),
    basis: l.basis,
    hundredths: /^\d+(?:[.,]\d{1,2})?$/.test(l.qty) ? Math.round(Number(l.qty.replace(',', '.')) * 100) : NaN,
  }));
  const amount = entered.reduce((sum, l) => sum + lineAmount(l.cents, l.hundredths), 0);
  const enteredEmails = emails.map(({ value }) => value.trim()).filter(Boolean);
  const valid =
    !!validUntil && validUntil >= today() &&
    (bankPayment ? !!fields.account.trim() && (international || !!fields.bank.trim())
      : method === 'paypal' ? quoteEmail.safeParse(paypal).success : yappy.trim().length >= 3) &&
    enteredEmails.length > 0 && enteredEmails.every((email) => quoteEmail.safeParse(email).success) &&
    (!international || !!address.trim()) &&
    (!includeNote || !!extraNote.trim()) &&
    Number.isSafeInteger(amount) &&
    entered.every(
      (l) =>
        l.description.trim() &&
        l.cents > 0 &&
        l.hundredths > 0 &&
        l.hundredths <= 100000000 &&
        Number.isSafeInteger(l.cents * l.hundredths) &&
        lineAmount(l.cents, l.hundredths) <= 10000000000,
    ) &&
    (terms.kind !== 'split' ||
      (terms.percent > 0 && terms.percent < 100 && /^\d+(?:[.]\d{1,2})?$/.test(percent)));
  const field = (k: keyof typeof names) => (
    <Field key={k} label={names[k]}>
      <Input
        value={fields[k]}
        type={k === 'phone' ? 'tel' : 'text'}
        maxLength={k === 'companyId' || k === 'relationship' ? 80 : k === 'purpose' ? 120 : k === 'ruc' ? 60 : 180}
        onChange={(ev) => setFields({ ...fields, [k]: ev.target.value })}
      />
    </Field>
  );
  const save = async () => {
    const saved = mutate(
        (e, a) =>
          saveQuote(
            e,
            a,
            {
              ...fields,
              validUntil,
              logo,
              clientCountry: clientCountry || null,
              emails: enteredEmails,
              bank: international ? BAC_INTERNATIONAL.bank : bankPayment ? fields.bank : '',
              account: bankPayment ? fields.account : '',
              paymentDestination: method === 'paypal' ? { kind: method, email: paypal } : method === 'yappy' ? { kind: method, destination: yappy } : null,
              internationalTransfer: international ? { address } : null,
              extraNote: includeNote ? extraNote : null,
              accountType,
              lines: entered,
              terms,
            },
            quote?.id,
          ),
        quote ? tr('Cotización guardada') : { title: tr('Cotización guardada'), body: quoteNotice() },
    );
    if (!saved) return;
    onClose();
    if (quote) return;
    const failures: string[] = [];
    for (const kind of ['quote', 'invoice'] as const) {
      try { await download(saved, kind); }
      catch (error) { failures.push((error as Error).message); }
    }
    if (failures.length) toast({ kind: 'error', title: tr('Cotización guardada. Algunos PDF no se pudieron guardar.'), body: failures.join('\n') });
  };
  return (
    <section aria-label={quote ? tr('Editar cotización') : tr('Nueva cotización')} className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <h3 className="mb-4 text-base font-semibold">{quote ? tr('Editar cotización') : tr('Nueva cotización')}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {field('company')}
        {field('companyId')}
        {field('relationship')}
        {field('purpose')}
        {field('phone')}
        <Field label={tr('Válida hasta')}>
          <Input type="date" min={today()} value={validUntil} onChange={(ev) => setValidUntil(ev.target.value)} />
        </Field>
        <Field label={tr('País del cliente')}>
          <Select value={clientCountry} onChange={(ev) => setClientCountry(ev.target.value)}>
            <option value="">{tr('Sin indicar')}</option>
            {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </Select>
        </Field>
        <div className="sm:col-span-2 space-y-2">
          {emails.map(({ id, value }, index) => (
            <div key={id} className="flex items-start gap-2">
              <Field label={index === 0 ? tr('Correo de contacto') : tr('Correo de contacto {n}', { n: index + 1 })} className="min-w-0 flex-1">
                <Input
                  type="email"
                  value={value}
                  maxLength={180}
                  invalid={!!value.trim() && !quoteEmail.safeParse(value).success}
                  onChange={(ev) => setEmails((current) => current.map((row) => row.id === id ? { ...row, value: ev.target.value } : row))}
                />
              </Field>
              {emails.length > 1 && (
                <div className="mt-5">
                  <IconButton icon="trash" label={tr('Quitar correo {n}', { n: index + 1 })} onClick={() => setEmails((current) => current.filter((row) => row.id !== id))} />
                </div>
              )}
            </div>
          ))}
          <Button size="sm" variant="secondary" icon="plus" disabled={emails.length >= QUOTE_EMAIL_LIMIT}
            onClick={() => setEmails((current) => [...current, { id: crypto.randomUUID(), value: '' }])}>
            {tr('Agregar correo')}
          </Button>
        </div>
        <h3 className="sm:col-span-2 mt-2 font-semibold">{tr('Datos del profesional')}</h3>
        {field('issuer')}
        {field('cedula')}
        {field('ruc')}
        <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
          {logo && <img src={logo.data} alt={tr('Logo de la cotización')} className="h-12 max-w-36 object-contain" />}
          <Button size="sm" variant="secondary" icon="upload" onClick={() => void chooseLogo()}>{tr('Elegir logo de la cotización')}</Button>
          {logo && <Button size="sm" variant="ghost" onClick={() => setLogo(null)}>{tr('Quitar logo')}</Button>}
        </div>
        <h3 className="sm:col-span-2 mt-2 font-semibold">{tr('Instrucciones de pago')}</h3>
        <Field label={tr('Medio de pago de la cotización')} className="sm:col-span-2">
          <Select value={method} onChange={(ev) => setMethod(ev.target.value as QuotePaymentMethod)}>
            {QUOTE_PAYMENT_METHODS.map((option) => <option key={option} value={option}>{paymentLabels()[option]}</option>)}
          </Select>
        </Field>
        {method === 'paypal' && <Field label={tr('Correo de PayPal')}>
          <Input type="email" maxLength={180} value={paypal} onChange={(ev) => setPaypal(ev.target.value)} />
        </Field>}
        {method === 'yappy' && <Field label={tr('Teléfono o usuario de Yappy')}>
          <Input maxLength={80} value={yappy} onChange={(ev) => setYappy(ev.target.value)} />
        </Field>}
        {international ? (
          <div data-tour="quote-wire" className="sm:col-span-2 space-y-2 rounded-xl border border-line p-3 text-sm">
            <p className="font-semibold">{BAC_INTERNATIONAL.bank} · {tr('Código SWIFT')} {BAC_INTERNATIONAL.swift}</p>
            <p className="text-muted">{tr('Usaremos el nombre del emisor como nombre completo del beneficiario.')}</p>
            <Field label={tr('Dirección del beneficiario')}>
              <Textarea value={address} maxLength={300} onChange={(ev) => setAddress(ev.target.value)} />
            </Field>
            <p className="text-ink-2">{transferNotice()}</p>
          </div>
        ) : method === 'ach' && field('bank')}
        {bankPayment && field('account')}
        {bankPayment && <Field label={tr('Tipo de cuenta')}>
          <Select value={accountType} onChange={(ev) => setType(ev.target.value as typeof accountType)}>
            <option value="savings">{typeLabel('savings')}</option>
            <option value="checking">{typeLabel('checking')}</option>
          </Select>
        </Field>}
      </div>
      <p className="my-4 flex items-center gap-2 font-semibold">
        <Icon name="quoteHours" size={18} />{tr('Servicios')}
      </p>
      {lines.map((l, i) => (
        <div key={i} data-tour="quote-service" className="mb-3 grid gap-2 sm:grid-cols-2 rounded-xl border border-line p-3 items-end">
          <Field label={tr('Servicio')}>
            <Input
              value={l.description}
              maxLength={500}
              onChange={(ev) =>
                setLines(lines.map((x, n) => (n === i ? { ...x, description: ev.target.value } : x)))
              }
            />
          </Field>
          <Field label={tr('Tarifa')}>
            <Select
              value={l.basis}
              onChange={(ev) =>
                setLines(
                  lines.map((x, n) => (n === i ? { ...x, basis: ev.target.value as typeof l.basis } : x)),
                )
              }
            >
              {Object.entries(basisLabels()).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={l.basis === 'hour' ? tr('Cantidad de horas') : l.basis === 'day' ? tr('Días') : tr('Unidades')}>
            <Input
              inputMode="decimal"
              value={l.qty}
              onChange={(ev) => setLines(lines.map((x, n) => (n === i ? { ...x, qty: ev.target.value } : x)))}
            />
          </Field>
          <Field label={rateLabel(l.basis)}>
            <MoneyInput
              aria-label={rateLabel(l.basis)}
              currency={QUOTE_CURRENCY}
              value={l.price}
              onChange={(price) => setLines(lines.map((x, n) => (n === i ? { ...x, price } : x)))}
            />
          </Field>
          {lines.length > 1 && (
            <Button variant="ghost" onClick={() => setLines(lines.filter((_, n) => n !== i))}>
              {tr('Quitar')}
            </Button>
          )}
        </div>
      ))}
      <Button
        variant="secondary"
        disabled={lines.length >= 50}
        onClick={() => setLines([...lines, blankLine])}
      >
        {tr('Agregar servicio')}
      </Button>
      <div className="grid gap-3 mt-5">
        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" role="switch" className="size-4 accent-brand" checked={includeNote} onChange={(ev) => setIncludeNote(ev.target.checked)} />
          <Icon name="quoteNote" size={17} />{tr('Nota extra')}
        </label>
        {includeNote && (
          <Field label={tr('Texto de la nota extra')}>
            <Textarea value={extraNote} maxLength={QUOTE_NOTE_LIMIT} onChange={(ev) => setExtraNote(ev.target.value)} />
          </Field>
        )}
        <Field label={tr('Condiciones de pago')}>
          <Select value={kind} onChange={(ev) => setKind(ev.target.value as typeof kind)}>
            {Object.entries(termLabels()).map(([k, text]) => (
              <option value={k} key={k}>
                {text}
              </option>
            ))}
          </Select>
        </Field>
        {kind === 'split' && (
          <Field label={tr('Porcentaje al iniciar')}>
            <Input
              type="number"
              min={0.01}
              max={99.99}
              step={0.01}
              value={percent}
              onChange={(ev) => setPercent(ev.target.value)}
            />
          </Field>
        )}
        {valid && (
          <>
            <strong>
              {tr('Total (USD)')} · {quoteMoney(amount)}
            </strong>
            <p>{paymentText(amount, terms)}</p>
          </>
        )}
        <p className="rounded-xl border border-amber/30 bg-amber/10 p-3 text-sm text-ink-2">{quoteNotice()}</p>
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{tr('Cancelar')}</Button>
        <Button disabled={!valid} onClick={() => void save()}>{tr('Guardar')}</Button>
      </div>
    </section>
  );
}
export default function Quotes() {
  const profile = useProfile();
  return (profile.country ?? 'PA') === 'PA' ? <Inventory /> : <p>{tr('Disponible solo en Panamá')}</p>;
}
function ApprovalForm({ onApprove }: { onApprove: (file: File) => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-2 w-full rounded-xl border border-line p-3">
      <Field
        label={tr('Evidencia de aprobación')}
        hint={tr('Selecciona una captura PNG o JPG, o un PDF firmado.')}
      >
        <Input
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          onChange={(ev) => setFile(ev.target.files?.[0] ?? null)}
        />
      </Field>
      <Button
        disabled={!file || busy}
        onClick={async () => {
          if (!file) return;
          setBusy(true);
          try {
            await onApprove(file);
          } finally {
            setBusy(false);
          }
        }}
      >
        {tr('Aprobar cotización')}
      </Button>
    </div>
  );
}

function CollectionForm({ quote, onClose }: { quote: Quote; onClose: () => void }) {
  const mutate = useMutate();
  const toast = useApp((s) => s.toast);
  const actor = useActor();
  const canAddMovement = useCan('tx.create');
  const accounts = useQuery((e) => quoteIncomeAccounts(e, actor.id), [actor.id]);
  const [method, setMethod] = useState<QuotePaymentMethod | ''>('');
  const [bankFee, setBankFee] = useState('');
  const [addMovement, setAddMovement] = useState(false);
  const [accountId, setAccountId] = useState(accounts.length === 1 ? accounts[0].id : '');
  const [attach, setAttach] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const labels = paymentLabels();
  const fee = method === 'international-ach' ? parseMoney(bankFee) : 0;
  const net = total(quote) - fee;
  const valid = !!method && (!attach || !!file) && Number.isSafeInteger(fee) && fee >= 0 && net >= 0 &&
    (!addMovement || (!!accountId && net > 0));
  const submit = async () => {
    if (!method || !valid) return;
    setBusy(true);
    try {
      if (attach && file && file.size > evidenceLimit) throw new Error(tr('La evidencia debe pesar como máximo 8 MB.'));
      const bytes = attach && file ? new Uint8Array(await file.arrayBuffer()) : undefined;
      const collected = mutate((e, a) => collectQuote(e, a, quote.id, method, bytes, {
        bankFee: fee,
        accountId: addMovement ? accountId : undefined,
      }), tr('Recibo generado'));
      if (!collected) return;
      onClose();
      try {
        await download(collected, 'invoice');
      } catch (err) {
        toast({ kind: 'error', title: tr('Cobro registrado. No se pudo guardar el PDF.'), body: (err as Error).message });
      }
    } catch (err) {
      toast({ kind: 'error', title: tr('Operación fallida'), body: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open title={tr('Registrar cobro')} subtitle={quote.company + ' · ' + quoteMoney(total(quote)) + ' USD'}
      onClose={() => { if (!busy) onClose(); }} width={480}
      footer={<Button disabled={!valid} loading={busy} onClick={() => void submit()}>{tr('Marcar como cobrada')}</Button>}>
      <div className="space-y-4">
        <Field label={tr('Método de pago')}>
          <Select value={method} onChange={(ev) => setMethod(ev.target.value as QuotePaymentMethod | '')}>
            <option value="">{tr('Selecciona un método de pago')}</option>
            {QUOTE_PAYMENT_METHODS.map((option) => <option value={option} key={option}>{labels[option]}</option>)}
          </Select>
        </Field>
        {method === 'international-ach' && (
          <>
            <Field label={tr('Comisión bancaria (USD)')} hint={tr('Escribe 0 si el banco no cobró comisión.')}>
              <MoneyInput currency={QUOTE_CURRENCY} value={bankFee} onChange={setBankFee} />
            </Field>
            {Number.isFinite(net) && net >= 0 && <p>{tr('Ingreso neto (USD)')} · <strong>{quoteMoney(net)}</strong></p>}
          </>
        )}
        {canAddMovement && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" disabled={!accounts.length} checked={addMovement} onChange={(ev) => setAddMovement(ev.target.checked)} />
              {tr('Agregar el ingreso neto a Movimientos')}
            </label>
            {!accounts.length && <p className="text-sm text-muted">{tr('Crea una cuenta en USD o PAB para registrar este ingreso.')}</p>}
            {addMovement && <Field label={tr('Cuenta de destino')}>
              <Select value={accountId} onChange={(ev) => setAccountId(ev.target.value)}>
                <option value="">{tr('Selecciona una cuenta')}</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency}</option>)}
              </Select>
            </Field>}
          </>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={attach} onChange={(ev) => { setAttach(ev.target.checked); setFile(null); }} />
          {tr('Adjuntar comprobante de pago')}
        </label>
        {attach ? <Field label={tr('Comprobante de pago')} hint={tr('PDF, PNG o JPG · máximo 8 MB')}>
          <Input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(ev) => setFile(ev.target.files?.[0] ?? null)} />
        </Field> : <p className="text-sm text-muted">{tr('El cobro se guardará sin comprobante.')}</p>}
      </div>
    </Modal>
  );
}

function deadlineText(quote: Quote) {
  const deadline = quoteDeadline(quote);
  if (!deadline) return null;
  const date = formatDate(deadline.date);
  const late = deadline.date < today();
  const title = deadline.kind === 'confirmation'
    ? tr('Confirmar antes del {date}', { date })
    : tr('Cobrar a más tardar el {date}', { date });
  return late ? tr('Plazo vencido · {deadline}', { deadline: title }) : title;
}

function Inventory() {
  const engine = useEngine();
  const a = useActor(),
    list = useQuery((e) => quotes(e, a), [a.id]),
    manage = useCan('income.manage'),
    mutate = useMutate(),
    confirm = useConfirm(),
    toast = useApp((s) => s.toast);
  const [editor, setEditor] = useState<Quote | null | undefined>(undefined),
    [selected, setSelected] = useState(''),
    [cancel, setCancel] = useState(false),
    [reason, setReason] = useState(''),
    [collect, setCollect] = useState(false);
  const q = list.find((v) => v.id === selected);
  const upload = async (item: Quote, file: File) => {
    try {
      if (file.size > evidenceLimit) throw new Error(tr('La evidencia debe pesar como máximo 8 MB.'));
      const bytes = new Uint8Array(await file.arrayBuffer());
      mutate((e, a) => approveQuote(e, a, item.id, bytes), tr('Cotización aprobada'));
    } catch (err) {
      toast({ kind: 'error', title: tr('Operación fallida'), body: (err as Error).message });
    }
  };
  const evidence = async (item: Quote) => {
    try {
      const { bytes, extension } = approvalEvidence(engine, a, item.id);
      await saveFile('aprobacion-' + item.id + '.' + extension, bytes, [
        { name: tr('Evidencia de aprobación'), extensions: [extension] },
      ]);
    } catch (err) {
      toast({ kind: 'error', title: tr('Operación fallida'), body: (err as Error).message });
    }
  };
  const pdf = (item: Quote, kind: QuoteDocument = 'quote') =>
    void download(item, kind).catch((err: Error) =>
      toast({ kind: 'error', title: tr('Operación fallida'), body: err.message }),
    );
  const paymentProof = async (item: Quote) => {
    try {
      const { bytes, extension } = quotePaymentProof(engine, a, item.id);
      await saveFile('comprobante-' + item.id + '.' + extension, bytes, [
        { name: tr('Comprobante de pago'), extensions: [extension] },
      ]);
    } catch (err) {
      toast({ kind: 'error', title: tr('Operación fallida'), body: (err as Error).message });
    }
  };
  const quoteDetails = q && (
        <section id="quote-details" aria-label={q.company} className="border-t border-line bg-surface-2 p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            {q.logo && <img className="h-10 max-w-28 object-contain" src={q.logo.data} alt={tr('Logo de la cotización')} />}
            <h3 className="font-semibold">{q.company}</h3>
            <span className="text-sm text-muted">{q.date} · {status(q)}</span>
          </div>
          <dl className="space-y-2">
            {q.lines.map((l, i) => (
              <div className="flex justify-between gap-3" key={i}>
                <dt>{l.description}</dt>
                <dd>
                  {l.hundredths / 100} × {quoteMoney(l.cents)} ({basisLabels()[l.basis]}) ={' '}
                  {quoteMoney(lineAmount(l.cents, l.hundredths))}
                </dd>
              </div>
            ))}
          </dl>
          <p className="my-4 font-semibold">
            {tr('Total (USD)')} · {quoteMoney(total(q))}
          </p>
          {q.companyId && <p>{tr('Número de identificación de la empresa')} · {q.companyId}</p>}
          {q.relationship && <p>{tr('Relación')} · {q.relationship}</p>}
          {q.purpose && <p>{tr('Razón')} · {q.purpose}</p>}
          {q.clientCountry && <p>{tr('País del cliente')} · {countryNames.of(q.clientCountry) ?? q.clientCountry}</p>}
          {quoteEmails(q).map((email) => <p key={email} className="break-all">{tr('Correo de contacto')} · {email}</p>)}
          {q.terms && <p>{paymentText(total(q), q.terms)}</p>}
          <p>{tr('Método de pago')} · {q.outcome.status === 'paid' && q.outcome.method ? paymentLabels()[q.outcome.method] : paymentMethod(q)}</p>
          {q.outcome.status !== 'paid' && (
            <dl className="mt-3 space-y-1 rounded-xl border border-line p-3 text-sm">
              {destinationRows(q).map(([label, value]) => (
                <div key={label} className="flex flex-wrap gap-x-2"><dt className="font-medium">{label}</dt><dd className="break-all">{value}</dd></div>
              ))}
            </dl>
          )}
          {q.outcome.status === 'paid' && q.outcome.bankFee !== undefined && q.outcome.method === 'international-ach' && (
            <div className="mt-3 space-y-1 text-sm">
              <p>{tr('Comisión bancaria (USD)')} · {quoteMoney(q.outcome.bankFee)}</p>
              <p>{tr('Ingreso neto (USD)')} · {quoteMoney(total(q) - q.outcome.bankFee)}</p>
            </div>
          )}
          <div data-tour="quote-notice" className="mt-3 space-y-2 text-sm">
            {q.extraNote && (
              <div>
                <p className="font-semibold">{tr('Nota extra')}</p>
                <p className="whitespace-pre-wrap break-words">{q.extraNote}</p>
              </div>
            )}
            {(q.validUntil || q.outcome.status === 'open') && <p>{tr('Válida hasta')} · {expires(q)}</p>}
            {deadlineText(q) && <p className="font-medium">{deadlineText(q)}</p>}
            {q.outcome.status === 'open' && (
              <p className="rounded-xl border border-amber/30 bg-amber/10 p-3 text-ink-2">{quoteNotice()}</p>
            )}
          </div>
          {q.approvedOn && (
            <Button variant="secondary" onClick={() => void evidence(q)}>
              {tr('Evidencia de aprobación')}
            </Button>
          )}
          {q.outcome.status === 'cancelled' && (
            <p>
              {tr('Motivo')} · {q.outcome.reason}
            </p>
          )}
          {q.outcome.status === 'paid' && (
            <p>
              {tr('Recibo')} · {q.outcome.receiptId} · {q.outcome.paidOn}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {manage && q.outcome.status === 'approved' && (
              <Button variant="secondary" onClick={() => confirm.ask({
                title: tr('¿Quitar la evidencia y editar la cotización?'),
                body: tr('La cotización volverá a Pendiente y necesitará una nueva aprobación.'),
                confirmLabel: tr('Quitar evidencia y editar'),
                onConfirm: () => {
                  const pending = mutate((e, a) => removeQuoteApproval(e, a, q.id));
                  if (pending) setEditor(pending);
                },
              })}>{tr('Quitar evidencia y editar')}</Button>
            )}
            <Button variant="secondary" icon="download" onClick={() => pdf(q)}>
              {q.outcome.status === 'paid' ? tr('Cotización pagada PDF') : tr('Cotización PDF')}
            </Button>
            {q.outcome.status !== 'cancelled' && (
              <Button variant="secondary" icon="download" onClick={() => pdf(q, 'invoice')}>
                {q.outcome.status === 'paid' ? tr('Factura de cobro recibido PDF') : tr('Factura de servicios PDF')}
              </Button>
            )}
            {q.outcome.status === 'paid' && <Button icon="download" onClick={() => pdf(q, 'receipt')}>{tr('Recibo PDF')}</Button>}
            {q.outcome.status === 'paid' && q.outcome.hasProof && (
              <Button variant="secondary" icon="download" onClick={() => void paymentProof(q)}>{tr('Descargar comprobante de pago')}</Button>
            )}
            {manage && q.outcome.status === 'paid' && (
              <Button variant="secondary" onClick={() => confirm.ask({
                title: tr('¿Marcar como no cobrada?'),
                body: q.outcome.status === 'paid' && q.outcome.transactionId
                  ? tr('La cotización volverá a Aprobada y se eliminará el ingreso vinculado de Movimientos.')
                  : tr('La cotización volverá a Aprobada. Se quitarán el recibo y el comprobante del cobro actual.'),
                confirmLabel: tr('Marcar como no cobrada'),
                onConfirm: () => mutate((e, a) => undoQuoteCollection(e, a, q.id), tr('Cobro revertido')),
              })}>{tr('Marcar como no cobrada')}</Button>
            )}
            {manage && q.outcome.status === 'approved' && (
              <Button onClick={() => setCollect(true)}>
                {tr('Marcar como cobrada')}
              </Button>
            )}
            {manage && q.outcome.status === 'open' && (
              <>
                {expires(q) >= today() ? (
                  <ApprovalForm key={q.id} onApprove={(file) => upload(q, file)} />
                ) : (
                  <p>{tr('Cotización vencida. Edítala para renovar su vigencia.')}</p>
                )}
                <Button variant="secondary" onClick={() => setEditor(q)}>
                  {tr('Editar')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setReason('');
                    setCancel(true);
                  }}
                >
                  {tr('Cancelar cotización')}
                </Button>
              </>
            )}
          </div>
        </section>
  );
  return (
    <div>
      <PageHeader
        title={tr('El Cotizador')}
        subtitle={tr('Inventario de cotizaciones y recibos')}
        actions={
          manage && (
            <Button icon="plus" onClick={() => { setSelected(''); setEditor(null); }}>
              {tr('Nueva cotización')}
            </Button>
          )
        }
      />
      {editor === null && <Editor onClose={() => setEditor(undefined)} />}
      <Card className="p-4">
        {!list.length ? (
          <p>{tr('Aún no tienes cotizaciones.')}</p>
        ) : (
          list.map((v) => (
            <Fragment key={v.id}>
            <button
              className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-line p-3 text-left"
              aria-expanded={selected === v.id}
              aria-controls={selected === v.id && !editor ? 'quote-details' : undefined}
              onClick={() => {
                setEditor(undefined);
                setSelected(selected === v.id ? '' : v.id);
              }}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon name={v.internationalTransfer ? 'wireGlobe' : 'quoteSheet'} size={19} className="shrink-0 text-brand" />
                <span className="min-w-0">
                  <span className="block truncate">{v.company}</span>
                  <small className="block text-muted">{v.date} · {status(v)}</small>
                  <small className="block text-muted">{deadlineText(v)}</small>
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <strong>{quoteMoney(total(v))}</strong>
                <span className="text-sm font-medium text-brand">{selected === v.id ? tr('Cerrar cotización') : tr('Ver cotización')}</span>
              </span>
            </button>
            {selected === v.id && (editor
              ? <Editor key={editor.id} quote={editor} onClose={() => setEditor(undefined)} />
              : quoteDetails)}
            </Fragment>
          ))
        )}
      </Card>
      {q?.outcome.status === 'approved' && collect && <CollectionForm quote={q} onClose={() => setCollect(false)} />}
      {q && cancel && (
        <Modal
          open
          title={tr('Cancelar cotización')}
          onClose={() => setCancel(false)}
          footer={
            <Button
              disabled={!reason.trim()}
              onClick={() => {
                if (mutate((e, a) => closeQuote(e, a, q.id, reason))) setCancel(false);
              }}
            >
              {tr('Confirmar')}
            </Button>
          }
        >
          <Field label={tr('Motivo')}>
            <Input autoFocus maxLength={180} value={reason} onChange={(ev) => setReason(ev.target.value)} />
          </Field>
        </Modal>
      )}
      {confirm.node}
    </div>
  );
}
