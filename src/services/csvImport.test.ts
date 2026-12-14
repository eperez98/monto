import { describe, expect, it } from 'vitest';
import { createAccount, createTransaction, getAccount, listTransactions } from '../db/repo/finance';
import { freshEngine } from '../test/helpers';
import { confirmCsvImport, csvDuplicateKeys, parseTransactionsCSV, previewCsvRows } from './backup';

async function setup() {
  const { e, actor } = await freshEngine();
  const account = createAccount(e, actor, { name: 'Banco', type: 'checking', currency: 'PAB', initialBalance: 0 });
  const addCoffee = () => createTransaction(e, actor, {
    type: 'expense', amount: 450, currency: 'PAB', description: 'Café', date: '2028-02-29', accountId: account.id,
  });
  return { e, actor, account, addCoffee };
}

const header = 'Fecha;Descripción;Monto;Tipo\n';

describe('CSV import preview', () => {
  it('previews without writing and imports corrected calendar dates and amounts', async () => {
    const { e, actor, account } = await setup();
    const { rows } = parseTransactionsCSV(header + '31/02/28;Café;0;DB\n29/02/2027;Pan;-5\n29/02/2028;Fruta;1,50');
    const existing = csvDuplicateKeys(e, account.id);
    expect(previewCsvRows(rows, existing)).toMatchObject([
      { status: 'invalid', field: 'amount' }, { status: 'invalid', field: 'date' }, { status: 'valid' },
    ]);
    expect(listTransactions(e, {})).toEqual([]);
    rows[0].amount = '4,5';
    expect(previewCsvRows(rows, existing)[0]).toMatchObject({ status: 'invalid', field: 'date' });
    rows[0].date = '29/02/28';
    expect(previewCsvRows(rows, existing)[0].status).toBe('valid');

    expect(confirmCsvImport(e, actor, account.id, rows, {
      selected: new Set([rows[0].line, rows[2].line]), includeDuplicates: new Set(),
    })).toEqual({
      imported: 2, skipped: 1, errors: ['Fila 3: Fecha no válida'],
    });
    expect(listTransactions(e, {}).find((tx) => tx.description === 'Café')).toMatchObject({
      date: '2028-02-29', amount: 450, type: 'expense',
    });
    expect(getAccount(e, account.id)?.balance).toBe(-300);
  });

  it('flags database and statement duplicates after edits and allows only opted-in repeats', async () => {
    const { e, actor, account, addCoffee } = await setup();
    addCoffee();
    const { rows } = parseTransactionsCSV(header + '2028-02-29;Café;-4,50\n2028-02-29;Café;-4,51\n2028-02-29;Fruta;3\n2028-02-29;Fruta;3');
    const existing = csvDuplicateKeys(e, account.id);
    expect(previewCsvRows(rows, existing).map((row) => row.status)).toEqual(['duplicate', 'valid', 'valid', 'duplicate']);
    rows[1].amount = '4.50';
    expect(previewCsvRows(rows, existing).map((row) => row.status)).toEqual(['duplicate', 'duplicate', 'valid', 'duplicate']);
    expect(confirmCsvImport(e, actor, account.id, rows, {
      selected: new Set(rows.slice(1).map((row) => row.line)),
      includeDuplicates: new Set([rows[1].line, rows[3].line]),
    })).toEqual({
      imported: 3, skipped: 1, errors: [],
    });
    expect(listTransactions(e, {}).map((tx) => tx.description).sort()).toEqual(['Café', 'Café', 'Fruta', 'Fruta']);
  });

  it('imports only checked rows when earlier matching rows and other valid rows are deselected', async () => {
    const { e, actor, account } = await setup();
    const { rows } = parseTransactionsCSV(header + '2028-02-29;Café;4,50\n2028-02-29;Café;4,50\n2028-02-29;Fruta;3\n2028-02-29;Fruta;3\n2028-02-29;Pan;2');
    expect(previewCsvRows(rows, csvDuplicateKeys(e, account.id)).map((row) => row.status)).toEqual([
      'valid', 'duplicate', 'valid', 'duplicate', 'valid',
    ]);
    expect(confirmCsvImport(e, actor, account.id, rows, {
      selected: new Set([rows[3].line, rows[4].line]), includeDuplicates: new Set([rows[3].line]),
    })).toEqual({ imported: 2, skipped: 3, errors: [] });
    expect(listTransactions(e, {}).map((tx) => tx.description).sort()).toEqual(['Fruta', 'Pan']);
  });

  it('checks current transactions and destination status at confirmation', async () => {
    const { e, actor, account, addCoffee } = await setup();
    const { rows } = parseTransactionsCSV(header + '2028-02-29;Café;-4,50');
    expect(previewCsvRows(rows, csvDuplicateKeys(e, account.id))[0].status).toBe('valid');
    addCoffee();
    const selected = new Set([rows[0].line]);
    expect(confirmCsvImport(e, actor, account.id, rows, { selected, includeDuplicates: new Set() })).toEqual({ imported: 0, skipped: 1, errors: [] });
    e.run('UPDATE accounts SET archived = 1 WHERE id = ?', [account.id]);
    expect(() => confirmCsvImport(e, actor, account.id, rows, { selected, includeDuplicates: selected })).toThrow('Selecciona una cuenta válida');
    expect(listTransactions(e, {})).toHaveLength(1);
  });

  it('rolls back a failed row while keeping successful rows and their audit entries', async () => {
    const { e, actor, account } = await setup();
    const { rows } = parseTransactionsCSV(header + '2028-02-29;Café;-4,50\n2028-02-29;Fruta;3');
    e.run(`CREATE TRIGGER reject_coffee BEFORE INSERT ON activity_log
      WHEN NEW.entity = 'transaction' AND NEW.summary LIKE '%Café%'
      BEGIN SELECT RAISE(ABORT, 'test audit failure'); END`);

    expect(confirmCsvImport(e, actor, account.id, rows, {
      selected: new Set(rows.map((row) => row.line)), includeDuplicates: new Set(),
    })).toEqual({
      imported: 1, skipped: 1, errors: ['Fila 2: test audit failure'],
    });
    expect(listTransactions(e, {}).map((tx) => tx.description)).toEqual(['Fruta']);
    expect(e.scalar("SELECT count(*) FROM activity_log WHERE entity = 'transaction'")).toBe(1);
    expect(getAccount(e, account.id)?.balance).toBe(300);
  });

  it('preserves empty-file and missing-column feedback', () => {
    expect(parseTransactionsCSV('\uFEFF\n ')).toEqual({ rows: [], errors: ['El archivo está vacío'] });
    expect(() => parseTransactionsCSV('Fecha;Descripción\n2028-02-29;Café')).toThrow(
      'El CSV debe tener columnas fecha, descripción e importe (o débito y crédito).',
    );
  });
});
