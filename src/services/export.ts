/** Report exporters: CSV, Excel (.xlsx), PDF and Notion (Markdown). Everything runs locally.
 *  Visual style: minimal and elegant — white page, midnight text, hairline rules, one gold accent. */
import { saveFile, stamp } from './files';
import { locale, tr } from '../lib/i18n';

export interface ReportColumn { key: string; label: string; money?: boolean; align?: 'left' | 'right' }
export interface ReportTable { name: string; columns: ReportColumn[]; rows: Array<Record<string, string | number | null>> }
export interface Report { signatures?: [string,string]; professionalSignature?: string; statusStamp?: string; logo?: { data: string; width: number; height: number }; title: string; subtitle: string; tables: ReportTable[]; summary?: Array<{ label: string; value: string }>; filters?: Array<{ label: string; value: string }> }

// Brand palette (midnight + gold) for exported documents.
const INK = [20, 48, 77] as const; // #14304D
const TEXT = [38, 42, 51] as const;
const MUTED = [120, 124, 132] as const;
const RULE = [228, 226, 221] as const;
const GOLD = [232, 147, 15] as const; // #E8930F
const STRIPE = [245, 249, 248] as const;
const hex = (c: readonly number[]) => 'FF' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();

const money = (cents: number) => (cents / 100).toFixed(2);
const moneyText = (cents: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
const cellText = (c: ReportColumn, v: string | number | null | undefined) => (c.money && typeof v === 'number' ? moneyText(v) : String(v ?? ''));
const generated = () => tr('Generado por Monto el {v0}', { v0: new Date().toLocaleString(locale) });
const filterDetails = (r: Report) => r.filters?.map(({ label, value }) => `${label}: ${value}`).join('  ·  ');

// Byte-order mark so Excel opens UTF-8 CSV correctly.
const BOM = String.fromCharCode(0xfeff);

function csvCell(v: unknown): string {
  let s = v == null ? '' : String(v);
  // Text another member typed (e.g. "=HYPERLINK(...)") must not run as a formula in Excel; numbers stay numbers.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(t: ReportTable): string {
  const head = t.columns.map((c) => csvCell(c.label)).join(',');
  const body = t.rows.map((r) => t.columns.map((c) => csvCell(c.money && typeof r[c.key] === 'number' ? money(r[c.key] as number) : r[c.key])).join(','));
  return BOM + [head, ...body].join('\r\n');
}

export async function exportCSV(r: Report, slug: string) {
  const parts = r.tables.map((t) => (r.tables.length > 1 ? `# ${t.name}\r\n` : '') + toCSV(t).slice(BOM.length));
  return saveFile(`monto-${slug}-${stamp()}.csv`, BOM + parts.join('\r\n\r\n'), [{ name: 'CSV', extensions: ['csv'] }], 'text/csv');
}

// ---------------------------------------------------------------- Notion (Markdown)
const mdCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** Markdown with real tables: Notion turns it into tables when imported (Import → Markdown) or pasted. */
export function toMarkdown(r: Report): string {
  const out = [`# ${r.title}`, '', `*${r.subtitle}*`, ''];
  if (r.summary?.length) {
    out.push(`| ${r.summary.map((s) => mdCell(s.label)).join(' | ')} |`, `| ${r.summary.map(() => '---').join(' | ')} |`, `| ${r.summary.map((s) => `**${mdCell(s.value)}**`).join(' | ')} |`, '');
  }
  for (const t of r.tables) {
    out.push(`## ${t.name}`, '');
    out.push(`| ${t.columns.map((c) => mdCell(c.label)).join(' | ')} |`);
    out.push(`| ${t.columns.map((c) => (c.money || c.align === 'right' ? '---:' : '---')).join(' | ')} |`);
    for (const row of t.rows) out.push(`| ${t.columns.map((c) => mdCell(cellText(c, row[c.key]))).join(' | ')} |`);
    if (!t.rows.length) out.push(`| ${t.columns.map((_, i) => (i ? '' : tr('Sin datos'))).join(' | ')} |`);
    out.push('');
  }
  out.push('---', `*${generated()}*`, '');
  return out.join('\n');
}

export async function exportNotion(r: Report, slug: string) {
  return saveFile(`monto-${slug}-${stamp()}.md`, toMarkdown(r), [{ name: 'Notion (Markdown)', extensions: ['md'] }], 'text/markdown');
}

// ---------------------------------------------------------------- Excel
export async function buildXLSX(r: Report): Promise<Uint8Array> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Monto';
  wb.created = new Date();
  const font = { name: 'Calibri', color: { argb: hex(TEXT) } };
  const hair = { style: 'hair' as const, color: { argb: hex(RULE) } };
  const imageId = r.logo && wb.addImage({ base64: r.logo.data, extension: 'png' });
  const filters = filterDetails(r);
  r.tables.forEach((t, ti) => {
    const ws = wb.addWorksheet(t.name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '), { views: [{ showGridLines: false }] });
    const n = t.columns.length;
    const withLogo = imageId !== undefined && r.logo && n > 1 ? r.logo : undefined;
    const headingColumn = withLogo ? 2 : 1;
    ws.addRow(withLogo ? ['', 'MONTO'] : ['MONTO']).getCell(headingColumn).font = { ...font, size: 9, bold: true, color: { argb: hex(GOLD) } };
    ws.addRow(withLogo ? ['', r.title] : [r.title]).getCell(headingColumn).font = { ...font, size: 18, bold: true, color: { argb: hex(INK) } };
    const subtitle = r.title === t.name && r.filters ? r.subtitle : `${r.subtitle} · ${t.name}`;
    ws.addRow(withLogo ? ['', subtitle] : [subtitle]).getCell(headingColumn).font = { ...font, size: 10, color: { argb: hex(MUTED) } };
    if (withLogo && imageId !== undefined) {
      ws.getRow(2).height = 24;
      const scale = Math.min(50 / withLogo.width, 50 / withLogo.height);
      ws.addImage(imageId, { tl: { col: 0.14, row: 0.25 }, ext: { width: withLogo.width * scale, height: withLogo.height * scale } });
      if (n > 2) for (let row = 1; row <= 3; row++) ws.mergeCells(row, 2, row, n);
    }
    if (filters) {
      const row = ws.addRow([`${tr('Filtros aplicados')} · ${filters}`]);
      row.height = filters.length > 130 ? 38 : 22;
      if (n > 1) ws.mergeCells(row.number, 1, row.number, n);
      row.getCell(1).font = { ...font, size: 9, color: { argb: hex(INK) } };
      row.getCell(1).alignment = { vertical: 'middle', wrapText: true, indent: 1 };
      row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(STRIPE) } };
    }
    ws.addRow([]);
    if (ti === 0 && r.summary?.length) {
      const labels = ws.addRow(r.summary.map((s) => s.label.toUpperCase()));
      labels.eachCell((c) => { c.font = { ...font, size: 8, color: { argb: hex(MUTED) } }; });
      const values = ws.addRow(r.summary.map((s) => s.value));
      values.eachCell((c) => { c.font = { ...font, size: 13, bold: true, color: { argb: hex(INK) } }; });
      ws.addRow([]);
    }
    const header = ws.addRow(t.columns.map((c) => c.label));
    header.height = 22;
    header.eachCell((cell, i) => {
      const c = t.columns[i - 1];
      cell.font = { ...font, size: 10, bold: true, color: { argb: filters ? 'FFFFFFFF' : hex(INK) } };
      cell.alignment = { vertical: 'middle', horizontal: c?.money || c?.align === 'right' ? 'right' : 'left' };
      cell.border = { bottom: { style: 'medium', color: { argb: hex(INK) } } };
      if (filters) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(INK) } };
    });
    for (const row of t.rows) {
      const added = ws.addRow(t.columns.map((c) => (c.money && typeof row[c.key] === 'number' ? (row[c.key] as number) / 100 : row[c.key])));
      added.height = 19;
      for (let i = 1; i <= n; i++) {
        const cell = added.getCell(i);
        const c = t.columns[i - 1];
        cell.font = { ...font, size: 10 };
        cell.border = { bottom: hair };
        cell.alignment = { vertical: 'middle', horizontal: c.money || c.align === 'right' ? 'right' : 'left' };
        if (filters && (added.number - header.number) % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(STRIPE) } };
        if (c.money) cell.numFmt = '#,##0.00;[Color9]-#,##0.00';
      }
    }
    // Sortable and filterable straight away.
    if (t.rows.length) ws.autoFilter = { from: { row: header.number, column: 1 }, to: { row: header.number + t.rows.length, column: n } };
    ws.views = [{ state: 'frozen', ySplit: header.number, showGridLines: false }];
    t.columns.forEach((c, i) => {
      const longest = Math.max(c.label.length, ...t.rows.slice(0, 500).map((row) => cellText(c, row[c.key]).length));
      ws.getColumn(i + 1).width = Math.max(10, Math.min(50, longest + 4));
    });
    ws.pageSetup = { orientation: n > 5 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } };
    ws.headerFooter = { oddFooter: `&L&8${generated()}&R&8&P / &N` };
  });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export async function exportXLSX(r: Report, slug: string) {
  return saveFile(`monto-${slug}-${stamp()}.xlsx`, await buildXLSX(r), [{ name: 'Excel', extensions: ['xlsx'] }], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

// ---------------------------------------------------------------- PDF
export async function buildPDF(r: Report): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const wide = r.tables.some((t) => t.columns.length > 6);
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: wide ? 'landscape' : 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const M = 48;

  if (r.logo) {
    const scale = Math.min(128 / r.logo.width, 35 / r.logo.height);
    doc.addImage(r.logo.data, 'PNG', M, 22, r.logo.width * scale, r.logo.height * scale);
  } else {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK);
    doc.text('monto', M, 52);
    doc.setFillColor(...GOLD); doc.circle(M + doc.getTextWidth('monto') + 4, 49.5, 2.2, 'F');
  }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
  doc.text(r.subtitle, W - M, 52, { align: 'right' });
  doc.setDrawColor(...RULE); doc.setLineWidth(0.6); doc.line(M, 64, W - M, 64);

  doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.setTextColor(...INK);
  doc.text(r.title, M, 104);
  doc.setFillColor(...GOLD); doc.rect(M, 114, 28, 2, 'F');
  if (r.statusStamp) {
    const ink = [23, 101, 65] as const;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...ink);
    const width = doc.getTextWidth(r.statusStamp) + 24;
    const x = W - M - width;
    doc.setDrawColor(...ink); doc.setLineWidth(0.9);
    doc.roundedRect(x, 109, width, 21, 3, 3);
    doc.text(r.statusStamp, x + width / 2, 123, { align: 'center' });
  }
  let y = 140;
  const filters = filterDetails(r);
  if (filters) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...INK);
    const lines: string[] = doc.splitTextToSize(`${tr('Filtros aplicados')} · ${filters}`, W - 2 * M - 20);
    const height = lines.length * 11 + 16;
    doc.setFillColor(...STRIPE);
    doc.roundedRect(M, y, W - 2 * M, height, 5, 5, 'F');
    doc.text(lines, M + 10, y + 14, { lineHeightFactor: 11 / 9 });
    y += height + 14;
  }

  if (r.summary?.length) {
    const items = r.summary.slice(0, 4);
    const colW = (W - 2 * M) / items.length;
    items.forEach((s, i) => {
      const x = M + i * colW;
      if (i) { doc.setDrawColor(...RULE); doc.line(x - 10, y, x - 10, y + 34); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED); doc.text(s.label.toUpperCase(), x, y + 9);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...INK); doc.text(s.value, x, y + 29);
    });
    y += 62;
  }

  for (const t of r.tables) {
    if (y > doc.internal.pageSize.getHeight() - 120) { doc.addPage(); y = 64; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...INK);
    doc.text(t.name, M, y + 10);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(String(t.rows.length), W - M, y + 10, { align: 'right' });
    autoTable(doc, {
      startY: y + 20,
      theme: filters ? 'striped' : 'plain',
      head: [t.columns.map((c) => c.label)],
      body: t.rows.length ? t.rows.map((row) => t.columns.map((c) => cellText(c, row[c.key]))) : [[tr('Sin datos'), ...t.columns.slice(1).map(() => '')]],
      styles: { font: 'helvetica', fontSize: 8.5, textColor: [...TEXT], cellPadding: { top: 6, bottom: 6, left: 4, right: 4 }, lineColor: [...RULE], lineWidth: { bottom: 0.4 } },
      headStyles: { fontStyle: 'bold', fontSize: 7.5, textColor: filters ? 255 : [...INK], fillColor: filters ? [...INK] : false, lineColor: [...INK], lineWidth: { bottom: 0.9 } },
      alternateRowStyles: filters ? { fillColor: [...STRIPE] } : undefined,
      columnStyles: Object.fromEntries(t.columns.map((c, i) => [i, { halign: c.money || c.align === 'right' ? 'right' : 'left' }])),
      didParseCell: (d) => {
        const c = t.columns[d.column.index];
        if (d.section === 'head') d.cell.styles.halign = c?.money || c?.align === 'right' ? 'right' : 'left';
        if (d.section === 'body' && c?.money && String(d.cell.raw).startsWith('-')) d.cell.styles.textColor = [176, 72, 60];
      },
      margin: { left: M, right: M, top: 64 },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 34;
  }

  if (r.signatures) {
    if (y + 100 > doc.internal.pageSize.getHeight() - 56) { doc.addPage(); y = 60; }
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(...INK);
    doc.text(tr('Firmas'),M,y+8);
    const column = (W - 2*M - 24)/2;
    r.signatures.forEach((label,index)=>{
      const x=M+index*(column+24);
      if (index === 1 && r.professionalSignature) {
        doc.setFont('times', 'italic'); doc.setFontSize(25); doc.setTextColor(...INK);
        doc.text(r.professionalSignature, x + 10, y + 53);
      }
      doc.setDrawColor(...MUTED); doc.line(x,y+66,x+column,y+66);
      doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(...INK);doc.text(label,x,y+81);
    });
  }
  const pages = doc.getNumberOfPages();
  const H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (r.statusStamp) {
      doc.saveGraphicsState();
      doc.setGState(doc.GState({ opacity: 0.12 }));
      doc.setFont('helvetica', 'bold'); doc.setFontSize(42); doc.setTextColor(23, 101, 65);
      doc.text(r.statusStamp, W / 2, H * 0.56, { align: 'center', angle: 28 });
      doc.restoreGraphicsState();
    }
    doc.setDrawColor(...RULE); doc.setLineWidth(0.6); doc.line(M, H - 40, W - M, H - 40);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED);
    doc.text(generated(), M, H - 26);
    doc.text(tr('Página {i} de {pages}', { i, pages }), W - M, H - 26, { align: 'right' });
  }
  return new Uint8Array(doc.output('arraybuffer'));
}

export async function exportPDF(r: Report, slug: string) {
  return saveFile(`monto-${slug}-${stamp()}.pdf`, await buildPDF(r), [{ name: 'PDF', extensions: ['pdf'] }], 'application/pdf');
}
