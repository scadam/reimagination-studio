import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, describe, expect, it } from 'vitest';
import { repoPath } from '../env';
import { extract } from './index';
import { readWorkbook } from './workbook';

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (items: Array<[string, string, string, boolean?]>) =>
  `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items
    .map(([id, type, target, external]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

/**
 * A finance workbook with what makes real ones hard to read: hidden and very hidden sheets, a chart sheet, shared and copied
 * formulas, an array formula, a link to another workbook, a what-if data table, a table, a pivot table, validation lists (classic
 * and Excel 2010 style), defined names, a Power Query connection, macros, a comment, an error value and dates.
 */
function financeWorkbook(): JSZip {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8"?><workbook ${NS}><sheets>
<sheet name="Inputs" sheetId="1" r:id="rId1"/><sheet name="Calc" sheetId="2" r:id="rId2"/><sheet name="Lookups" sheetId="3" state="hidden" r:id="rId3"/>
<sheet name="Engine" sheetId="4" state="veryHidden" r:id="rId4"/><sheet name="Chart1" sheetId="5" r:id="rId5"/></sheets>
<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">Calc!$A$1:$D$6</definedName>
<definedName name="TaxRate">Lookups!$B$2</definedName><definedName name="Rates" localSheetId="1">Calc!$B$2:$B$6</definedName></definedNames>
<externalReferences><externalReference r:id="rId9"/></externalReferences><pivotCaches><pivotCache cacheId="5" r:id="rId10"/></pivotCaches></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', rels([
    ['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'worksheet', 'worksheets/sheet3.xml'],
    ['rId4', 'worksheet', 'worksheets/sheet4.xml'], ['rId5', 'chartsheet', 'chartsheets/sheet1.xml'], ['rId9', 'externalLink', 'externalLinks/externalLink1.xml'],
    ['rId10', 'pivotCacheDefinition', 'pivotCache/pivotCacheDefinition1.xml'], ['rId11', 'styles', 'styles.xml'], ['rId12', 'sharedStrings', 'sharedStrings.xml'],
  ]));
  zip.file('xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8"?><sst ${NS}>${['Supplier', 'Risk', 'Reviewed on', 'Qty', 'Price', 'Net', 'Tax', 'Low', 'Region', 'Rate']
    .map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`);
  zip.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8"?><styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>
<cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="10"/></cellXfs></styleSheet>`);
  // Inputs: a header, typed inputs with drop-downs, a date in each date style, a hidden row and a hidden column.
  zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS} xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main">
<dimension ref="A1:D5"/><cols><col min="4" max="4" hidden="1"/></cols><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
<row r="2"><c r="A2" t="inlineStr"><is><t>Contoso Metals</t></is></c><c r="B2" t="s"><v>7</v></c><c r="C2" s="1"><v>46340</v></c></row>
<row r="3"><c r="A3" t="inlineStr"><is><t>Fabrikam &amp; Sons</t></is></c><c r="C3" s="2"><v>46340.5</v></c><c r="D3" s="3"><v>0.125</v></c></row>
<row r="5" hidden="1"><c r="A5" t="b"><v>1</v></c></row></sheetData>
<sheetProtection sheet="1"/><mergeCells count="1"><mergeCell ref="A4:C4"/></mergeCells>
<dataValidations count="1"><dataValidation type="list" sqref="B2:B4"><formula1>"Low,Medium,High"</formula1></dataValidation></dataValidations>
<extLst><ext uri="{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}"><x14:dataValidations count="1"><x14:dataValidation type="list"><x14:formula1><xm:f>Lookups!$A$2:$A$4</xm:f></x14:formula1><xm:sqref>C2:C4</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst></worksheet>`);
  // Calc: a shared formula, a formula copied cell by cell, an array formula, a linked figure, an error and a one-input data table.
  zip.file('xl/worksheets/sheet2.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS}><dimension ref="A1:H6"/><sheetData>
<row r="1"><c r="A1" t="s"><v>3</v></c><c r="B1" t="s"><v>4</v></c><c r="C1" t="s"><v>5</v></c><c r="D1" t="s"><v>6</v></c></row>
${[2, 3, 4, 5, 6].map((r) => `<row r="${r}"><c r="A${r}"><v>${r * 10}</v></c><c r="B${r}"><v>${r}.5</v></c><c r="C${r}">${r === 2 ? '<f t="shared" ref="C2:C6" si="0">A2*B2</f>' : '<f t="shared" si="0"/>'}<v>${r * 10 * (r + 0.5)}</v></c>${r <= 4 ? `<c r="D${r}"><f>C${r}*TaxRate</f><v>1</v></c>` : ''}${r === 2
    ? '<c r="E2"><f t="array" ref="E2">SUM(C2:C6*B2:B6)</f><v>99</v></c><c r="F2"><f>[1]Rates!$B$2*C2</f><v>3</v></c><c r="G2" t="e"><f>VLOOKUP(A2,#REF!,2,FALSE)</f><v>#REF!</v></c><c r="H2"><f t="dataTable" ref="H2:H4" dt2D="0" dtr="0" r1="B1"/><v>7</v></c>'
    : ''}</row>`).join('\n')}</sheetData></worksheet>`);
  zip.file('xl/worksheets/_rels/sheet2.xml.rels', rels([['rId1', 'table', '../tables/table1.xml'], ['rId2', 'pivotTable', '../pivotTables/pivotTable1.xml'], ['rId3', 'comments', '../comments1.xml']]));
  zip.file('xl/tables/table1.xml', `<?xml version="1.0" encoding="UTF-8"?><table ${NS} id="1" name="Table1" displayName="tblCalc" ref="A1:D6"><tableColumns count="4"><tableColumn id="1" name="Qty"/><tableColumn id="2" name="Price"/><tableColumn id="3" name="Net"/><tableColumn id="4" name="Tax"/></tableColumns></table>`);
  zip.file('xl/pivotTables/pivotTable1.xml', `<?xml version="1.0" encoding="UTF-8"?><pivotTableDefinition ${NS} name="PivotByRegion" cacheId="5"><location ref="J2:K6" firstHeaderRow="1" firstDataRow="1" firstDataCol="1"/></pivotTableDefinition>`);
  zip.file('xl/pivotCache/pivotCacheDefinition1.xml', `<?xml version="1.0" encoding="UTF-8"?><pivotCacheDefinition ${NS}><cacheSource type="worksheet"><worksheetSource ref="A1:D6" sheet="Calc"/></cacheSource></pivotCacheDefinition>`);
  zip.file('xl/comments1.xml', `<?xml version="1.0" encoding="UTF-8"?><comments ${NS}><commentList><comment ref="C2"><text><r><t>Check with FP&amp;A</t></r></text></comment></commentList></comments>`);
  zip.file('xl/worksheets/sheet3.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS}><sheetData><row r="1"><c r="A1" t="s"><v>8</v></c><c r="B1" t="s"><v>9</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>North</t></is></c><c r="B2"><v>0.2</v></c></row></sheetData></worksheet>`);
  zip.file('xl/worksheets/sheet4.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Engine seed</t></is></c></row></sheetData></worksheet>`);
  zip.file('xl/chartsheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><chartsheet ${NS}/>`);
  zip.file('xl/charts/chart1.xml', '<?xml version="1.0" encoding="UTF-8"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"/>');
  zip.file('xl/externalLinks/externalLink1.xml', `<?xml version="1.0" encoding="UTF-8"?><externalLink ${NS}><externalBook r:id="rId1"><sheetNames><sheetName val="Rates"/></sheetNames></externalBook></externalLink>`);
  zip.file('xl/externalLinks/_rels/externalLink1.xml.rels', rels([['rId1', 'externalLinkPath', 'file:///C:/Finance/FX%20Rates%202026.xlsx', true]]));
  zip.file('xl/connections.xml', `<?xml version="1.0" encoding="UTF-8"?><connections ${NS}><connection id="1" name="Query - Sales" description="Monthly sales from SharePoint"><dbPr connection="Provider=Microsoft.Mashup.OleDb.1;Data Source=$Workbook$;Location=Sales" command="SELECT * FROM [Sales]"/></connection></connections>`);
  zip.file('xl/vbaProject.bin', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]));
  return zip;
}

