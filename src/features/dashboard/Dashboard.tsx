import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { useApp } from '../../store/app';
import { useActor, useCan, useMutate, useProfile, useQuery, useScope } from '../../hooks/useDb';
import { useRange } from '../../hooks/useRange';
import { alerts, balances, balancesByOwner, expensesByCategory, monthlySeries, totals, upcoming } from '../../db/repo/analytics';
import { getPrefs, listMembers, setPrefs } from '../../db/repo/core';
import { listAccounts, listTransactions, TX_TYPE_LABEL } from '../../db/repo/finance';
import { listGoals } from '../../db/repo/planning';
import { Card, CardHeader, Money, EmptyState, Button, Segmented, useMotionOK } from '../../components/ui';
import { IncomeExpenseBars, CategoryDonut } from '../../components/charts';
import { Icon } from '../../icons';
import { combined, formatMoney, pct, zeroTotals } from '../../lib/money';
import { daysInMonth, diffDays, formatDate, today } from '../../lib/dates';
import { buildStories, dailyAllowance, type StoryRoute } from '../../domain/overview';
import { savingsRate } from '../../domain/insights';
import { lang, tr } from '../../lib/i18n';
import { resolveCards, type DashCard } from '../../domain/dashboardCards';
import { showRecapCard } from '../../domain/monthRecap';
import { MonthRecapCard } from './MonthRecap';
import { CardsCustomizer } from './CardsCustomizer';

export type DashboardStyle = 'today' | 'stories' | 'calm';

function useDashData() {
  const profile = useProfile();
  const actor = useActor();
  const sf = useScope();
  const { range, prev, label } = useRange();
  const cur = profile.primaryCurrency;
  const visibleTo = profile.mode === 'individual' ? undefined : sf.scope === 'personal' ? actor.id : undefined;
  const t = useQuery((e) => totals(e, range, sf), [range, sf]);
  // Household view: a couple adds up every account; a family only the shared ones.
  const bal = useQuery((e) => balances(e, visibleTo, profile.mode === 'family' && sf.scope === 'family'), [visibleTo, sf.scope, profile.mode]);
  const series = useQuery((e) => monthlySeries(e, 6, sf), [sf]);
  const cats = useQuery((e) => expensesByCategory(e, range, sf), [range, sf]);
  const prevCats = useQuery((e) => expensesByCategory(e, prev, sf), [prev, sf]);
  const bills = useQuery((e) => upcoming(e, sf, 30).filter((u) => u.kind !== 'income'), [sf]);
  const goals = useQuery((e) => listGoals(e, sf).filter((g) => !g.completedAt), [sf]);
  const al = useQuery((e) => alerts(e, sf), [sf]);
  const hasTx = useQuery((e) => listTransactions(e, { scope: sf, limit: 1 }).length > 0, [sf]);
  const hasAccounts = useQuery((e) => listAccounts(e).length > 0);
  return { cur, sf, range, label, t, bal, series, cats, prevCats, bills, goals, al, hasTx, hasAccounts, available: combined(bal.available, cur) };
}
type Data = ReturnType<typeof useDashData>;

function QuickActions() {
  const openTx = useApp((s) => s.openTx);
  const go = useApp((s) => s.go);
  if (!useCan('tx.create')) return null;
  const items: Array<[string, string, () => void]> = [
    ['arrowDownLeft', tr('Gasto'), () => openTx('expense')], ['arrowUpRight', tr('Ingreso'), () => openTx('income')],
    ['transfer', tr('Transferir'), () => openTx('transfer')], ['savings', tr('Gastos mensuales'), () => go('plan')],
  ];
  return (
    <div className="flex flex-wrap gap-2" data-tour="quick">
      {items.map(([icon, label, onClick]) => (
        <button key={label} onClick={onClick} className="inline-flex items-center gap-2.5 h-11 pl-1.5 pr-4 rounded-full bg-surface border border-line/70 text-[13px] font-medium text-ink hover:border-brand/40 hover:bg-brand-soft/40 transition active:scale-[0.97]">
          <span className="grid place-items-center size-8 rounded-full bg-brand-soft text-brand"><Icon name={icon} size={16} strokeWidth={2} /></span>{label}
        </button>
      ))}
    </div>
  );
}

