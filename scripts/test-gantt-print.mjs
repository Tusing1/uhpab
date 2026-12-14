import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import { Document, Packer, Paragraph } from 'docx';
import { DOMParser } from '@xmldom/xmldom';
import { unzipSync, strFromU8 } from 'fflate';

globalThis.DOMParser = DOMParser;
const bundle = buildSync({
  stdin: {
    contents: "export {chapterManuscriptBlocks} from './chapterManuscriptDocx'; export {manuscriptPdfModel} from './manuscriptPdfModel';",
    resolveDir: process.cwd() + '/src/lib',
  },
  platform: 'node', format: 'cjs', bundle: true, packages: 'external', write: false,
});
const module = { exports: {} };
new Function('module', 'require', bundle.outputFiles[0].text)(module, createRequire(import.meta.url));
const { chapterManuscriptBlocks, manuscriptPdfModel } = module.exports;
const label = 'Data collection and quality checks';
const html = rows => '<table>' + rows.map(row => '<tr>' + row.map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') + '</table>';
const read = cell => cell.flatMap(p => p.runs.map(run => run.text)).join('');
const tags = (node, name) => Array.from(node.getElementsByTagName('w:' + name));

async function print(rows) {
  const children = chapterManuscriptBlocks(html(rows), '', { preserveTableHeaders: true });
  const doc = new Document({ sections: [
    { children: [new Paragraph('Cover')] }, { children: [new Paragraph('Preface')] }, { children },
  ] });
  const bytes = await Packer.toBuffer(doc);
  const xml = new DOMParser().parseFromString(strFromU8(unzipSync(bytes)['word/document.xml']), 'application/xml');
  const model = await manuscriptPdfModel(new Blob([bytes]), 'Test');
  const tables = model.blocks.filter(block => block.kind === 'table');
  tags(xml, 'tbl').forEach((table, i) => {
    const widths = tables[i].columnWidths;
    assert.equal(widths.reduce((a,b) => a+b), 9026);
    assert.equal(tags(table, 'tblLayout')[0].getAttribute('w:type'), 'fixed');
    for (const row of tags(table, 'tr')) {
      assert.deepEqual(tags(row, 'tcW').map(cell => Number(cell.getAttribute('w:w'))), widths);
      assert.equal(tags(row, 'cantSplit').length, 1);
    }
  });
  return tables;
}

const months = 'January February March April May June July August September October November December'.split(' ');
for (const count of [2, 8, 9, 12]) {
  const periods = months.slice(0, count);
  const marks = periods.map((_, i) => i % 3 ? 'x' : '');
  const tables = await print([['Activity', ...periods.map(m => m + ' 2027')], [label, ...marks]]);
  assert.equal(tables.length, Math.ceil(count / 8));
  assert.deepEqual(tables.flatMap(t => t.rows[0].slice(1).map(read)), periods.map(m => m.slice(0,3) + '\n2027'));
  assert.deepEqual(tables.flatMap(t => t.cellFills[1].slice(1)), marks.map(m => m ? '#222222' : undefined));
  for (const t of tables) {
    assert.equal(t.headerRows, 1);
    assert.equal(read(t.rows[1][0]), label);
    assert.ok(t.columnWidths[0] >= 3400);
    assert.equal(new Set(t.columnWidths.slice(1)).size, 1);
    const n = t.columnWidths.length;
    assert.ok(t.columnWidths[1] / 9026 * (451.28 - n * 12 - (n + 1) * 0.4) >= 24);
    for (const cell of t.rows[1].slice(1)) {
      assert.equal(cell[0].alignment, 'center');
      if (read(cell)) assert.equal(cell[0].runs[0].color, '#FFFFFF');
    }
  }
}
const [weeks] = await print([['Task','Week 1','Week 2'],['Review',' X ','&nbsp;']]);
assert.equal(weeks.cellFills[1][2], undefined);
assert.equal(read(weeks.rows[0][1]), 'W1');
assert.equal(weeks.cellFills[1][1], '#222222');
const [ordinary] = await print([['Activity','May','June'],['Review','X','Pending']]);
assert.equal(read(ordinary.rows[1][2]), 'Pending');
assert.equal(ordinary.cellFills[1][1], undefined);
console.log('Gantt DOCX and manuscript PDF model checks passed.');