describe('reading a workbook', () => {
  it('describes the structure and the formulas behind the figures', async () => {
    const { text, partial } = await readWorkbook(financeWorkbook(), { rowsPerSheet: 100 });
    expect(partial).toBe(false);
    expect(text).toContain('Sheets: 5, 1 hidden, 1 very hidden');
    expect(text).toMatch(/- Inputs: visible · used range A1:D5 · \d+ values · 1 hidden rows · 1 hidden columns · 1 merged ranges · protected/);
    expect(text).toContain('- Lookups: hidden');
    expect(text).toContain('- Engine: very hidden');
    expect(text).toContain('- Chart1: visible · a chart sheet');
    expect(text).toContain('Defined names (2): TaxRate = Lookups!$B$2; Rates [Calc] = Calc!$B$2:$B$6.');
    expect(text).not.toContain('_FilterDatabase');
    expect(text).toContain('Tables: tblCalc on Calc!A1:D6 (columns: Qty, Price, Net, Tax).');
    expect(text).toContain('Inputs!B2:B4: list "Low,Medium,High"');
    expect(text).toContain('Inputs!C2:C4: list =Lookups!$A$2:$A$4');
    expect(text).toContain('[1] file:///C:/Finance/FX Rates 2026.xlsx (sheets Rates), used by 1 formula, e.g. Calc!F2');
    expect(text).toContain('What-if data tables: Calc!H2:H4 (one input: B1 (column)).');
    expect(text).toContain('Pivot tables: PivotByRegion at Calc!J2:K6 (from Calc!A1:D6).');
    expect(text).toContain('Query - Sales (Power Query) — Monthly sales from SharePoint');
    expect(text).toContain('Macros: the workbook carries a VBA project (it was not run).');
    expect(text).toContain('Charts: 1.');
    expect(text).toContain('Error values in the saved results: 1 cells, e.g. #REF! at Calc!G2.');
    expect(text).toContain('Notes and comments: 1, e.g. Calc!C2: "Check with FP&A".');
    // A shared formula and a formula copied cell by cell each appear once, with the cells they fill.
    expect(text).toContain('- C2:C6 (5 cells): =A2*B2');
    expect(text).toContain('- D2:D4 (3 cells): =C2*TaxRate');
    expect(text).toContain('- E2: {=SUM(C2:C6*B2:B6)}');
    expect(text).toContain('- F2: =[1]Rates!$B$2*C2');
    expect(text).toContain('Calc (visible): 11 formula cells, 5 distinct formulas');
    // Dates are written as dates in both styles, and text with an ampersand survives.
    expect(text).toContain('Contoso Metals\tLow\t2026-11-14');
    expect(text).toContain('Fabrikam & Sons\t\t2026-11-14 12:00\t0.125');
    expect(text).toContain('--- Sheet: Engine (very hidden; 1 rows) ---\nEngine seed');
  });

  it('says when only the first rows were read, and still describes every formula', async () => {
    const { text, partial } = await readWorkbook(financeWorkbook(), { rowsPerSheet: 2 });
    expect(partial).toBe(true);
    expect(text).toContain('- C2:C6 (5 cells): =A2*B2');
    expect(text).toContain('--- Sheet: Calc (visible; the first 2 of 6 rows) ---');
  });

  it('shares the room fairly: small sheets stay whole while a big data sheet gives way', async () => {
    const zip = financeWorkbook();
    const big = Array.from({ length: 2000 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}" t="inlineStr"><is><t>Ledger line ${i + 1} with a long description</t></is></c></row>`).join('');
    zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS}><sheetData>${big}</sheetData></worksheet>`);
    const { text, partial } = await readWorkbook(zip, { rowsPerSheet: 4000, chars: 9_000 });
    expect(partial).toBe(true);
    expect(text).toMatch(/--- Sheet: Inputs \(visible; the first \d+ of 2000 rows\) ---/);
    expect(text).toContain('--- Sheet: Calc (visible; 6 rows) ---');
    expect(text).toContain('--- Sheet: Lookups (hidden; 2 rows) ---\nRegion\tRate\nNorth\t0.2');
    expect(text.length).toBeLessThan(9_000);
  });

  it('reads an uploaded workbook through extract', async () => {
    const bytes = await financeWorkbook().generateAsync({ type: 'nodebuffer' });
    const read = await extract('Supplier risk.xlsx', bytes);
    expect(read.status).toBe('read');
    expect(read.text).toContain('--- Workbook structure ---');
    expect(read.text).toContain('--- Formulas by sheet (each distinct formula once, with the cells it fills) ---');
  });

  it('groups copies of a formula whose table columns or sheet names look like cell references', async () => {
    const zip = financeWorkbook();
    const rows = [2, 3, 4].map((r) => `<row r="${r}"><c r="A${r}"><f>IF(tblCalc[[#This Row],[TOTAL E5 PIPE]]&gt;0,'Q1 FY24'!B${r},"No")</f><v>0</v></c></row>`).join('');
    zip.file('xl/worksheets/sheet4.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS}><sheetData>${rows}</sheetData></worksheet>`);
    const { text } = await readWorkbook(zip, { rowsPerSheet: 100 });
    expect(text).toContain(`- A2:A4 (3 cells): =IF(tblCalc[[#This Row],[TOTAL E5 PIPE]]>0,'Q1 FY24'!B2,"No")`);
  });

  it('says when a file is encrypted rather than damaged', async () => {
    const sealed = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(512)]);
    const read = await extract('Budget FY27.xlsx', sealed);
    expect(read.status).toBe('unreadable');
    expect(read.message).toBe('Encrypted by a sensitivity label or a password. Save a copy without encryption and upload that.');
  });
});

/** The Python interpreter, when there is one: the inspector skills carry runs with the standard library only. */
const python = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import zipfile, xml.etree.ElementTree'], { encoding: 'utf8' }).status === 0);

describe.skipIf(!python)('the workbook inspector skills carry (scripts/xlsx_inspect.py)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-xlsx-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const inspect = (file: string, ...args: string[]) => {
    const run = spawnSync(python!, [repoPath('config', 'authoring', 'scripts', 'xlsx_inspect.py'), file, ...args], { encoding: 'utf8' });
    return { ...run, json: run.status === 0 ? JSON.parse(run.stdout) : undefined };
  };

  it('reports the same structure as the Studio reads', async () => {
    const file = path.join(dir, 'Supplier risk.xlsx');
    writeFileSync(file, await financeWorkbook().generateAsync({ type: 'nodebuffer' }));
    const { status, stderr, json } = inspect(file, '--cells', 'Calc!C2:D3', '--cells', "'Inputs'!C2");
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(json.sheets.map((s: { name: string; state: string; kind: string }) => `${s.name}:${s.state}:${s.kind}`))
      .toEqual(['Inputs:visible:worksheet', 'Calc:visible:worksheet', 'Lookups:hidden:worksheet', 'Engine:veryHidden:worksheet', 'Chart1:visible:chartsheet']);
    const calc = json.sheets[1];
    expect(calc.formula_cells).toBe(11);
    expect(calc.formulas).toEqual(expect.arrayContaining([
      { cells: 'C2:C6', count: 5, formula: '=A2*B2' },
      { cells: 'D2:D4', count: 3, formula: '=C2*TaxRate' },
      { cells: 'E2', count: 1, formula: '{=SUM(C2:C6*B2:B6)}' },
    ]));
    expect(json.defined_names.map((n: { name: string }) => n.name)).toEqual(['TaxRate', 'Rates']);
    expect(json.external_links).toEqual([{ index: 1, workbook: 'file:///C:/Finance/FX Rates 2026.xlsx', sheets: ['Rates'], formulas_using: 1, example: 'Calc!F2' }]);
    expect(json.data_tables).toEqual([{ sheet: 'Calc', range: 'H2:H4', two_inputs: false, row_input: null, column_input: 'B1' }]);
    expect(json.pivot_tables).toEqual([{ name: 'PivotByRegion', sheet: 'Calc', range: 'J2:K6', source: 'Calc!A1:D6' }]);
    expect(json.tables[0]).toMatchObject({ name: 'tblCalc', range: 'A1:D6', columns: ['Qty', 'Price', 'Net', 'Tax'] });
    expect(json.validation).toEqual([
      { sheet: 'Inputs', range: 'B2:B4', type: 'list', rule: '"Low,Medium,High"' },
      { sheet: 'Inputs', range: 'C2:C4', type: 'list', rule: 'Lookups!$A$2:$A$4' },
    ]);
    expect(json.connections).toEqual([{ name: 'Query - Sales', power_query: true, description: 'Monthly sales from SharePoint' }]);
    expect(json.macros).toBe(true);
    expect(json.errors).toEqual([{ cell: 'Calc!G2', value: '#REF!' }]);
    // A copy of a shared formula is shown as Excel shows it in that cell.
    expect(json.cells['Calc!C3']).toEqual({ value: 105, formula: '=A3*B3' });
    expect(json.cells['Calc!D2']).toEqual({ value: 1, formula: '=C2*TaxRate' });
    expect(json.cells['Inputs!C2']).toEqual({ value: '2026-11-14', formula: null });
    expect(json.sheets[0]).toMatchObject({ hidden_rows: 1, hidden_columns: 1, merged_ranges: 1, protected: true });
  });

  it('refuses a file that is not a workbook, without a stack trace', () => {
    const file = path.join(dir, 'notes.xlsx');
    writeFileSync(file, 'not a zip');
    const { status, stderr } = inspect(file);
    expect(status).toBe(2);
    expect(stderr).toMatch(/^Could not read .*notes\.xlsx as a workbook/);
  });

  it('says when a workbook is encrypted', () => {
    const file = path.join(dir, 'sealed.xlsx');
    writeFileSync(file, Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(512)]));
    const { status, stderr } = inspect(file);
    expect(status).toBe(2);
    expect(stderr).toContain('it is encrypted (a sensitivity label or a password protects it)');
  });

  it('shows a copied formula as Excel shows it in each cell, leaving table columns and sheet names alone', async () => {
    const zip = financeWorkbook();
    zip.file('xl/worksheets/sheet4.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${NS}><sheetData>
<row r="2"><c r="B2"><f t="shared" ref="B2:B3" si="0">IF(tblCalc[[#This Row],[TOTAL E5 PIPE]]&gt;0,'Q1 FY24'!C2+$A$1,"No")</f><v>0</v></c></row>
<row r="3"><c r="B3"><f t="shared" si="0"/><v>0</v></c></row></sheetData></worksheet>`);
    const file = path.join(dir, 'table refs.xlsx');
    writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
    const { json } = inspect(file, '--cells', 'Engine!B2:B3');
    expect(json.cells['Engine!B3'].formula).toBe(`=IF(tblCalc[[#This Row],[TOTAL E5 PIPE]]>0,'Q1 FY24'!C3+$A$1,"No")`);
  });
});
