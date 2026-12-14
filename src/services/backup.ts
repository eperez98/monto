/** Backups, restore, JSON export and CSV import. */
import { Engine } from '../db/engine';
import { openFile, saveFile, stamp } from './files';
import { getPrefs, setPrefs } from '../db/repo/core';
import { createTransaction, transactionSchema } from '../db/repo/finance';
import { parseAmount } from '../domain/bankMail';
import type { Actor } from '../db/types';
import type { Currency } from '../lib/money';
import { tr } from '../lib/i18n';
import { encrypt, newKey } from '../db/crypto';
import { passwordProblem } from '../domain/auth';

export async function createBackup(e: Engine, label = 'manual'): Promise<string> {
  await e.flush();
  const name = `monto-${stamp()}-${label}.monto`;
  const path = await e.adapter.backup(await e.serialize(), name);
  return path;
}

/** When a backup was made, read from its name (monto-YYYYMMDD-HHMMSS-label.monto); null if the name has no date. */
export function backupDate(name: string): Date | null {
  const m = /^monto-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

/** Backups older than `days`, oldest first. The newest backup is never included, so one copy always remains. */
export function oldBackups(list: Array<{ name: string; date?: string }>, days = 15, now = new Date()): string[] {
  const dated = list.map((b) => ({ name: b.name, at: backupDate(b.name) ?? (b.date ? new Date(b.date) : null) })).filter((b): b is { name: string; at: Date } => !!b.at);
  const newest = dated.reduce<{ name: string; at: Date } | null>((a, b) => (!a || b.at > a.at ? b : a), null);
  const cutoff = now.getTime() - days * 86_400_000;
  return dated.filter((b) => b.at.getTime() < cutoff && b.name !== newest?.name).sort((a, b) => a.at.getTime() - b.at.getTime()).map((b) => b.name);
}

export async function deleteOldBackups(e: Engine, days = 15): Promise<number> {
  const names = oldBackups(await e.adapter.listBackups(), days);
  for (const n of names) await e.adapter.deleteBackup(n);
  return names.length;
}

/** One automatic backup per day, keeping data safe before updates. */
export async function autoBackup(e: Engine): Promise<string | null> {
  const day = new Date().toISOString().slice(0, 10);
  if (getPrefs(e).recentAutoBackup === day) return null;
  const p = await createBackup(e, 'auto');
  setPrefs(e, { recentAutoBackup: day });
  return p;
}

/**
 * A portable copy for another computer or a USB drive: always encrypted with a password the user picks, because the
 * automatic backups use this computer's key and only open here.
 */
export async function exportBackupFile(e: Engine, password: string) {
  const weak = passwordProblem(password);
  if (weak) throw new Error(weak);
  await e.flush();
  const bytes = await encrypt(e.plainBytes(), await newKey(password));
  return saveFile(`monto-respaldo-${stamp()}.monto`, bytes, [{ name: tr('Respaldo de Monto'), extensions: ['monto'] }]);
}

/** Backups made before 1.0.1 were saved in the clear: encrypt them in place with this computer's key. */
export async function protectOldBackups(e: Engine): Promise<number> {
  if (!e.protectedAtRest) return 0;
  let n = 0;
  for (const b of await e.adapter.listBackups()) {
    const bytes = await e.adapter.readBackup(b.name);
    if (!isPlainSqlite(bytes)) continue;
    const v = await Engine.validateBytes(bytes);
    if (!v.ok || !v.plain) continue;
    await e.adapter.backup(await e.protect(v.plain), b.name);
    n++;
  }
  return n;
}
const SQLITE = new TextEncoder().encode('SQLite format 3');
const isPlainSqlite = (b: Uint8Array) => SQLITE.every((x, i) => b[i] === x);

export async function pickBackupFile() { return openFile([{ name: tr('Respaldo de Monto'), extensions: ['monto', 'db', 'sqlite'] }]); }

/** Restore from bytes after validating integrity. A safety backup is created first. */
export async function restoreFromBytes(e: Engine, bytes: Uint8Array, password?: string) {
  const v = await Engine.validateBytes(bytes, password);
  if (!v.ok || !v.plain) throw new Error(v.error ?? tr('Copia no válida'));
  await createBackup(e, 'antes-de-restaurar');
  await e.replaceWith(v.plain);
}

export async function exportJSON(e: Engine) {
  const tables = ['members', 'accounts', 'categories', 'transactions', 'transaction_splits', 'income_sources', 'budgets', 'goals', 'goal_contributions', 'debts', 'recurring', 'reminders', 'settlements'];
  const out: Record<string, unknown> = { app: 'Monto', format: 1, exportedAt: new Date().toISOString() };
  for (const t of tables) out[t] = e.all(`SELECT * FROM ${t}`).map((r) => { const { pin_hash: _p, ...rest } = r as Record<string, unknown>; return rest; });
  return saveFile(`monto-datos-${stamp()}.json`, JSON.stringify(out, null, 2), [{ name: 'JSON', extensions: ['json'] }], 'application/json');
}

/** Parse a CSV line respecting quotes. */
export function parseCSVLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export interface CsvImportResult { imported: number; skipped: number; errors: string[] }

export interface CsvImportRow {
  line: number;
  date: string;
  amount: string;
  description: string;
  type: 'expense' | 'income';
  category: string;
}

/** An amount as banks write it: "-45.80", "45.80-", "(45.80)" or "45.80 DB" are money out; both decimal styles. */
export function signedAmount(raw: string): number {
  const t = raw.trim();
  const negative = /^-|-$|^\(.*\)$|\b(DB|D)$/i.test(t);
  const v = parseAmount(t.replace(/[^\d.,]/g, ''));
  return negative ? -v : v;
}

function normalizeCsvDate(raw: string): string {
  const date = raw.trim();
  const dm = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(date);
  return dm ? `${dm[3].length === 2 ? `20${dm[3]}` : dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}` : date;
}

/** Parse bank statements without reading or writing the database. */
export function parseTransactionsCSV(text: string): { rows: CsvImportRow[]; errors: string[] } {
  const all = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!all.length) return { rows: [], errors: [tr('El archivo está vacío')] };
  const norm = (h: string) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  // Statements from Panama banks start with a few rows about the account; the table begins at the first row that names a date column.
  const start = Math.max(0, all.slice(0, 15).findIndex((l) => /fecha|date/.test(norm(l)) && /desc|concepto|detalle|transac|monto|importe|debito|credito/.test(norm(l))));
  const lines = all.slice(start);
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const head = parseCSVLine(lines[0], sep).map(norm);
  // Names in priority order; a column already used for something else is not taken again.
  const used = new Set<number>();
  const idx = (names: string[]) => { for (const n of names) { const k = head.findIndex((h, j) => !used.has(j) && h.includes(n)); if (k >= 0) { used.add(k); return k; } } return -1; };
  const iDate = idx(['fecha', 'date']), iDesc = idx(['descripcion', 'desc', 'concepto', 'detalle', 'comercio', 'narrativa', 'movimiento', 'transaccion', 'beneficiario']);
  const iAmt = idx(['importe', 'monto', 'amount', 'valor']), iCat = idx(['categ']), iType = idx(['tipo', 'type']);
  // Bank statements often split the amount into "Débito" (money out) and "Crédito" (money in) columns.
  const iDeb = idx(['debito', 'cargo', 'retiro', 'salida', 'egreso']), iCred = idx(['credito', 'abono', 'deposito', 'entrada']);
  const split = iAmt < 0 && (iDeb >= 0 || iCred >= 0);
  if (iDate < 0 || iDesc < 0 || (iAmt < 0 && !split)) throw new Error(tr('El CSV debe tener columnas fecha, descripción e importe (o débito y crédito).'));
  const rows = lines.slice(1).map((line, n): CsvImportRow => {
    const c = parseCSVLine(line, sep);
    const num = (i: number) => (i >= 0 && c[i]?.trim() ? Math.abs(signedAmount(c[i])) : 0);
    const amount = split ? num(iCred) - num(iDeb) : signedAmount(c[iAmt] ?? '');
    const t = norm(c[iType] ?? '');
    const isExpense = /^(gas|exp|deb|db|cargo|retiro|compra|pago)/.test(t) || (!/^(ing|inc|cr|abono|deposito)/.test(t) && amount < 0);
    return {
      line: n + 2,
      date: normalizeCsvDate(c[iDate] ?? ''),
      amount: Number.isFinite(amount) ? (Math.abs(amount) / 100).toFixed(2) : split ? '' : c[iAmt] ?? '',
      description: (c[iDesc] || tr('Importado')).trim().slice(0, 120),
      type: isExpense ? 'expense' : 'income',
      category: c[iCat] ?? '',
    };
  });
  return { rows, errors: [] };
}

