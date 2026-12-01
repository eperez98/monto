import { useState } from 'react';
import clsx from 'clsx';
import { Button, Card, Input, Modal, Money, MoneyInput, PageHeader, Segmented, Select, IconButton } from '../../components/ui';
import { useActor, useCan, useMutate, useProfile, useQuery } from '../../hooks/useDb';
import { correctPlanPayment, getExpensePlan, getPlanPaid, listIncomeSources, memberMonthlyIncome, saveExpensePlan, setPlanPaid } from '../../db/repo/planning';
import { getTransaction } from '../../db/repo/finance';
import type { Transaction } from '../../db/types';
import { listMembers } from '../../db/repo/core';
import { ExpensePlanner } from './ExpensePlanner';
import { paymentOrder, planSummary, type PlanItem, type PlanSummary } from '../../domain/plan';
import { centsToInput, parseMoney, type Currency } from '../../lib/money';
import { addMonths, formatDate, formatMonth, monthKey, today } from '../../lib/dates';
import { tr } from '../../lib/i18n';
import { ExpenseCalendar, expenseDay, type ExpenseView } from './ExpenseCalendar';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const JOINT = '__joint__';

/** Payday of a member paid once a month (also hourly workers paid monthly), or null. */
function monthlyPayDay(sources: ReturnType<typeof listIncomeSources>): number | null {
  const c = sources.map((s) => s.config).find((c) => c.frequency === 'monthly' || (c.frequency === 'hourly' && c.schedule === 'monthly'));
  return c ? c.payDay1 ?? 30 : null;
}

export default function Plan() {
  const actor = useActor();
  const profile = useProfile();
  const members = useQuery((e) => listMembers(e));
  const partner = members.find((m) => m.id !== actor.id);
  const couple = profile.mode === 'couple' && !!partner;
  const [chosenMonth, setChosenMonth] = useState<string>();
  const currentMonth = monthKey(today());
  const month = chosenMonth ?? currentMonth;
  const shiftMonth = (offset: number) => setChosenMonth(monthKey(addMonths(`${month}-01`, offset)));
  const [view, setView] = useState<string>(actor.id);
  const [expenseView, setExpenseView] = useState<ExpenseView>('payments');
  return (
    <>
      <PageHeader title={tr('Gastos mensuales')}
        actions={couple && <Segmented layoutId="plan-member" value={view} onChange={setView}
          options={[{ value: actor.id, label: tr('Mi plan') }, { value: partner.id, label: tr('Plan de {name}', { name: partner.name.split(' ')[0] }) }, { value: JOINT, label: tr('En conjunto') }]} />} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="theme-month-control inline-flex items-center rounded-2xl border border-line bg-surface px-1">
          <IconButton icon="chevronLeft" label={tr('Mes anterior')} onClick={() => shiftMonth(-1)} />
          <h2 aria-live="polite" className="min-w-32 px-2 text-center text-sm font-semibold text-ink">{formatMonth(month)}</h2>
          <IconButton icon="chevronRight" label={tr('Mes siguiente')} onClick={() => shiftMonth(1)} />
        </div>
        {month !== currentMonth && <Button size="sm" variant="ghost" onClick={() => setChosenMonth(undefined)}>{tr('Volver al mes actual')}</Button>}
        <Segmented className="sm:ml-auto" value={expenseView} onChange={setExpenseView} options={[
          { value: 'payments', label: tr('Próximos pagos') },
          { value: 'calendar', label: tr('Calendario') },
        ]} />
      </div>
      {view === JOINT && couple
        ? <JointPlan month={month} view={expenseView} memberIds={members.map((m) => m.id)} names={Object.fromEntries(members.map((m) => [m.id, m.name.split(' ')[0]]))} currency={profile.primaryCurrency} />
        : <MemberPlan key={`${view}:${month}`} month={month} view={expenseView} memberId={couple ? view : actor.id} currency={profile.primaryCurrency} />}
    </>
  );
}

