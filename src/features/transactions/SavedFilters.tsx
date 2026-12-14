import { useState } from 'react';
import { Button, Field, Input, Modal } from '../../components/ui';
import { uid } from '../../db/engine';
import { getSetting, setSetting } from '../../db/repo/core';
import type { TxType } from '../../db/types';
import { useActor, useMutate, useQuery } from '../../hooks/useDb';
import type { PeriodKind, Range } from '../../lib/dates';
import { tr } from '../../lib/i18n';

export interface MovementFilters {
  search: string;
  type: TxType | '';
  accountId: string;
  categoryId: string;
  memberId: string;
  period: PeriodKind;
  customRange: Range | null;
}

interface SavedFilter {
  id: string;
  name: string;
  filters: MovementFilters;
}

export function SavedFilters({ current, onApply }: {
  current: MovementFilters;
  onApply: (filters: MovementFilters) => boolean;
}) {
  const { id } = useActor();
  const mutate = useMutate();
  const key = `transactions:filters:${id}`;
  const saved = useQuery((e) => getSetting<{ items: SavedFilter[] }>(e, key, { items: [] }).items, [key]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const trimmed = name.trim();
  const save = () => {
    if (!trimmed) return;
    const result = mutate((e) => {
      const { items } = getSetting<{ items: SavedFilter[] }>(e, key, { items: [] });
      if (items.some((item) => item.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
        return false;
      }
      setSetting(e, key, { items: [...items, { id: uid(), name: trimmed, filters: current }] });
      return true;
    });
    if (result) { setName(''); setError(''); }
    if (result === false) setError(tr('Ya tienes un filtro con este nombre.'));
  };
  const remove = (filterId: string) => {
    mutate((e) => {
      const { items } = getSetting<{ items: SavedFilter[] }>(e, key, { items: [] });
      setSetting(e, key, { items: items.filter((item) => item.id !== filterId) });
    });
    setError('');
  };
  const close = () => { setOpen(false); setName(''); setError(''); };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{tr('Filtros guardados')}</Button>
      <Modal open={open} onClose={close} title={tr('Filtros guardados')} icon="search" width={520}
        footer={<Button variant="ghost" onClick={close}>{tr('Cerrar')}</Button>}>
        <form className="space-y-3 mb-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <Field label={tr('Nombre del filtro')} error={error || undefined}>
            <Input value={name} maxLength={60} onChange={(event) => { setName(event.target.value); setError(''); }} placeholder={tr('Ej. Gastos del mes')} />
          </Field>
          <Button type="submit" icon="plus" disabled={!trimmed}>{tr('Guardar filtros actuales')}</Button>
        </form>
        {saved.length > 0 && <ul className="divide-y divide-line border-t border-line">
          {saved.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2 py-3">
              <span className="flex-1 min-w-32 break-words text-[13px] font-medium">{item.name}</span>
              <Button variant="secondary" size="sm" onClick={() => {
                if (onApply(item.filters)) close();
                else setError(tr('Este filtro usa una cuenta, categoría o persona que ya no está disponible.'));
              }}>{tr('Aplicar')}</Button>
              <Button variant="ghost" size="sm" aria-label={tr('Eliminar filtro {name}', { name: item.name })} onClick={() => remove(item.id)}>{tr('Quitar')}</Button>
            </li>
          ))}
        </ul>}
      </Modal>
    </div>
  );
}
