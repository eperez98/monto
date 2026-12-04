import { describe, expect, it } from 'vitest';
import { buildPDF, buildXLSX, toCSV, toMarkdown, type Report } from './export';
import logo from '../../assets/brand/logo-mark.png?inline';

const report: Report = {
  title: 'Informe', subtitle: 'Noviembre 2026',
  summary: [{ label: 'Ingresos', value: 'B/. 1,000.00' }],
  tables: [{ name: 'Detalle', columns: [{ key: 'd', label: 'Descripción' }, { key: 'a', label: 'Importe', money: true }], rows: [{ d: 'Super | 99', a: 123456 }, { d: 'Reembolso', a: -500 }] }],
};

describe('exports', () => {
  it('includes the branded filter summary without putting metadata into the sortable data or CSV', async () => {
    const branded = {
      ...report,
      summary: undefined,
      logo: { data: logo, width: 512, height: 512 },
      filters: [{ label: 'Cuenta', value: 'Cuenta de ejemplo' }],
    };
    const { default: ExcelJS } = await import('exceljs');
    const book = new ExcelJS.Workbook();
    const bytes = await buildXLSX(branded);
    await book.xlsx.load(bytes.buffer as ArrayBuffer);
    const sheet = book.worksheets[0];
    expect(sheet.getImages()).toHaveLength(1);
    expect(sheet.getCell('A4').value).toContain('Cuenta de ejemplo');
    expect(sheet.autoFilter).toBe('A6:B8');
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 6 });
    expect(sheet.getCell('B8').value).toBe(-5);
    const pdf = new TextDecoder().decode(await buildPDF(branded));
    expect(pdf).toContain('/Subtype /Image');
    expect(pdf).toContain('Cuenta de ejemplo');
    expect(toCSV(branded.tables[0])).not.toContain('Cuenta de ejemplo');
  }, 15_000);

  it('adds one visible paid stamp and a watermark to every page of a paid PDF', async () => {
    const table = { ...report.tables[0], rows: Array.from({ length: 120 }, (_, i) => ({ d: `Servicio ${i + 1}`, a: 1000 })) };
    const pdf = new TextDecoder().decode(await buildPDF({ ...report, tables: [table], statusStamp: 'COBRADO / PAGADO' }));
    const pages = pdf.match(/\/Type \/Page\b/g)?.length ?? 0;
    expect(pages).toBeGreaterThan(1);
    expect(pdf.match(/\(COBRADO \/ PAGADO\)/g)).toHaveLength(pages + 1);
    const ordinary = new TextDecoder().decode(await buildPDF(report));
    expect(ordinary).not.toContain('COBRADO / PAGADO');
  });

  it('builds Notion-ready Markdown tables with right-aligned money and escaped pipes', () => {
    const md = toMarkdown(report);
    expect(md).toContain('# Informe');
    expect(md).toContain('| Descripción | Importe |');
    expect(md).toContain('| --- | ---: |');
    expect(md).toContain(String.raw`| Super \| 99 | 1,234.56 |`);
    expect(md).toContain('| Reembolso | -5.00 |');
    expect(md).toContain('| **B/. 1,000.00** |');
  });

  it('writes CSV with a BOM and plain decimals', () => {
    const csv = toCSV(report.tables[0]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Super | 99,1234.56');
  });

  it('neutralizes spreadsheet formulas in CSV text but keeps negative amounts numeric', () => {
    const csv = toCSV({ name: 'x', columns: [{ key: 'd', label: 'D' }, { key: 'a', label: 'A', money: true }], rows: [{ d: '=HYPERLINK("http://x","y")', a: -500 }, { d: '@SUM(A1)', a: 100 }, { d: '-12', a: 1 }] });
    expect(csv).toContain(`"'=HYPERLINK(""http://x"",""y"")",-5.00`);
    expect(csv).toContain("'@SUM(A1),1.00");
    expect(csv).toContain('\r\n-12,0.01');
  });
});
