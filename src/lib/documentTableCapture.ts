import { htmlToDOM, type DOMNode } from 'html-react-parser';
import { detectDocumentSection, type DocumentSection } from './documentSectionDetection';

export const DOCUMENT_TABLE_CAPTURE_VERSION = 'private-document-column-capture-1';
export type CapturedCell = {
  text: string; row: number; column: number; rowSpan: number; columnSpan: number;
  bounds: [number, number, number, number] | null;
};
export type DocumentTable = {
  id: string; title: string | null; sectionId: string; pageNumber: number | null;
  tableNumber: number; method: 'word-native-cells' | 'pdf-positioned-columns';
  rows: CapturedCell[][]; notes: string[]; state: 'captured' | 'needs-review'; reasons: string[];
};
export type DocumentTableCapture = {
  version: typeof DOCUMENT_TABLE_CAPTURE_VERSION; fileHash: string; sourceType: 'pdf' | 'docx';
  pageCount: number | null; tables: DocumentTable[]; unreadablePages: number[]; warnings: string[];
};
export type PositionedTableText = { text: string; x: number; y: number; width: number; height: number; upright: boolean };
const caption = /^table\s+\d+[a-z]?(?:\.\d+)*(?:[.:\s]|$)/i;
const note = /^(?:notes?\s*:|source\s*:|respondent denominator\s*:|n\s*=|multiple (?:responses?|answers?)|single response|one answer per respondent|all categories shown|missing (?:responses|respondents)|no missing (?:responses|respondents)|percentages (?:are )?adjusted|balanced rounding)/i;
const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const bounded = (table: DocumentTable) => {
  if (table.rows.length > 101 || table.rows.some(row => row.length > 12 || row.some(cell => cell.text.length > 500)) || table.notes.join('\n').length > 2000) throw new Error('A table exceeds the safe capture size. Review a smaller table or chapter; no shortened capture was used.');
  return table;
};
const children = (node: DOMNode): DOMNode[] => 'children' in node ? node.children as DOMNode[] : [];
const tag = (node: DOMNode) => 'name' in node ? node.name : '';
const nodeText = (node: DOMNode): string => {
  if (['script', 'style', 'img'].includes(tag(node))) return '';
  if (node.type === 'text') return node.data;
  if (tag(node) === 'br') return ' ';
  return children(node).map(child => nodeText(child) + (/^(?:p|div|li)$/.test(tag(child)) ? ' ' : '')).join('');
};
const descendants = (node: DOMNode, name: string): DOMNode[] => children(node).flatMap(child => tag(child) === name ? [child] : descendants(child, name));

