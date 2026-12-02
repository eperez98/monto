import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { Button, Card } from '../../components/ui';
import { daysInMonth, formatDate, fromISO, startOfMonth, toISO, weekdayShort } from '../../lib/dates';
import { tr } from '../../lib/i18n';

export type ExpenseView = 'payments' | 'calendar';
type CalendarBill = { day?: number; paid?: boolean };

export function expenseDay(month: string, dueDay?: number, payday?: number | null) {
  const day = dueDay ?? payday;
  if (day == null) return undefined;
  const first = fromISO(startOfMonth(month));
  return Math.min(day, daysInMonth(first.getFullYear(), first.getMonth()));
}

export function ExpenseCalendar({ month, bills, children }: { month: string; bills: CalendarBill[]; children: (day?: number) => ReactNode }) {
  const [selected, setSelected] = useState<number>();
  const first = fromISO(startOfMonth(month));
  const leading = (first.getDay() + 6) % 7;
  const count = daysInMonth(first.getFullYear(), first.getMonth());
  const weekdays = Array.from({ length: 7 }, (_, i) => weekdayShort((i + 1) % 7));
  const dateFor = (day: number) => formatDate(toISO(new Date(first.getFullYear(), first.getMonth(), day)), 'long');

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <Card hover={false} className="p-3 sm:p-4">
        <div className="grid grid-cols-7 text-center">
          {weekdays.map((day) => <span key={day} className="pb-2 text-xs font-medium text-muted">{day}</span>)}
          {Array.from({ length: leading }, (_, i) => <span key={`empty-${i}`} aria-hidden="true" />)}
          {Array.from({ length: count }, (_, i) => {
            const day = i + 1;
            const onDay = bills.filter((bill) => bill.day === day);
            const hasPaid = onDay.some((bill) => bill.paid);
            const hasPending = onDay.some((bill) => !bill.paid);
            return (
              <button key={day} type="button" aria-pressed={selected === day}
                aria-label={tr('{date} · {n} gastos', { date: dateFor(day), n: onDay.length })}
                onClick={() => setSelected(selected === day ? undefined : day)}
                className={clsx('m-px grid min-h-11 grid-rows-[1fr_6px] place-items-center rounded-lg border p-1 text-sm font-medium hover:border-brand focus-visible:outline-2 focus-visible:outline-brand sm:min-h-14',
                  selected === day ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink')}>
                {day}
                <span className="flex gap-1" aria-hidden="true">
                  {hasPending && <span className="size-1.5 rounded-full bg-amber" />}
                  {hasPaid && <span className="size-1.5 rounded-full bg-emerald" />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber" />{tr('Pendiente')}</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald" />{tr('Pagado')}</span>
        </div>
      </Card>
      <section className="min-w-0 space-y-3" aria-label={tr('Agenda del mes')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold" aria-live="polite">{selected ? dateFor(selected) : tr('Agenda del mes')}</h2>
          {selected && <Button size="sm" variant="ghost" onClick={() => setSelected(undefined)}>{tr('Ver todo el mes')}</Button>}
        </div>
        {children(selected)}
      </section>
    </div>
  );
}