/** The one chart, with a switch instead of several charts at once. */
function ChartCard({ d, delay = 0 }: { d: Data; delay?: number }) {
  const [view, setView] = useState<'flow' | 'cats'>('flow');
  return (
    <Card delay={delay} hover={false}>
      <CardHeader title={view === 'flow' ? tr('Ingresos y gastos') : tr('Distribución de gastos')} subtitle={view === 'flow' ? tr('Últimos 6 meses') : d.label}
        action={<Segmented size="sm" layoutId="dash-chart" value={view} onChange={setView} options={[{ value: 'flow', label: tr('Meses') }, { value: 'cats', label: tr('Categorías') }]} />} />
      {view === 'flow' ? (
        <div className="px-3 pb-3">{d.series.some((s) => s.income || s.expense) ? <IncomeExpenseBars data={d.series} currency={d.cur} /> : <EmptyState icon="reports" title={tr('Aún no hay datos')} body={tr('Registra ingresos y gastos para ver tu evolución.')} />}</div>
      ) : d.cats.length ? (
        <div className="flex flex-wrap items-center gap-6 p-5 pt-3">
          <CategoryDonut data={d.cats.slice(0, 7)} currency={d.cur} size={180} />
          <ul className="flex-1 min-w-[200px] space-y-2">
            {d.cats.slice(0, 5).map((c) => (
              <li key={c.categoryId} className="flex items-center gap-2 text-[12.5px]">
                <span className="size-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                <span className="truncate text-ink-2">{c.name}</span>
                <span className="ml-auto text-muted num">{pct(c.amount, d.t.expense || 1).toFixed(0)}%</span>
                <Money cents={c.amount} currency={d.cur} compact className="w-20 text-right font-semibold" />
              </li>
            ))}
          </ul>
        </div>
      ) : <EmptyState icon="budget" title={tr('Sin gastos en este periodo')} body={tr('Cuando registres gastos verás aquí su distribución por categoría.')} />}
    </Card>
  );
}

function PendingCard({ d, delay = 0, title = tr('Próximos pagos') }: { d: Data; delay?: number; title?: string }) {
  const go = useApp((s) => s.go);
  return (
    <Card delay={delay} hover={false} className="h-full">
      <CardHeader title={title} subtitle={tr('Pagos de los próximos 30 días')} action={<Button variant="ghost" size="sm" onClick={() => go('calendar')}>{tr('Ver calendario')}</Button>} />
      <ul className="divide-y divide-line/70 px-4 pb-3 pt-2 sm:px-5">
        {d.bills.slice(0, 4).map((n) => (
          <li key={`${n.kind}:${n.ref}:${n.date}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
            <div className="flex min-w-0 flex-1 basis-28 items-center gap-2.5">
              <Icon name="calendar" size={17} className="text-amber" />
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-ink">{n.title}</p>
                <p className="text-xs text-ink-2">{formatDate(n.date, 'day')}</p>
              </div>
            </div>
            <Money cents={n.amount} currency={n.currency} className="shrink-0 text-sm font-semibold" />
          </li>
        ))}
        {!d.bills.length && <li className="py-4 text-[12.5px] text-muted">{tr('No tienes pagos programados. ¡Todo tranquilo!')}</li>}
      </ul>
    </Card>
  );
}

function RecentActivityCard({ d, delay }: { d: Data; delay: number }) {
  const go = useApp((s) => s.go);
  const { from, to } = d.range;
  const movements = useQuery((e) => listTransactions(e, { from, to, scope: d.sf, limit: 4 }), [from, to, d.sf]);
  return (
    <Card delay={delay} hover={false} className="h-full">
      <CardHeader title={tr('Actividad reciente')} subtitle={d.label}
        action={<Button variant="ghost" size="sm" onClick={() => go('transactions')}>{tr('Ver movimientos')}</Button>} />
      <ul className="divide-y divide-line/70 px-4 pb-3 pt-2 sm:px-5" aria-label={tr('Actividad reciente')}>
        {movements.map((tx) => {
          const outgoing = tx.type === 'expense' || tx.type === 'loan_payment';
          const neutral = tx.type === 'transfer' || tx.type === 'card_payment';
          return (
            <li key={tx.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
              <div className="flex min-w-0 flex-1 basis-32 items-center gap-2.5">
                <span className={clsx('grid size-8 shrink-0 place-items-center rounded-xl', outgoing || neutral ? 'bg-surface-3 text-ink-2' : 'bg-emerald-soft text-emerald')}>
                  <Icon name={neutral ? 'transactions' : outgoing ? 'arrowUpRight' : 'arrowDownLeft'} size={16} />
                </span>
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-ink">{tx.description}</p>
                  <p className="text-xs text-muted">{formatDate(tx.date, 'day')} · {TX_TYPE_LABEL[tx.type]}</p>
                </div>
              </div>
              <Money cents={outgoing ? -tx.amount : tx.amount} currency={tx.currency} sign={!neutral}
                className={clsx('shrink-0 text-sm font-semibold', !outgoing && !neutral && 'text-emerald')} />
            </li>
          );
        })}
        {!movements.length && <li className="py-4 text-[12.5px] text-muted">{tr('Sin movimientos registrados en este período.')}</li>}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------------ Capas tranquilas
function GoalsCard({ d, delay = 0 }: { d: Data; delay?: number }) {
  const go = useApp((s) => s.go);
  return (
    <Card delay={delay} hover={false}>
      <CardHeader title={tr('Objetivos de ahorro')} subtitle={tr('Lo que llevas de cada meta')} action={<Button variant="ghost" size="sm" onClick={() => go('goals')}>{tr('Ver todos')}</Button>} />
      <ul className="px-5 pb-5 space-y-3">
        {d.goals.slice(0, 3).map((g) => (
          <li key={g.id}>
            <div className="flex justify-between text-[13px] mb-1"><span className="font-medium truncate">{g.name}</span><span className="text-muted"><Money cents={g.saved} currency={g.currency} />{' / '}<Money cents={g.target} currency={g.currency} /></span></div>
            <div className="h-2 rounded-full bg-surface-3 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, pct(g.saved, g.target))}%`, background: g.color }} /></div>
          </li>
        ))}
        {!d.goals.length && <li className="text-[12.5px] text-muted">{tr('No tienes objetivos activos.')}{' '}<button onClick={() => go('goals')} className="text-brand font-medium hover:underline">{tr('Crear uno')}</button></li>}
      </ul>
    </Card>
  );
}

