import { useState } from 'react';
import { Button, Field, Input, Modal, Money, Select, Stat } from '../../components/ui';
import { TX_TYPE_LABEL, isLiability } from '../../db/repo/finance';
import { getReconciliation, reconciliationDates, saveReconciliation, validReconciliationCutoff } from '../../db/repo/reconciliation';
import type { Account } from '../../db/types';
import { useActor, useCan, useMutate, useQuery } from '../../hooks/useDb';
import { formatDate, today } from '../../lib/dates';
import { locale, tr } from '../../lib/i18n';
import { centsToInput, formatMoney, parseMoney } from '../../lib/money';

type Comparison = ReturnType<typeof getReconciliation>;

export function ReconcileAccount({ account, onClose }: { account: Account; onClose: () => void }) {
  const actor = useActor();
  const dates = useQuery((e) => reconciliationDates(e, actor, account.id), [actor.id, actor.role, account.id]);
  const [cutoff, setCutoff] = useState(today);
  const comparison = useQuery(
    (e) => validReconciliationCutoff(cutoff) ? getReconciliation(e, actor, account.id, cutoff) : null,
    [actor.id, actor.role, account.id, cutoff],
  );

  return (
    <Modal open onClose={onClose} title={tr('Conciliar cuenta')} subtitle={`${account.name} · ${account.currency}`} icon="check" width={720}>
      <div className="space-y-4 pb-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr('Fecha de corte')} error={comparison ? undefined : tr('Elige una fecha válida hasta hoy.')}>
            <Input type="date" max={today()} value={cutoff} onChange={(e) => setCutoff(e.target.value)} />
          </Field>
          {dates.length > 0 && (
            <Field label={tr('Revisiones guardadas')}>
              <Select value={dates.includes(cutoff) ? cutoff : ''} onChange={(e) => setCutoff(e.target.value)}>
                <option value="" disabled>{tr('Selecciona una revisión')}</option>
                {dates.map((date) => <option key={date} value={date}>{formatDate(date, 'long')}</option>)}
              </Select>
            </Field>
          )}
        </div>
        {comparison && <ReviewAtCutoff key={`${account.currency}:${account.type}:${cutoff}`} account={account} cutoff={cutoff} comparison={comparison} />}
      </div>
    </Modal>
  );
}