function MemberPlan({ memberId, month, view, currency: cur }: { memberId: string; month: string; view: ExpenseView; currency: Currency }) {
  const actor = useActor();
  const mutate = useMutate();
  const own = memberId === actor.id;
  const canIncome = useCan('income.manage');
  const canMembers = useCan('member.manage');
  const canEdit = own ? canIncome : canMembers;
  const saved = useQuery((e) => getExpensePlan(e, memberId, month), [memberId, month]);
  const income = useQuery((e) => memberMonthlyIncome(e, memberId), [memberId]);
  const payDay = useQuery((e) => monthlyPayDay(listIncomeSources(e, memberId)), [memberId]);
  const paid = useQuery((e) => getPlanPaid(e, memberId, month), [memberId, month]);
  const movements = useQuery((e) => {
    const links = getPlanPaid(e, memberId, month);
    return new Map(Object.entries(links).flatMap(([name, link]) => {
      const tx = link.paid && link.txId ? getTransaction(e, link.txId) : undefined;
      return tx?.type === 'expense' && tx.memberId === memberId ? [[name, tx] as const] : [];
    }));
  }, [memberId, month]);
  const [wizard, setWizard] = useState(false);
  const [adding, setAdding] = useState<{ name: string; amount: string; dueDay: string } | null>(null);
  const [correction, setCorrection] = useState<{ name: string; tx: Transaction; amount: string } | null>(null);

  const store = (items: PlanItem[], msg?: string) => (canEdit ? mutate((e, a) => saveExpensePlan(e, a, items, memberId, month), msg) : undefined);
  const patch = (name: string, p: Partial<PlanItem>, msg?: string) => store(saved.map((i) => (i.name === name ? { ...i, ...p } : i)), msg);
  const markPaid = (item: PlanItem, isPaid: boolean, deduct: boolean) => mutate((e, a) => setPlanPaid(e, a, { name: item.name, amount: item.amount, kind: item.kind }, { paid: isPaid, deduct, memberId, month }),
    !isPaid ? tr('Marcado como pendiente') : deduct ? tr('Pago registrado y descontado del saldo') : tr('Marcado como pagado'));

  if (!saved.length && !canEdit) return <p className="text-sm text-muted">{tr('Sin gastos planificados para este mes.')}</p>;

  if (!saved.length) {
    return (
      <Card hover={false} className="p-6 max-w-[760px]">
        <ExpensePlanner key={memberId} income={income} currency={cur} initial={[]} onFinish={(items) => { store(items, tr('Plan mensual guardado')); }} />
      </Card>
    );
  }

  const steps = paymentOrder(income, payDay ?? 1, saved);
  const sum = planSummary(income, saved);
  const bills = steps.map((s) => ({ ...s, day: expenseDay(month, s.dueDay, payDay), paid: !!paid[s.name]?.paid }));
  const pendingBills = bills.filter((bill) => !bill.paid);
  const paidBills = bills.filter((bill) => bill.paid);
  const pending = pendingBills.reduce((total, bill) => total + bill.amount, 0);
  const add = () => {
    if (!adding) return;
    const v = parseMoney(adding.amount || '0');
    const name = adding.name.trim();
    if (!name || Number.isNaN(v) || v <= 0) return;
    if (store([...saved.filter((i) => i.name !== name), { name, amount: v, dueDay: adding.dueDay ? Number(adding.dueDay) : undefined }], tr('Gasto agregado')) !== undefined) setAdding(null);
  };

  const renderBill = (s: (typeof bills)[number]) => {
    const st = paid[s.name];
    const movement = movements.get(s.name);
    return (
      <li key={s.name} className="space-y-2 border-t border-line px-2 py-3 first:border-t-0 sm:px-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-1 basis-36 items-center gap-2">
            <span className={clsx('shrink-0 rounded-md px-2 py-1 text-xs font-semibold', st?.paid ? 'bg-emerald-soft text-emerald' : 'bg-amber-soft text-amber')}>
              {s.dueDay && s.day ? formatDate(`${month}-${String(s.day).padStart(2, '0')}`, 'day') : payDay ? tr('Al cobrar') : tr('Sin fecha')}
            </span>
            <span className="min-w-0 break-words text-sm font-semibold">{s.name}</span>
          </div>
          <Money cents={s.amount} currency={cur} className="shrink-0 text-sm font-semibold" />
          {canEdit && <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-line px-2 text-xs font-medium">
            <input type="checkbox" aria-label={tr('Pagado')} className="size-4 accent-brand" checked={!!st?.paid} onChange={(e) => markPaid(s, e.target.checked, false)} />
            {st?.paid ? tr('Pagado') : tr('Marcar como pagado')}
          </label>}
        </div>
        {canEdit && <details className="text-xs text-ink-2">
          <summary className="w-fit cursor-pointer py-1 font-medium text-brand">{tr('Editar gasto')}</summary>
          <p className={clsx('mt-1', s.short ? 'text-coral' : 'text-muted')}>
            {s.short ? tr('No alcanza: faltan') : tr('Quedan')}{' '}<Money cents={Math.abs(s.balanceAfter)} currency={cur} />
          </p>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <AmountField key={s.amount} cents={s.amount} currency={cur} disabled={!!movement} label={tr('Monto de {name}', { name: s.name })} onCommit={(v) => patch(s.name, { amount: v }, tr('Monto actualizado'))} />
            <Select aria-label={tr('Vence el día')} value={s.dueDay ?? ''} onChange={(e) => patch(s.name, { dueDay: e.target.value ? Number(e.target.value) : undefined }, tr('Fecha de pago guardada'))}>
              <option value="">{payDay ? tr('Al cobrar') : tr('Sin fecha')}</option>
              {DAYS.map((d) => <option key={d} value={d}>{tr('Día {d}', { d })}</option>)}
            </Select>
            <IconButton icon="trash" label={tr('Quitar {name}', { name: s.name })} size={32} onClick={() => store(saved.filter((i) => i.name !== s.name), tr('Gasto quitado'))} />
          </div>
        </details>}
        {movement && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
            <span>{tr('Importe pagado')}{' '}<Money cents={movement.amount} currency={movement.currency} /></span>
            {canEdit && <Button size="sm" variant="ghost" onClick={() => setCorrection({ name: s.name, tx: movement, amount: centsToInput(movement.amount) })}>{tr('Corregir pago')}</Button>}
          </div>
        )}
        {canEdit && st?.paid && <label className="inline-flex items-center gap-2 text-xs text-ink-2 cursor-pointer"><input type="checkbox" role="switch" className="size-4 accent-brand" checked={!!st.txId} onChange={(e) => markPaid(s, true, e.target.checked)} />{tr('Descontar del saldo actual')}</label>}
      </li>
    );
  };

  const renderBills = (day?: number) => {
    const visiblePending = pendingBills.filter((bill) => day === undefined || bill.day === day);
    const visiblePaid = paidBills.filter((bill) => day === undefined || bill.day === day);
    return (
      <div className="space-y-3">
        {visiblePending.length > 0 ? (
          <ol className="rounded-2xl border border-line bg-surface p-2" aria-label={tr('Gastos pendientes')}>
            {visiblePending.map(renderBill)}
          </ol>
        ) : <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">{tr('No hay gastos pendientes.')}</p>}
        {visiblePaid.length > 0 && (
          <details className="rounded-2xl border border-line bg-surface p-4">
            <summary className="cursor-pointer text-sm font-semibold">{tr('Gastos pagados ({n})', { n: visiblePaid.length })}</summary>
            <ul className="mt-2">{visiblePaid.map(renderBill)}</ul>
          </details>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PlanResult sum={sum} currency={cur} />
      {canEdit && <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">{tr('Los cambios se guardan solo para el mes seleccionado.')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" icon="edit" onClick={() => setWizard(true)}>{tr('Preguntar uno por uno')}</Button>
          <Button size="sm" icon="plus" onClick={() => setAdding({ name: '', amount: '', dueDay: '' })}>{tr('Agregar gasto')}</Button>
        </div>
      </div>}
      {view === 'calendar' ? (
        <ExpenseCalendar month={month} bills={bills}>{renderBills}</ExpenseCalendar>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section className="min-w-0 space-y-3">
            <h2 className="text-base font-semibold">{tr('Próximos pagos')}</h2>
            {renderBills()}
          </section>
          <Card hover={false} className="min-w-0 space-y-3 p-4">
            <h2 className="text-base font-semibold">{tr('Estado del mes')}</h2>
            <div className="flex items-center gap-2">
              <progress aria-label={tr('Gastos pagados')} className="block h-2 min-w-0 flex-1 accent-emerald" max={Math.max(1, sum.expenses)} value={sum.expenses - pending} />
              <span aria-hidden="true" className="num text-xs">{Math.round((sum.expenses - pending) * 100 / Math.max(1, sum.expenses))}%</span>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex flex-wrap justify-between gap-1"><dt>{tr('Pagado')}</dt><dd><Money cents={sum.expenses - pending} currency={cur} className="font-semibold text-emerald" /></dd></div>
              <div className="flex flex-wrap justify-between gap-1"><dt>{tr('Por pagar')}</dt><dd><Money cents={pending} currency={cur} className="font-semibold text-amber" /></dd></div>
            </dl>
            <p className="text-xs text-muted">{tr('Pagados {n} de {total}', { n: paidBills.length, total: bills.length })}</p>
            {payDay && <p className="border-t border-line pt-3 text-xs text-muted">{tr('Tu día de cobro es el {d}.', { d: payDay })}</p>}
          </Card>
        </div>
      )}
      <Modal open={!!adding} onClose={() => setAdding(null)} title={tr('Agregar gasto')} icon="plus" width={440}>
        {adding && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <label className="block space-y-1 text-sm"><span>{tr('Nombre del gasto')}</span>
            <Input autoFocus required value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
          </label>
          <label className="block space-y-1 text-sm"><span>{tr('Monto del gasto nuevo')}</span>
            <MoneyInput currency={cur} value={adding.amount} onChange={(amount) => setAdding({ ...adding, amount })} />
          </label>
          <label className="block space-y-1 text-sm"><span>{tr('Vence el día')}</span>
            <Select value={adding.dueDay} onChange={(e) => setAdding({ ...adding, dueDay: e.target.value })}>
              <option value="">{payDay ? tr('Al cobrar') : tr('Sin fecha')}</option>
              {DAYS.map((day) => <option key={day} value={day}>{tr('Día {d}', { d: day })}</option>)}
            </Select>
          </label>
          <Button type="submit">{tr('Agregar')}</Button>
        </form>}
      </Modal>
      <Modal open={wizard} onClose={() => setWizard(false)} title={tr('Revisar gastos uno por uno')} icon="savings" width={760}>
        <ExpensePlanner key={String(wizard)} income={income} currency={cur} initial={saved} onFinish={(items) => { store(items, tr('Plan mensual guardado')); setWizard(false); }} />
      </Modal>
      <Modal open={!!correction} onClose={() => setCorrection(null)} title={tr('Corregir pago')} icon="edit" width={440}>
        {correction && (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            const amount = parseMoney(correction.amount);
            if (!Number.isFinite(amount) || amount <= 0) return;
            if (mutate((e, a) => correctPlanPayment(e, a, memberId, month, correction.name, amount), tr('Pago corregido')) !== undefined) setCorrection(null);
          }}>
            <p className="text-sm text-ink-2">{correction.name}</p>
            <label className="block space-y-2 text-sm">
              <span>{tr('Importe pagado')}</span>
              <MoneyInput autoFocus currency={correction.tx.currency} value={correction.amount} onChange={(amount) => setCorrection({ ...correction, amount })} />
            </label>
            <p className="text-xs text-muted">{tr('Se actualizarán el gasto del mes, el movimiento y el saldo de la cuenta.')}</p>
            <Button type="submit" disabled={!(parseMoney(correction.amount) > 0)}>{tr('Guardar')}</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}

/** Amount input that saves when it loses focus (not on every keystroke). */
function AmountField({ cents, currency, disabled, label, onCommit }: { cents: number; currency: Currency; disabled: boolean; label: string; onCommit: (v: number) => void }) {
  const [value, setValue] = useState(centsToInput(cents));
  const commit = () => { const v = parseMoney(value || '0'); if (!Number.isNaN(v) && v > 0 && v !== cents) onCommit(v); else setValue(centsToInput(cents)); };
  if (disabled) return <Money cents={cents} currency={currency} className="self-center text-[18px] font-semibold" />;
  return (
    <span onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}>
      <MoneyInput currency={currency} value={value} onChange={setValue} aria-label={label} />
    </span>
  );
}

function JointPlan({ memberIds, names, month, view, currency: cur }: { month: string; view: ExpenseView; memberIds: string[]; names: Record<string, string>; currency: Currency }) {
  const data = useQuery((e) => memberIds.map((id) => ({
    id, items: getExpensePlan(e, id, month), income: memberMonthlyIncome(e, id),
    paid: getPlanPaid(e, id, month), payday: monthlyPayDay(listIncomeSources(e, id)),
  })), [memberIds.join(), month]);
  const income = data.reduce((a, d) => a + d.income, 0);
  const items = data.flatMap((d) => d.items.map((i) => ({
    ...i, owner: d.id, day: expenseDay(month, i.dueDay, d.payday), paid: !!d.paid[i.name]?.paid,
  }))).sort((a, b) => (a.day ?? 32) - (b.day ?? 32));
  const sum = planSummary(income, items);
  const renderBills = (day?: number) => {
    const visible = items.filter((bill) => day === undefined || bill.day === day);
    if (!visible.length) return <p className="text-sm text-muted">{tr('Sin gastos planificados.')}</p>;
    return (
      <ul className="rounded-2xl border border-line bg-surface p-2" aria-label={tr('Gastos de los dos')}>
        {visible.map((bill) => (
          <li key={`${bill.owner}:${bill.name}`} className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-3 first:border-t-0">
            <div>
              <p className="text-sm font-semibold">{bill.name}</p>
              <p className="text-xs text-muted">{names[bill.owner]} · {bill.day ? tr('Día {d}', { d: bill.day }) : tr('Sin fecha')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={clsx('text-xs', bill.paid ? 'text-emerald' : 'text-amber')}>{bill.paid ? tr('Pagado') : tr('Pendiente')}</span>
              <Money cents={bill.amount} currency={cur} className="text-sm font-semibold" />
            </div>
          </li>
        ))}
      </ul>
    );
  };
  return (
    <div className="space-y-4">
      <PlanResult sum={sum} currency={cur} />
      <p className="text-xs text-muted">{tr('Los ingresos y gastos de los dos, sumados. Para editar, abre el plan de cada uno.')}</p>
      {view === 'calendar'
        ? <ExpenseCalendar key={month} month={month} bills={items}>{renderBills}</ExpenseCalendar>
        : renderBills()}
    </div>
  );
}

function PlanResult({ sum, currency }: { sum: PlanSummary; currency: Currency }) {
  return (
    <Card hover={false}>
      <dl className="grid grid-cols-2 overflow-hidden rounded-[inherit] sm:grid-cols-3" aria-label={tr('Resultado del mes')}>
        <div className="px-3 py-4 sm:px-5">
          <dt className="text-xs text-ink-2">{tr('Ingreso mensual neto')}</dt>
          <dd><Money cents={sum.income} currency={currency} className="text-xl font-semibold" /></dd>
        </div>
        <div className="border-l border-line px-3 py-4 sm:px-5">
          <dt className="text-xs text-ink-2">{tr('Gastos del mes')}</dt>
          <dd><Money cents={sum.expenses} currency={currency} className="text-xl font-semibold" /></dd>
        </div>
        <div className={clsx('col-span-2 px-3 py-4 sm:col-span-1 sm:px-5', sum.remaining < 0 ? 'bg-coral-soft text-coral' : 'bg-emerald-soft text-emerald')}>
          <dt className="text-xs font-medium">{sum.remaining < 0 ? tr('Déficit estimado') : tr('Ahorro estimado')}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-2">
            <Money cents={Math.abs(sum.remaining)} currency={currency} className="text-xl font-semibold" />
            {sum.remaining > 0 && <span className="num text-xs font-medium">({Math.round(sum.savingsRate)}%)</span>}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