function CalmView({ d }: { d: Data }) {
  const go = useApp((s) => s.go);
  const mutate = useMutate();
  const [customize, setCustomize] = useState(false);
  const cards = resolveCards(useQuery((e) => getPrefs(e).dashboardCards));
  const noIncome = d.t.income === 0;
  const period = lang === 'es' ? d.label.toLowerCase() : d.label;
  const render: Record<DashCard, (delay: number) => React.ReactNode> = {
    balances: () => (
      <div data-tour="hero">
        <Card hover={false} className="grid overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
          <div className="balance-surface flex min-w-0 items-center gap-3 px-4 py-4 sm:px-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl border border-brand/20 bg-brand-soft text-brand"><Icon name="bank" size={20} /></span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink-2">{tr('Saldo disponible')}</p>
              <Money animated cents={d.available} currency={d.cur} className="block break-words text-[clamp(1.65rem,3vw,2.65rem)] font-semibold leading-tight tracking-[-0.045em]" />
            </div>
          </div>
          <div className="min-w-0 border-t border-line/70 px-4 py-3.5 sm:px-5 md:border-t-0 md:border-l">
            <p className="mb-2 text-xs font-medium text-muted">{d.label}</p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              <div className="min-w-0">
                <dt className="text-xs text-ink-2">{tr('Ingresos recibidos')}</dt>
                <dd><Money cents={d.t.income} currency={d.cur} className="break-words text-lg font-semibold sm:text-xl" /></dd>
              </div>
              <div className="min-w-0 border-l border-line/70 pl-3 sm:pl-5">
                <dt className="text-xs text-ink-2">{tr('Gastos registrados')}</dt>
                <dd><Money cents={d.t.expense} currency={d.cur} className="break-words text-lg font-semibold sm:text-xl" /></dd>
              </div>
              <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-2 border-t border-line/70 pt-2 text-xs">
                <dt className="text-muted">{tr('Balance del período (ingresos − gastos)')}</dt>
                <dd><Money cents={d.t.net} currency={d.cur} sign className={clsx('font-semibold', d.t.net < 0 && !noIncome && 'text-coral')} /></dd>
              </div>
            </dl>
            {noIncome && <p className="mt-1.5 text-xs text-muted">{tr('Aún no registras ingresos en {period}.', { period })}{' '}
              <button onClick={() => go('income')} className="font-medium text-brand hover:underline">{tr('Marcar salario recibido')}</button>
            </p>}
          </div>
        </Card>
      </div>
    ),
    recap: (delay) => (showRecapCard(Number(today().slice(8))) ? <MonthRecapCard sf={d.sf} currency={d.cur} delay={delay} /> : null),
    quick: () => <QuickActions />,
    recent: (delay) => <RecentActivityCard d={d} delay={delay} />,
    chart: (delay) => <ChartCard d={d} delay={delay} />,
    pending: (delay) => <PendingCard d={d} delay={delay} />,
    goals: (delay) => <GoalsCard d={d} delay={delay} />,
  };
  const shown = cards.filter((c) => c.on);
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < shown.length; i++) {
    const [a, b] = [shown[i].key, shown[i + 1]?.key];
    if ((a === 'recent' && b === 'pending') || (a === 'pending' && b === 'recent')) {
      rows.push(
        <div key={a + b} className={clsx('grid gap-4', a === 'recent' ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]')}>
          <div className="min-w-0">{render[a](0.08)}</div>
          <div className="min-w-0">{render[b](0.12)}</div>
        </div>,
      );
      i++;
    } else rows.push(<div key={a}>{render[a](0.1)}</div>);
  }
  return (
    <div className="space-y-5">
      {rows}
      {!shown.length && <Card hover={false} className="p-6 text-[13px] text-muted">{tr('Ocultaste todas las tarjetas del resumen.')}</Card>}
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" icon="edit" onClick={() => setCustomize(true)}>{tr('Personalizar resumen')}</Button>
      </div>
      <CardsCustomizer open={customize} onClose={() => setCustomize(false)} cards={cards} onChange={(c) => mutate((e) => setPrefs(e, { dashboardCards: c }))} />
    </div>
  );
}