function ReviewAtCutoff({ account, cutoff, comparison }: { account: Account; cutoff: string; comparison: Comparison }) {
  const canManage = useCan('account.manage');
  const mutate = useMutate();
  const currency = account.currency;
  const card = isLiability(account);
  const sign = card ? -1 : 1;
  const [statement, setStatement] = useState<string | null>(null);
  const [confirmationEdits, setConfirmationEdits] = useState<Map<string, boolean>>(new Map());
  const savedValue = comparison.savedStatement === null ? '' : centsToInput(comparison.savedStatement * sign);
  const statementValue = statement ?? savedValue;
  const shown = comparison.balance * sign;
  const normalized = statementValue.trim().replace(/^−/, '-');
  const moneyPattern = /^[+-]?(?:\d+(?:[.,]\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/;
  const amount = moneyPattern.test(normalized) ? parseMoney(normalized.replace(/^\+/, '')) : NaN;
  const difference = amount - shown;
  const validAmount = Number.isSafeInteger(amount) && Number.isSafeInteger(difference);
  const allowAdjustment = cutoff === today() && !account.archived && !comparison.hasFutureMovements && !comparison.hasHiddenMovements;
  const isConfirmed = (movement: Comparison['movements'][number]) => confirmationEdits.get(movement.reference) ?? movement.confirmed;
  const confirmed = comparison.movements.filter(isConfirmed);

  const save = (adjust: boolean) => {
    if (!validAmount) return;
    const saved = mutate((e, actor) => saveReconciliation(e, actor, account.id, {
      cutoff,
      currency,
      statementBalance: amount * sign,
      confirmed: confirmed.map((movement) => movement.reference),
      adjustment: adjust ? { expectedBalance: comparison.balance, expectedType: account.type } : undefined,
    }), adjust ? tr('Saldo actualizado') : tr('Revisión guardada'));
    if (saved !== undefined) {
      setStatement(null);
      setConfirmationEdits(new Map());
    }
  };

  return (
    <div className="space-y-4">
      <Field label={card ? tr('Saldo adeudado en el estado de cuenta') : tr('Saldo del estado de cuenta')}
        error={statementValue && !validAmount ? tr('Saldo no válido') : undefined}
        hint={card ? tr('Usa un importe positivo para deuda y uno negativo para saldo a favor.') : tr('Usa un importe negativo si el saldo está en contra.')}>
        <Input value={statementValue} inputMode="text" placeholder="0.00" onChange={(e) => setStatement(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3 rounded-[14px] bg-surface-2 p-4">
        <Stat label={card ? tr('Deuda en Monto al corte') : tr('Saldo en Monto al corte')} value={<Money cents={shown} currency={currency} />} />
        <Stat label={tr('Diferencia (estado de cuenta menos Monto)')}
          value={validAmount ? <Money cents={difference} currency={currency} sign /> : '—'} />
      </div>
      <p className="text-xs text-muted">{tr('El cálculo incluye el saldo inicial y los movimientos hasta el día de corte, inclusive.')}</p>
      {comparison.savedBalance !== null && comparison.savedBalance !== comparison.balance && (
        <p className="text-xs text-muted">{tr('Saldo de Monto al guardar la revisión: {balance}', { balance: formatMoney(comparison.savedBalance * sign, currency) })}</p>
      )}
      {comparison.lastAdjustment && (
        <p className="text-xs text-muted">{tr('Último ajuste registrado el {date}: de {before} a {after}.', {
          date: new Date(comparison.lastAdjustment.appliedAt).toLocaleDateString(locale),
          before: formatMoney(comparison.lastAdjustment.before * sign, currency),
          after: formatMoney(comparison.lastAdjustment.after * sign, currency),
        })}</p>
      )}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{tr('Movimientos hasta el corte')}</h3>
          <span className="text-xs text-muted">{tr('{confirmed} de {total} confirmados', { confirmed: confirmed.length, total: comparison.movements.length })}</span>
        </div>
        {comparison.hasHiddenMovements && (
          <p className="mt-1 text-xs text-muted">{tr('El saldo incluye movimientos personales de otros integrantes cuyos detalles son privados.')}</p>
        )}
        {comparison.movements.length > 0 ? (
          <ul className="mt-2 max-h-64 overflow-y-auto divide-y divide-line border-y border-line">
            {comparison.movements.map((movement) => (
              <li key={movement.id}>
                <label className="flex items-center gap-3 py-2 pr-2">
                  <input type="checkbox" className="size-4 shrink-0 accent-emerald" disabled={!canManage} checked={isConfirmed(movement)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setConfirmationEdits((previous) => new Map(previous).set(movement.reference, checked));
                    }} />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm">{movement.description}</span>
                    <span className="block text-xs text-muted">{formatDate(movement.date)} · {TX_TYPE_LABEL[movement.type]}</span>
                  </span>
                  <Money cents={movement.delta * sign} currency={currency} sign className="shrink-0 text-sm" />
                </label>
              </li>
            ))}
          </ul>
        ) : <p className="py-3 text-sm text-muted">{tr('No hay movimientos visibles hasta esta fecha.')}</p>}
      </div>
      {canManage && (
        <div className="flex justify-end">
          <Button disabled={!validAmount} onClick={() => save(false)}>{tr('Guardar revisión')}</Button>
        </div>
      )}
      {canManage && validAmount && difference !== 0 && (
        allowAdjustment ? (
          <AuthorizeAdjustment key={`${shown}:${amount}`} apply={() => save(true)} />
        ) : (
          <p className="text-xs text-muted">{tr('El ajuste requiere el corte de hoy, una cuenta activa y todos sus movimientos visibles y sin fechas futuras.')}</p>
        )
      )}
    </div>
  );
}

function AuthorizeAdjustment({ apply }: { apply: () => void }) {
  const [authorized, setAuthorized] = useState(false);
  const confirm = () => {
    setAuthorized(false);
    apply();
  };
  return (
    <div className="space-y-3 rounded-[14px] border border-line p-4">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-emerald" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
        <span>{tr('Autorizo ajustar el saldo de hoy al del estado de cuenta.')}</span>
      </label>
      <p className="text-xs text-muted">{tr('El ajuste modifica el saldo inicial y puede cambiar los saldos de fechas anteriores. No registra ingresos ni gastos.')}</p>
      <Button variant="secondary" disabled={!authorized} onClick={confirm}>{tr('Aplicar ajuste y guardar revisión')}</Button>
    </div>
  );
}
