import { useId, useMemo, useRef, useState } from 'react';
import { Button, Input, Modal, Select } from '../../components/ui';
import { isTauri } from '../../db/adapters';
import { TX_TYPE_LABEL } from '../../db/repo/finance';
import type { Account } from '../../db/types';
import { errorMessage, useMutate, useQuery } from '../../hooks/useDb';
import { tr } from '../../lib/i18n';
import { confirmCsvImport, csvDuplicateKeys, parseTransactionsCSV, previewCsvRows, type CsvImportRow } from '../../services/backup';
import { openFile } from '../../services/files';
import { useApp } from '../../store/app';

const PAGE_SIZE = 25;

export function CsvImport({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const activeAccounts = accounts.filter((account) => !account.archived);
  const [accountId, setAccountId] = useState(() => activeAccounts[0]?.id ?? '');
  const [rows, setRows] = useState<CsvImportRow[]>([]);
  const [included, setIncluded] = useState<ReadonlySet<number>>(() => new Set());
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(() => new Set());
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [reading, setReading] = useState(false);
  const [page, setPage] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const mutate = useMutate();
  const toast = useApp((s) => s.toast);
  const account = activeAccounts.find((item) => item.id === accountId);
  const destination = account?.id;
  const hasRows = rows.length > 0;
  const duplicates = useQuery(
    (e) => destination && hasRows ? csvDuplicateKeys(e, destination) : new Set<string>(),
    [destination, hasRows],
  );
  const preview = useMemo(() => previewCsvRows(rows, duplicates), [rows, duplicates]);
  const { valid, duplicate, invalid, selected, includeDuplicates } = useMemo(() => {
    const counts = { valid: 0, duplicate: 0, invalid: 0, selected: new Set<number>(), includeDuplicates: new Set<number>() };
    for (const item of preview) {
      counts[item.status]++;
      if (item.status === 'valid' && !excluded.has(item.row.line)) counts.selected.add(item.row.line);
      if (item.status === 'duplicate' && included.has(item.row.line)) {
        counts.selected.add(item.row.line);
        counts.includeDuplicates.add(item.row.line);
      }
    }
    return counts;
  }, [preview, included, excluded]);
  const first = page * PAGE_SIZE;
  const pageRows = preview.slice(first, first + PAGE_SIZE);

  const load = async (read: () => Promise<{ name: string; data: Uint8Array } | null>) => {
    setReading(true);
    try {
      const file = await read();
      if (!file) return;
      setFileName(file.name);
      setRows([]);
      setIncluded(new Set());
      setExcluded(new Set());
      setPage(0);
      const parsed = parseTransactionsCSV(new TextDecoder().decode(file.data));
      setRows(parsed.rows);
      setFileError(parsed.errors[0] ?? (parsed.rows.length ? '' : tr('El CSV no tiene filas de movimientos.')));
    } catch (error) {
      setFileError(errorMessage(error));
    } finally {
      setReading(false);
    }
  };

  const edit = (line: number, field: 'date' | 'amount', value: string) => {
    setRows((current) => current.map((row) => row.line === line ? { ...row, [field]: value } : row));
    setIncluded((current) => {
      const next = new Set(current);
      next.delete(line);
      return next;
    });
  };

  const toggleRow = (line: number, duplicate: boolean, checked: boolean) => {
    setExcluded((current) => {
      const next = new Set(current);
      if (!checked) next.add(line);
      else next.delete(line);
      return next;
    });
    setIncluded((current) => {
      const next = new Set(current);
      if (duplicate && checked) next.add(line);
      else next.delete(line);
      return next;
    });
  };

  const confirm = () => {
    if (!destination || reading || fileError || !selected.size) return;
    const result = mutate((e, actor) => confirmCsvImport(e, actor, destination, rows, { selected, includeDuplicates }));
    if (!result) return;
    toast({
      kind: result.imported ? 'success' : 'error',
      title: tr('{imported} movimientos importados', { imported: result.imported }),
      body: result.skipped ? tr('{skipped} filas omitidas. {v1}', { skipped: result.skipped, v1: result.errors.join(' · ') }) : undefined,
    });
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={tr('Importar movimientos desde CSV')} icon="upload" width={860}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>{tr('Cancelar')}</Button>
        {hasRows && <Button disabled={!destination || reading || !!fileError || !selected.size} onClick={confirm}>
          {tr('Importar ({n})', { n: destination ? selected.size : 0 })}
        </Button>}
      </div>}>
      <div className="space-y-4">
        <p className="text-[13px] text-ink-2">{tr('Elige un CSV con fecha, descripción e importe, o con columnas de débito y crédito.')}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-48 space-y-1 text-[13px] font-medium text-ink">
            <span>{tr('Cuenta de destino')}</span>
            <Select value={destination ?? ''} disabled={reading || !activeAccounts.length} onChange={(event) => {
              setAccountId(event.target.value);
              setIncluded(new Set());
              setPage(0);
            }}>
              {!destination && <option value="">{tr('Selecciona una cuenta')}</option>}
              {activeAccounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.currency}</option>)}
            </Select>
          </label>
          <input ref={fileInput} type="file" accept=".csv,.txt" hidden onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void load(async () => ({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) }));
          }} />
          <Button variant="secondary" icon="upload" loading={reading} disabled={!destination || reading} onClick={() => {
            if (isTauri()) void load(() => openFile([{ name: 'CSV', extensions: ['csv', 'txt'] }]));
            else fileInput.current?.click();
          }}>{tr('Elegir archivo')}</Button>
        </div>
        {!activeAccounts.length && <p className="text-[13px] text-muted">{tr('No hay cuentas activas para importar.')}</p>}
        {fileName && <p className="break-all text-[13px] font-medium text-ink">{fileName}</p>}
        {fileError && <p role="alert" className="text-[13px] text-coral">{fileError}</p>}
        {hasRows && <>
          <div className="space-y-1 text-[13px]">
            <p className="font-medium text-ink" aria-live="polite">
              {tr('Válidas: {valid} · Posibles duplicados: {duplicate} · No válidas: {invalid}', { valid, duplicate, invalid })}
            </p>
            <p className="text-muted" id={`${id}-help`}>
              {tr('Elige las filas que quieras importar. Puedes editar las fechas (AAAA-MM-DD o DD/MM/AAAA) y los importes sin signo.')}
            </p>
          </div>
          <ul className="divide-y divide-line rounded-xl border border-line" aria-describedby={`${id}-help`}>
            {pageRows.map((item) => {
              const { row, status } = item;
              const rowId = `${id}-row-${row.line}`;
              const errorId = `${rowId}-error`;
              const invalidField = status === 'invalid' ? item.field : undefined;
              return (
                <li key={row.line} className="grid gap-2 px-3 py-3 text-[13px] sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1fr)] sm:items-start">
                  <div className="min-w-0">
                    <p className="break-words font-medium text-ink" id={rowId}>{row.description}</p>
                    <p className="text-muted"><span id={`${rowId}-line`}>{tr('Fila {n}', { n: row.line })}</span> · {TX_TYPE_LABEL[row.type]}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)]">
                    <label className="min-w-0 space-y-1">
                      <span className="text-muted" id={`${rowId}-date`}>{tr('Fecha')}</span>
                      <Input value={row.date} className="w-full" aria-labelledby={`${rowId}-date ${rowId}`} aria-invalid={invalidField === 'date'} aria-describedby={invalidField === 'date' ? errorId : undefined} onChange={(event) => edit(row.line, 'date', event.target.value)} />
                    </label>
                    <label className="min-w-0 space-y-1">
                      <span className="text-muted" id={`${rowId}-amount`}>{tr('Importe')}</span>
                      <Input value={row.amount} className="w-full" inputMode="decimal" aria-labelledby={`${rowId}-amount ${rowId}`} aria-invalid={invalidField === 'amount'} aria-describedby={invalidField === 'amount' ? errorId : undefined} onChange={(event) => edit(row.line, 'amount', event.target.value)} />
                    </label>
                  </div>
                  <div className="space-y-1">
                    {status === 'invalid' && <p id={errorId} className="text-coral">{tr('No válida')} · {item.error}</p>}
                    {status === 'valid' && <p className="text-emerald">{tr('Válida')}</p>}
                    {status === 'duplicate' && <p className="text-amber">{tr('Posible duplicado')}</p>}
                    {status !== 'invalid' && (
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={selected.has(row.line)} aria-labelledby={`${rowId}-include ${rowId}-line ${rowId}`} onChange={(event) => toggleRow(row.line, status === 'duplicate', event.target.checked)} />
                        <span id={`${rowId}-include`}>{status === 'duplicate' ? tr('Incluir duplicado') : tr('Incluir fila')}</span>
                      </label>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {preview.length > PAGE_SIZE && <nav className="flex flex-wrap items-center justify-between gap-2" aria-label={tr('Páginas de la vista previa')}>
            <p className="text-[13px] text-muted">{tr('Filas {first}–{last} de {total}', { first: first + 1, last: first + pageRows.length, total: preview.length })}</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>{tr('Anterior')}</Button>
              <Button variant="secondary" size="sm" disabled={first + pageRows.length >= preview.length} onClick={() => setPage(page + 1)}>{tr('Siguiente')}</Button>
            </div>
          </nav>}
        </>}
      </div>
    </Modal>
  );
}