// ------------------------------------------------------------------ Hoy
function TodayView({ d }: { d: Data }) {
  const ok = useMotionOK();
  const [more, setMore] = useState(false);
  const now = today();
  const daysLeft = daysInMonth(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 1) - Number(now.slice(8)) + 1;
  const due = d.bills.filter((b) => b.date.slice(0, 7) === now.slice(0, 7)).reduce((a, b) => a + b.amount, 0);
  const perDay = dailyAllowance(d.available, due, daysLeft);
  const bill = d.bills[0];
  const rate = savingsRate(d.t.income, d.t.expense);
  return (
    <div className="max-w-[760px] mx-auto space-y-5">
      <motion.section data-tour="hero" initial={ok ? { opacity: 0, y: 14 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
        className="rounded-[28px] hero-surface text-white px-8 py-10 text-center shadow-pop">
        <p className="text-[14px] text-white/80">{tr('Puedes gastar hoy')}</p>
        <Money animated cents={perDay} currency={d.cur} className="block text-[56px] font-semibold tracking-[-0.05em] leading-tight mt-1" />
        <p className="text-[13px] text-white/75 mt-2 max-w-[440px] mx-auto">{tr('Tu saldo menos los pagos que faltan este mes, repartido entre los {n} días que quedan.', { n: daysLeft })}</p>
        <p className="text-[12.5px] text-white/70 mt-4">{tr('Saldo disponible')}{' '}<Money cents={d.available} currency={d.cur} className="text-white font-semibold" /></p>
      </motion.section>
      <div className="flex flex-wrap justify-center gap-2">
        {bill && <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-amber-soft text-[12.5px] text-ink"><Icon name="calendar" size={14} className="text-amber" />{tr('{title} vence en {n} días', { title: bill.title, n: Math.max(0, diffDays(bill.date, now)) })}</span>}
        {d.t.income > 0 && <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-emerald-soft text-[12.5px] text-ink"><Icon name="savings" size={14} className="text-emerald" />{tr('Ahorras el {pct} %', { pct: rate.toFixed(0) })}</span>}
        {d.al.length > 0 && <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-coral-soft text-[12.5px] text-ink"><Icon name="alert" size={14} className="text-coral" />{tr('{n} aviso(s)', { n: d.al.length })}</span>}
      </div>
      <div className="flex justify-center"><QuickActions /></div>
      <div className="flex justify-center">
        <Button variant="ghost" size="sm" onClick={() => setMore(!more)} aria-expanded={more}>{more ? tr('Ocultar detalle') : tr('Ver detalle')}<Icon name="chevronDown" size={15} className={clsx('transition-transform', more && 'rotate-180')} /></Button>
      </div>
      {more && <div className="space-y-5"><ChartCard d={d} /><PendingCard d={d} title={tr('Pendientes')} /></div>}
    </div>
  );
}

// ------------------------------------------------------------------ Historias
const TONE = { good: ['sparkle', 'bg-emerald-soft text-emerald'], warn: ['alert', 'bg-amber-soft text-amber'], info: ['info', 'bg-brand-soft text-brand'] } as const;

function StoriesView({ d }: { d: Data }) {
  const go = useApp((s) => s.go);
  const openTx = useApp((s) => s.openTx);
  const now = today();
  const stories = buildStories({
    currency: d.cur, income: d.t.income, expense: d.t.expense, cats: d.cats, prevCats: d.prevCats,
    bills: d.bills.map((b) => ({ title: b.title, amount: b.amount, currency: b.currency, inDays: diffDays(b.date, now) })),
    goals: d.goals, alerts: d.al, hasTransactions: d.hasTx,
  });
  const act = (to: StoryRoute) => (to === 'newTx' ? openTx() : go(to));
  return (
    <div className="max-w-[680px] mx-auto space-y-4">
      <Card hover={false} className="p-5 flex items-center justify-between gap-4" >
        <div data-tour="hero">
          <p className="text-[12.5px] text-muted">{tr('Saldo disponible')}</p>
          <Money animated cents={d.available} currency={d.cur} className="block text-[30px] font-semibold tracking-[-0.045em]" />
        </div>
        <Icon name="bank" size={28} className="text-brand" />
      </Card>
      <QuickActions />
      <ul className="space-y-3" aria-label={tr('Lo importante de hoy')}>
        {stories.map((s, i) => (
          <motion.li key={s.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
            className="flex items-start gap-4 rounded-[22px] bg-surface border border-line/70 p-5">
            <span className={clsx('grid place-items-center size-10 shrink-0 rounded-full', TONE[s.tone][1])}><Icon name={TONE[s.tone][0]} size={18} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-ink leading-snug">{s.text}</p>
              <button onClick={() => act(s.action.to)} className="mt-2 text-[13px] font-medium text-brand hover:underline">{s.action.label}</button>
            </div>
          </motion.li>
        ))}
        {!stories.length && <li className="rounded-[22px] bg-surface border border-line/70 p-5 text-[14px] text-ink-2">{tr('Todo en orden por ahora. Vuelve cuando registres más movimientos.')}</li>}
      </ul>
    </div>
  );
}

/** For couples: my money, my partner's and the two together, from the accounts each one owns. */
function CoupleBalances({ d }: { d: Data }) {
  const actor = useActor();
  const b = useQuery((e) => balancesByOwner(e));
  const partner = useQuery((e) => listMembers(e).find((m) => m.id !== actor.id), [actor.id]);
  const shared = combined(b.shared, d.cur);
  const cards: Array<[string, number, string | null]> = [
    [tr('Mi saldo'), combined(b.byMember[actor.id] ?? zeroTotals(), d.cur), null],
    [partner ? tr('Saldo de {name}', { name: partner.name.split(' ')[0] }) : tr('Saldo de tu pareja'), partner ? combined(b.byMember[partner.id] ?? zeroTotals(), d.cur) : 0, null],
    [tr('En conjunto'), combined(b.total, d.cur), shared ? tr('Incluye {amount} en cuentas compartidas', { amount: formatMoney(shared, d.cur) }) : null],
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5" aria-label={tr('Saldos de la pareja')}>
      {cards.map(([label, value, note], i) => (
        <div key={label} className={clsx('card rounded-[20px] border px-5 py-4', i === 2 ? 'border-brand/30 bg-brand-soft/50' : 'border-line/70 bg-surface')}>
          <p className="text-[12px] text-muted">{label}</p>
          <Money animated cents={value} currency={d.cur} className="block text-[22px] font-semibold tracking-[-0.04em] mt-1" />
          {note && <p className="text-[11px] text-muted mt-0.5">{note}</p>}
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const go = useApp((s) => s.go);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    root.current?.closest('main')?.scrollTo(0, 0);
  }, []);
  const style = useQuery((e) => getPrefs(e).dashboardStyle ?? 'calm');
  const d = useDashData();
  const couple = useProfile().mode === 'couple';
  const view = style === 'today' ? <TodayView d={d} /> : style === 'stories' ? <StoriesView d={d} /> : <CalmView d={d} />;
  return (
    <div ref={root}>
      {d.hasAccounts
        ? <>{couple && <CoupleBalances d={d} />}{view}</>
        : <Card className="mt-6"><EmptyState icon="bank" title={tr('Crea tu primera cuenta')} body={tr('Añade una cuenta bancaria, efectivo o tarjeta para empezar a registrar movimientos.')} action={<Button icon="plus" onClick={() => go('accounts')}>{tr('Añadir cuenta')}</Button>} /></Card>}
    </div>
  );
}