// Mammoth supplies the cell boundaries. No converted HTML is executed or rendered.
export function captureWordTableHtml(html: string): DocumentTable[] {
  if (html.length > 4_000_000) throw new Error('The Word structure exceeds the private capture limit. Review a chapter separately.');
  const nodes = htmlToDOM(html), blocks: DOMNode[] = [];
  const flatten = (node: DOMNode) => {
    if (tag(node) === 'table' || /^(?:p|h[1-6])$/.test(tag(node))) blocks.push(node);
    else children(node).forEach(flatten);
  };
  nodes.forEach(flatten);
  let section: DocumentSection | undefined;
  const tables: DocumentTable[] = [];
  for (const [at, block] of blocks.entries()) {
    if (tag(block) !== 'table') { section = detectDocumentSection(clean(nodeText(block)), section); continue; }
    if (tables.length >= 40) throw new Error('Review at most 40 tables at once. No partial capture was returned.');
    const before: string[] = [];
    for (let n = at - 1; n >= Math.max(0, at - 4) && tag(blocks[n]) !== 'table'; n--) before.unshift(clean(nodeText(blocks[n])));
    let titleAt = -1;
    before.forEach((text, index) => { if (caption.test(text)) titleAt = index; });
    const title = titleAt >= 0 ? before[titleAt] : null;
    const notes = titleAt >= 0 ? before.slice(titleAt + 1).filter(text => note.test(text)) : [];
    for (let n = at + 1; n < Math.min(blocks.length, at + 5) && tag(blocks[n]) !== 'table'; n++) {
      const text = clean(nodeText(blocks[n]));
      if (!note.test(text)) break;
      notes.push(text);
    }
    const reasons: string[] = [];
    const nested = descendants(block, 'table').length > 0;
    const findRows = (node: DOMNode): DOMNode[] => children(node).flatMap(child => tag(child) === 'tr' ? [child] : /^(?:thead|tbody|tfoot)$/.test(tag(child)) ? findRows(child) : []);
    const rowNodes = findRows(block), occupiedUntilRow: number[] = [];
    const rows = rowNodes.map((row, r) => {
      let column = 0;
      return children(row).filter(cell => /^(?:td|th)$/.test(tag(cell))).map(cell => {
        const attrs = 'attribs' in cell ? cell.attribs : {};
        const rowSpan = Number(attrs.rowspan || '1'), columnSpan = Number(attrs.colspan || '1');
        if (![rowSpan, columnSpan].every(span => Number.isInteger(span) && span >= 1 && span <= 101)) throw new Error('A Word cell has an unsupported span. Its columns were not guessed.');
        if (rowSpan !== 1 || columnSpan !== 1) reasons.push('Merged cells are retained with their spans; arithmetic column alignment needs review.');
        while ((occupiedUntilRow[column] ?? 0) > r) column++;
        const startColumn = column;
        for (let c = 0; c < columnSpan; c++) occupiedUntilRow[column++] = r + rowSpan;
        return { text: clean(nodeText(cell)), row: r + 1, column: startColumn + 1, rowSpan, columnSpan, bounds: null };
      });
    });
    if (nested) reasons.push('Nested tables need manual structural review.');
    if (!rows.length || rows.some(row => row.length !== rows[0].length)) reasons.push('The number of cells varies between rows.');
    if (!title) reasons.push('No adjacent table caption establishes this table\'s scope.');
    tables.push(bounded({ id: `word-table-${tables.length + 1}`, title, sectionId: section?.sectionTitle ?? 'unknown', pageNumber: null,
      tableNumber: tables.length + 1, method: 'word-native-cells', rows, notes, state: reasons.length ? 'needs-review' : 'captured', reasons: [...new Set(reasons)] }));
  }
  return tables;
}

