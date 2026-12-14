import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';
import { AlignmentType, HeadingLevel, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, TableLayoutType, Bookmark, InternalHyperlink, ExternalHyperlink } from 'docx';
import { manuscriptCitationSpans, type ManuscriptReferenceLink } from './manuscriptCitationLinks';
import { manuscriptColumnWidths } from './manuscriptTableLayout';

const text = (value: string, bold = false, italics = false, underline = false) => new TextRun({ text: value, font: 'Times New Roman', color: '000000', size: 24, bold, italics, underline: underline ? {} : undefined });
export const hasStructuredManuscriptContent = (html: string) => /<(?:table|ol|ul|strong|em|b|i|u|img|h[1-6])\b/i.test(html);
type InlinePart = { value: string; bold: boolean; italics: boolean; underline: boolean; lineBreak?: boolean };
function inline(nodes: DOMNode[], bold = false, italics = false, underline = false): InlinePart[] {
  return nodes.flatMap(node => {
    if (node instanceof Text) return [{ value: node.data, bold, italics, underline }];
    if (!(node instanceof Element) || ['script', 'style', 'iframe', 'object'].includes(node.name)) return [];
    if (node.name === 'br') return [{ value: '\n', bold, italics, underline, lineBreak: true }];
    return inline(node.children as DOMNode[], bold || ['b', 'strong'].includes(node.name), italics || ['i', 'em'].includes(node.name), underline || node.name === 'u');
  });
}
const inlineText = (nodes: DOMNode[]): string => nodes.map(node => node instanceof Text ? node.data
  : node instanceof Element && !['script', 'style', 'iframe', 'object'].includes(node.name) ? inlineText(node.children as DOMNode[]) : '').join('');