const csvKey = (date: string, amount: number, description: string) => JSON.stringify([date, amount, description]);

export function csvDuplicateKeys(e: Engine, accountId: string): Set<string> {
  const rows = e.all<{ date: string; amount: number; description: string }>(
    'SELECT date, amount, description FROM transactions WHERE account_id = ?', [accountId],
  );
  return new Set(rows.map(({ date, amount, description }) => csvKey(date, amount, description)));
}

function validateCsvRow(row: CsvImportRow) {
  const raw = row.amount.trim();
  const amount = /^\d+(?:[.,]\d{1,2})?$/.test(raw) ? parseAmount(raw.replace(',', '.')) : 0;
  if (!amount) return { field: 'amount', error: tr('importe no válido') } as const;
  const checkedAmount = transactionSchema.shape.amount.safeParse(amount);
  if (!checkedAmount.success) return { field: 'amount', error: checkedAmount.error.issues[0].message } as const;
  const date = normalizeCsvDate(row.date);
  const utc = new Date(`${date}T00:00:00.000Z`);
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== date) {
    return { field: 'date', error: tr('Fecha no válida') } as const;
  }
  return { date, amount, key: csvKey(date, amount, row.description) } as const;
}

export function previewCsvRows(rows: readonly CsvImportRow[], existing: ReadonlySet<string>) {
  const seen = new Set<string>();
  return rows.map((row) => {
    const value = validateCsvRow(row);
    if ('error' in value) return { row, status: 'invalid', field: value.field, error: value.error } as const;
    const duplicate = existing.has(value.key) || seen.has(value.key);
    seen.add(value.key);
    return { row, status: duplicate ? 'duplicate' : 'valid' } as const;
  });
}

