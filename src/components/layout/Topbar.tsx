import { useState } from 'react';
import { useApp } from '../../store/app';
import { useCan, useProfile, useQuery, useScope, useMe } from '../../hooks/useDb';
import { alerts } from '../../db/repo/analytics';
import { Button, IconButton, Segmented, Input, Modal } from '../ui';
import { formatMonth, greeting, monthKey, today, type PeriodKind } from '../../lib/dates';
import { Icon } from '../../icons';
import { tr } from '../../lib/i18n';
import { QuickPrefs } from './QuickPrefs';
import { NAV_ITEMS } from './nav';

export const PERIODS: Array<{ value: PeriodKind; label: string }> = [
  { value: 'day', label: tr('Día') }, { value: 'week', label: tr('Semana') }, { value: 'month', label: tr('Mes') }, { value: 'quarter', label: tr('Trimestre') }, { value: 'year', label: tr('Año') }, { value: 'custom', label: tr('Rango') },
];

export function Topbar() {
  const profile = useProfile();
  const me = useMe();
  const scope = useApp((s) => s.scope);
  const setScope = useApp((s) => s.setScope);
  const period = useApp((s) => s.period);
  const setPeriod = useApp((s) => s.setPeriod);
  const customRange = useApp((s) => s.customRange);
  const openTx = useApp((s) => s.openTx);
  const setNotif = useApp((s) => s.setNotificationsOpen);
  const route = useApp((s) => s.route);
  const sf = useScope();
  const count = useQuery((e) => alerts(e, sf).length, [sf]);
  const canCreate = useCan('tx.create');
  const [rangeOpen, setRangeOpen] = useState(false);
  const [from, setFrom] = useState(customRange?.from ?? `${monthKey(today())}-01`);
  const [to, setTo] = useState(customRange?.to ?? today());
  const page = NAV_ITEMS.find((n) => n.key === route);
  const showPeriod = route === 'dashboard' || route === 'transactions' || route === 'reports';

  return (
    <header className="topbar-surface flex flex-wrap items-center gap-x-4 gap-y-3 px-4 md:px-8 pt-4 md:pt-6 pb-3 md:pb-4">
      <div className="flex-1 min-w-0">
        <p className={route === 'dashboard' ? 'text-[11.5px] text-muted' : 'hidden'}>{formatMonth(monthKey(today()))}{profile.householdName && scope === 'family' ? ` · ${profile.householdName}` : ''}</p>
        {page && route !== 'dashboard' ? (
          <p className="inline-flex max-w-full items-center gap-2 h-9 pl-2 pr-3.5 rounded-full bg-brand-soft/70 text-[12.5px] text-ink-2" title={page.hint}>
            <Icon name="info" size={16} className="shrink-0 text-brand" /><span className="truncate">{page.hint}</span>
          </p>
        ) : (
          <h2 className="text-[22px] font-semibold tracking-[-0.035em] text-ink truncate">{greeting()}, <span>{me?.name.split(' ')[0]}</span></h2>
        )}
      </div>
      <div className="order-last md:order-none w-full md:w-auto flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
      {profile.mode !== 'individual' && (
        <div data-tour="scope"><Segmented size="sm" layoutId="scope" value={scope} onChange={setScope} options={[{ value: 'personal', label: <><Icon name="user" size={13} />{tr('Personal')}</> }, { value: 'family', label: <><Icon name="family" size={13} />{tr('Hogar')}</> }]} /></div>
      )}
      {showPeriod && (
        <div data-tour="period"><Segmented size="sm" layoutId="period" value={period} onChange={(v) => (v === 'custom' ? setRangeOpen(true) : setPeriod(v))} options={PERIODS} /></div>
      )}
      </div>
      <div data-tour="prefs" className="hidden md:block"><QuickPrefs /></div>
      <IconButton icon="bell" label={tr('Notificaciones')} badge={count} onClick={() => setNotif(true)} />
      {canCreate && <span className="hidden md:contents"><Button data-tour="new-tx" icon="plus" onClick={() => openTx()}>{tr('Movimiento')}</Button></span>}
      <Modal open={rangeOpen} onClose={() => setRangeOpen(false)} title={tr('Rango personalizado')} width={420} icon="calendar"
        footer={<><Button variant="ghost" onClick={() => setRangeOpen(false)}>{tr('Cancelar')}</Button><Button disabled={!from || !to || from > to} onClick={() => { setPeriod('custom', { from, to }); setRangeOpen(false); }}>{tr('Aplicar')}</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[12px] text-ink-2">{tr('Desde')}<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1.5" /></label>
          <label className="text-[12px] text-ink-2">{tr('Hasta')}<Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1.5" /></label>
        </div>
      </Modal>
    </header>
  );
}