type Line = { y: number; items: PositionedTableText[] };
const joined = (items: PositionedTableText[]) => {
  let text = '', right = -Infinity;
  for (const item of [...items].sort((a, b) => a.x - b.x)) {
    text += `${text && item.x - right > .6 ? ' ' : ''}${item.text}`;
    right = item.x + item.width;
  }
  return clean(text);
};
function pageLines(items: PositionedTableText[]) {
  if (items.length > 30_000) throw new Error('This PDF page has too many text fragments for reliable capture.');
  const lines: Line[] = [];
  for (const item of [...items].filter(item => item.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (![item.x, item.y, item.width, item.height].every(Number.isFinite)) throw new Error('The PDF contains invalid text coordinates.');
    const last = lines.at(-1);
    if (last && Math.abs(last.y - item.y) <= Math.min(2, Math.max(1, item.height * .2))) last.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  return lines;
}
const headerKind = (text: string) => /^(?:category|responses?)$/i.test(text) ? 'category'
  : /^(?:count(?:\s*\(n\))?|frequency(?:\s*\([^)]*\))?|n|f)$/i.test(text) ? 'count'
    : /^(?:%|percent(?:age)?(?:\s*\(%\))?)$/i.test(text) ? 'percentage'
      : /^(?:variable|characteristic)$/i.test(text) ? 'variable' : null;
function headerRuns(items: PositionedTableText[]) {
  const runs: PositionedTableText[][] = [];
  for (const item of [...items].sort((a, b) => a.x - b.x)) {
    const last = runs.at(-1), end = last?.at(-1);
    if (last && end && item.x - end.x - end.width <= Math.max(3, item.height * .4)) last.push(item);
    else runs.push([item]);
  }
  return runs;
}

// Only complete, single-page, horizontally aligned frequency grids are admitted.
// A wrapped/overlapping/continued layout is visible but cannot confirm arithmetic.
export function capturePdfTablePage(items: PositionedTableText[], pageNumber: number, width: number, height: number, previous?: DocumentSection) {
  const lines = pageLines(items), tables: DocumentTable[] = [];
  let section = previous;
  for (let at = 0; at < lines.length; at++) {
    const text = joined(lines[at].items);
    if (!caption.test(text)) {
      section = detectDocumentSection(text, section);
      const kinds = headerRuns(lines[at].items).map(run => headerKind(joined(run)));
      if (kinds.includes('category') && kinds.includes('count') && kinds.includes('percentage')) {
        tables.push({ id: `pdf-${pageNumber}-uncaptioned-${at}`, title: null, sectionId: section.sectionTitle, pageNumber, tableNumber: tables.length + 1,
          method: 'pdf-positioned-columns', rows: [], notes: [], state: 'needs-review', reasons: ['A frequency header without a caption may be a continued table; pages were not joined by guesswork.'] });
      }
      continue;
    }
    const table: DocumentTable = { id: `pdf-${pageNumber}-table-${tables.length + 1}`, title: text, sectionId: section?.sectionTitle ?? 'unknown', pageNumber,
      tableNumber: tables.length + 1, method: 'pdf-positioned-columns', rows: [], notes: [], state: 'captured', reasons: [] };
    const fail = (reason: string) => { table.state = 'needs-review'; if (!table.reasons.includes(reason)) table.reasons.push(reason); };
    let end = at + 1;
    while (end < lines.length && !caption.test(joined(lines[end].items)) && detectDocumentSection(joined(lines[end].items), section).sectionTitle === table.sectionId) end++;
    const body = lines.slice(at + 1, end);
    let headerAt = -1;
    for (let n = 0; n < Math.min(5, body.length); n++) {
      const kinds = headerRuns(body[n].items).map(run => headerKind(joined(run)));
      if (kinds.includes('category') && kinds.includes('count') && kinds.includes('percentage')) { headerAt = n; break; }
    }
    if (headerAt < 0) fail('Separate category, count and percentage headers could not be established from page coordinates.');
    else {
      const header = headerRuns(body[headerAt].items), kinds = header.map(run => headerKind(joined(run)));
      if (header.length < 3 || header.length > 4 || kinds.includes(null) || new Set(kinds).size !== kinds.length) fail('The column header is ambiguous or uses an unsupported layout.');
      else {
        const edges = [0, ...header.slice(1).map((run, index) => (run[0].x + Math.max(...header[index].map(item => item.x + item.width))) / 2), width];
        let ended = false;
        table.notes.push(...body.slice(0, headerAt).map(line => joined(line.items)).filter(value => note.test(value)));
        for (const line of body.slice(headerAt)) {
          const value = joined(line.items);
          if (note.test(value)) { table.notes.push(value); ended = true; continue; }
          if (/^\d+$/.test(value) && line.y > height - 45) break;
          const groups = header.map(() => [] as PositionedTableText[]);
          let bad = false;
          for (const item of line.items) {
            const column = edges.findIndex((left, i) => i < header.length && item.x >= left - .5 && item.x < edges[i + 1]);
            if (!item.upright || column < 0 || item.x + item.width > edges[column + 1] + .5) { bad = true; break; }
            groups[column].push(item);
          }
          const cells = groups.map(group => joined(group));
          const populated = cells.filter(Boolean).length;
          if (ended || populated < 3 || bad) {
            // Ordinary prose after a completed table is not a new data row.
            const completed = table.rows.slice(1).some(row => /^total(?:\s|$)/i.test(row[kinds.indexOf('category')].text));
            if (completed && !/\d|%|\b(?:NR|NA)\b/.test(value) && !bad) { ended = true; continue; }
            fail('A row is wrapped, incomplete, overlapping, rotated or interrupted; its columns need review.'); break;
          }
          const row = groups.map((group, column): CapturedCell => {
            const sorted = [...group].sort((a, b) => a.x - b.x);
            if (sorted.some((item, index) => index > 0 && item.x < sorted[index - 1].x + sorted[index - 1].width - .5)) fail('Overlapping text fragments make a cell ambiguous.');
            return { text: cells[column], row: table.rows.length + 1, column: column + 1, rowSpan: 1, columnSpan: 1,
              bounds: group.length ? [Math.min(...group.map(i => i.x)), Math.min(...group.map(i => i.y - i.height)), Math.max(...group.map(i => i.x + i.width)), Math.max(...group.map(i => i.y))] : null };
          });
          table.rows.push(row);
          if (line.y > height - 35) fail('The table reaches the page edge and may continue on another page.');
        }
        if (table.rows.length < 2) fail('No complete data row was captured.');
      }
    }
    if (/\bcontinued\b/i.test([text, ...table.notes].join(' '))) fail('A continued table needs explicit cross-page review.');
    tables.push(bounded(table));
    if (tables.length > 40) throw new Error('Review at most 40 tables at once.');
    at = end - 1;
  }
  return { tables, lastSection: section };
}