function csvAccount(e: Engine, accountId: string, activeOnly: boolean) {
  const acc = e.get<{ currency: Currency; archived: number }>('SELECT currency, archived FROM accounts WHERE id = ?', [accountId]);
  if (!acc || (activeOnly && acc.archived)) throw new Error(tr('Selecciona una cuenta válida'));
  return acc;
}

interface CsvImportSelection {
  selected: ReadonlySet<number>;
  includeDuplicates: ReadonlySet<number>;
}

function writeCsvRows(e: Engine, actor: Actor, accountId: string, rows: readonly CsvImportRow[], selection?: CsvImportSelection): CsvImportResult {
  const res: CsvImportResult = { imported: 0, skipped: 0, errors: [] };
  const skip = (line: number, error?: string) => {
    res.skipped++;
    if (error && res.errors.length < 5) res.errors.push(tr('Fila {v0}: {message}', { v0: line, message: error }));
  };
  if (!rows.length) return res;
  return e.transaction(() => {
    const acc = csvAccount(e, accountId, selection !== undefined);
    const existing = csvDuplicateKeys(e, accountId);
    const cats = e.all<{ id: string; name: string; kind: string }>('SELECT id, name, kind FROM categories');
    for (const row of rows) {
      const value = validateCsvRow(row);
      if ('error' in value) { skip(row.line, value.error); continue; }
      if ((selection && !selection.selected.has(row.line)) || (existing.has(value.key) && !selection?.includeDuplicates.has(row.line))) {
        skip(row.line);
        continue;
      }
      const cat = row.category && cats.find((x) => x.kind === row.type && x.name.toLowerCase() === row.category.toLowerCase());
      // The engine joins nested transactions. A savepoint keeps a failed row's writes out of the batch.
      e.run('SAVEPOINT csv_row');
      try {
        createTransaction(e, actor, { type: row.type, description: row.description, amount: value.amount, currency: acc.currency, date: value.date, accountId, categoryId: cat ? cat.id : null, notes: tr('Importado desde CSV') });
        existing.add(value.key);
        res.imported++;
      } catch (err) {
        e.run('ROLLBACK TO csv_row');
        skip(row.line, (err as Error).message);
      }
      e.run('RELEASE csv_row');
    }
    return res;
  });
}

/** Commit reviewed rows, checking the destination and duplicates again in the write transaction. */
export function confirmCsvImport(e: Engine, actor: Actor, accountId: string, rows: readonly CsvImportRow[], selection: CsvImportSelection): CsvImportResult {
  return writeCsvRows(e, actor, accountId, rows, selection);
}

/** Direct import for existing callers. Repeated rows are skipped. */
export function importTransactionsCSV(e: Engine, actor: Actor, text: string, accountId: string): CsvImportResult {
  csvAccount(e, accountId, false);
  const { rows, errors } = parseTransactionsCSV(text);
  return errors.length ? { imported: 0, skipped: 0, errors } : writeCsvRows(e, actor, accountId, rows);
}