function paragraph(nodes: DOMNode[], element?: Element, prefix = '', forceBold = false, references: ManuscriptReferenceLink[] = [], bibliography = false, tableCell = false) {
  const style = element?.attribs.style || '';
  const alignment = style.match(/text-align:\s*(left|center|right|justify)/i)?.[1];
  const length = (property: string) => {
    const match = style.match(new RegExp(`${property}:\\s*(-?[\\d.]+)(in|pt|px|em)`, 'i'));
    return match ? Number(match[1]) * ({ in: 1440, pt: 20, px: 15, em: 240 }[match[2].toLowerCase()] || 1) : 0;
  };
  const indent = length('text-indent');
  const isHeading = /^h[1-6]$/.test(element?.name || '');
  const isCaption = /^(?:Table|Figure|Picture)\s+\d+(?:\.\d+)*\s*[:.]/i.test(inlineText(nodes).trim());
  const parts: InlinePart[] = [...(prefix ? [{ value: prefix, bold: false, italics: false, underline: false }] : []), ...inline(nodes, forceBold || isHeading)];
  if (isHeading || isCaption) {
    while (parts.length) { parts[0].value=parts[0].value.replace(/^\s+/,''); if(parts[0].value) break; parts.shift(); }
    while (parts.length) { parts[parts.length-1].value=parts[parts.length-1].value.replace(/\s+$/,''); if(parts[parts.length-1].value) break; parts.pop(); }
  }
  const fullText = parts.map(part => part.value).join('');
  const target = bibliography ? references.find(reference => reference.text === fullText.trim()) : undefined;
  const spans = bibliography ? [] : manuscriptCitationSpans(fullText, references);
  // eslint-disable-next-line no-control-regex -- Stop link capture at XML control characters.
  const urls = bibliography ? Array.from(fullText.matchAll(/https?:\/\/[^\s<>"\u0000-\u001f]+/gi)).flatMap(match => {
    const value = match[0].replace(/[.,;]+$/, '');
    try { const url = new URL(value); return url.username || url.password ? [] : [{ start: match.index!, end: match.index! + value.length, url: url.href }]; } catch { return []; }
  }) : [];
  let offset = 0;
  const linkedRuns = parts.flatMap((part): Array<TextRun | InternalHyperlink | ExternalHyperlink> => {
    const start = offset; offset += part.value.length;
    if (part.lineBreak) return [new TextRun({ break: 1 })];
    const cuts = [...new Set([start, offset, ...[...spans, ...urls].flatMap(span => [span.start, span.end]).filter(value => value > start && value < offset)])].sort((a, b) => a - b);
    return cuts.slice(0, -1).map((from, index) => {
      const child = text(part.value.slice(from - start, cuts[index + 1] - start), part.bold, part.italics, part.underline);
      const span = spans.find(item => from >= item.start && from < item.end);
      const url = urls.find(item => from >= item.start && from < item.end);
      return span ? new InternalHyperlink({ anchor: span.anchor, children: [child] }) : url ? new ExternalHyperlink({ link: url.url, children: [child] }) : child;
    });
  });
  return new Paragraph({
    heading: isHeading ? HeadingLevel.HEADING_3 : undefined,
    style: isCaption ? 'ResearchCaption' : undefined,
    keepNext: isHeading || isCaption ? true : undefined,
    keepLines: isHeading || isCaption || bibliography ? true : undefined,
    alignment: ({ left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED })[alignment || (tableCell || bibliography ? 'left' : 'justify')],
    spacing: { line: tableCell ? 240 : 480, after: tableCell || isHeading || isCaption ? 0 : 120 },
    widowControl: true,
    indent: bibliography && !indent && !length('padding-left') ? {left:720, hanging:720}
      : { left: length('padding-left'), ...(indent < 0 ? { hanging: -indent } : { firstLine: indent }) },
    children: target ? [new Bookmark({ id: target.anchor, children: linkedRuns })] : linkedRuns,
  });
}
function tableRows(node: Element): Element[] {
  return node.children.flatMap(child => child instanceof Element ? child.name === 'tr' ? [child] : tableRows(child) : []);
}
export function chapterManuscriptBlocks(html: string, placeholder: string, options: { preserveTableHeaders?: boolean; references?: ManuscriptReferenceLink[]; bibliography?: boolean } = {}): Array<Paragraph | Table> {
  if (!html.trim()) return [new Paragraph({ spacing: { line: 480 }, children: [text(`[[${placeholder}]]`, false, true)] })];
  const nodes = htmlToDOM(html);
  const inspect = (items: DOMNode[], inTable = false) => {
    for (const node of items) {
      if (!(node instanceof Element)) continue;
      if (node.name === 'img') throw new Error('An inline image cannot be safely included in this Word export. Use a checked appendix attachment; no incomplete file was created.');
      if (node.name === 'table' && inTable) throw new Error('Nested tables cannot be safely exported. Simplify this table before downloading; the saved manuscript is unchanged.');
      if (['td', 'th'].includes(node.name) && ['rowspan', 'colspan'].some(key => node.attribs[key] && node.attribs[key] !== '1')) throw new Error('Merged table cells cannot be safely exported. Use an unmerged table before downloading; the saved manuscript is unchanged.');
      inspect(node.children as DOMNode[], inTable || node.name === 'table');
    }
  };
  inspect(nodes);
  const blocks = (nodes: DOMNode[], forceBold = false, tableCell = false): Array<Paragraph | Table> => {
    const makeParagraph = (nodes: DOMNode[], element?: Element, prefix = '', forceBold = false) => paragraph(nodes, element, prefix, forceBold, options.references, options.bibliography, tableCell);
    return nodes.flatMap((node): Array<Paragraph | Table> => {
    if (node instanceof Text) return node.data.trim() ? node.data.split(/\n{2,}/).filter(value => value.trim()).map(value => makeParagraph([new Text(value)], undefined, '', forceBold)) : [];
    if (!(node instanceof Element) || ['script', 'style', 'iframe', 'object'].includes(node.name)) return [];
    if (['p', 'div'].includes(node.name) && !inlineText(node.children as DOMNode[]).replace(/\u00a0/g, ' ').trim()
      && !node.children.some(child => child instanceof Element && ['p', 'div', 'table', 'ol', 'ul', 'img'].includes(child.name))) return [];
    if (node.name === 'table') {
      const sourceRows = tableRows(node).filter(row => row.children.some(child => child instanceof Element && ['td', 'th'].includes(child.name)));
      const columnCount = sourceRows[0]?.children.filter(child => child instanceof Element && ['td', 'th'].includes(child.name)).length || 0;
      if (!columnCount || sourceRows.some(row => row.children.filter(child => child instanceof Element && ['td', 'th'].includes(child.name)).length !== columnCount)) throw new Error('Table columns do not align. Review the table before downloading; no values were removed.');
      const columnWidths = manuscriptColumnWidths(sourceRows.map(row=>row.children.filter(child=>child instanceof Element && ['td','th'].includes(child.name)).map(cell=>inlineText((cell as Element).children as DOMNode[]))));
      const values = sourceRows.map(row => row.children.filter(child=>child instanceof Element && ['td','th'].includes(child.name)).map(cell=>inlineText((cell as Element).children as DOMNode[]).trim()));
      const gantt = columnCount >= 3 && /^(activity|task)$/i.test(values[0][0]) && values[0].slice(1).every(value=>/^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?$/i.test(value)) && values.slice(1).every(row=>row.slice(1).every(value=>!value || /^x$/i.test(value)));
      const rows = sourceRows.map((row,rowIndex) => new TableRow({ cantSplit: true, tableHeader: options.preserveTableHeaders ? row.children.filter(child => child instanceof Element).every(child => child instanceof Element && child.name === 'th') : undefined, children: row.children.filter(child => child instanceof Element && ['td', 'th'].includes(child.name)).map((cell,column) => {
        const element = cell as Element;
        const active = gantt && rowIndex > 0 && column > 0 && /^x$/i.test(values[rowIndex][column]);
        const children = active ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 240, after: 0 }, children: [new TextRun({ text: 'X', font: 'Times New Roman', size: 24, color: 'FFFFFF', bold: true })] })] : blocks(element.children as DOMNode[], !!options.preserveTableHeaders && element.name === 'th', true);
        return new TableCell({ width: { size: columnWidths[column], type: WidthType.DXA }, shading: active ? { fill: '222222' } : undefined, children: children.length ? children : [paragraph([], undefined, '', false, [], false, true)], margins: { top: 80, bottom: 80, left: 100, right: 100 } });
      }) }));
      // Word requires a paragraph after a table; keep that structural marker tiny
      // so a table ending near the margin does not create an empty final page.
      const tableEnd = new Paragraph({ spacing: { line: 20, before: 0, after: 0 }, children: [new TextRun({ text: '', size: 2 })] });
      return rows.length ? [new Table({ width: { size: 9026, type: WidthType.DXA }, columnWidths, layout: TableLayoutType.FIXED, rows }), tableEnd] : [];
    }
    if (['ol', 'ul'].includes(node.name)) return node.children.filter(child => child instanceof Element && child.name === 'li').map((child, index) => makeParagraph((child as Element).children as DOMNode[], child as Element, node.name === 'ol' ? `${index + 1}. ` : '\u2022 '));
    if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'li'].includes(node.name)) return [makeParagraph(node.children as DOMNode[], node, '', forceBold)];
    if (node.children.some(child => child instanceof Element && ['p', 'div', 'table', 'ol', 'ul'].includes(child.name))) return blocks(node.children as DOMNode[], forceBold, tableCell);
    return [makeParagraph(node.children as DOMNode[], node)];
    });
  };
  const hasText = (items: DOMNode[]): boolean => items.some(node => node instanceof Text ? Boolean(node.data.trim()) : node instanceof Element && hasText(node.children as DOMNode[]));
  return hasText(nodes) ? blocks(nodes) : chapterManuscriptBlocks('', placeholder);
}
