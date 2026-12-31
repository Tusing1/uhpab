import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';
import { AlignmentType, HeadingLevel, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, TableLayoutType, Bookmark, InternalHyperlink, ExternalHyperlink, VerticalAlign } from 'docx';
import { manuscriptCitationSpans, type ManuscriptReferenceLink } from './manuscriptCitationLinks';
import { ganttPanels, ganttPeriods, manuscriptColumnWidths, questionItems } from './manuscriptTableLayout';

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
function paragraph(nodes: DOMNode[], element?: Element, prefix = '', forceBold = false, references: ManuscriptReferenceLink[] = [], bibliography = false, tableCell = false, linkRow = false, startSheet = false) {
  const style = element?.attribs.style || '';
  const boundary = !tableCell && /^((?:Content|Geographical|Time) scope):/i.exec(inlineText(nodes).trim());
  const alignment = style.match(/text-align:\s*(left|center|right|justify)/i)?.[1];
  const length = (property: string) => {
    const match = style.match(new RegExp(`${property}:\\s*(-?[\\d.]+)(in|pt|px|em)`, 'i'));
    return match ? Number(match[1]) * ({ in: 1440, pt: 20, px: 15, em: 240 }[match[2].toLowerCase()] || 1) : 0;
  };
  const indent = length('text-indent');
  const isHeading = /^h[1-6]$/.test(element?.name || '') ||
    (!tableCell && !bibliography && /^([1-5]\.\d+\.\d+)\s+\p{Lu}[^\n.!?]{1,110}$/u.test(inlineText(nodes).trim()));
  const isCaption = /^(?:Table|Figure|Picture)\s+\d+(?:\.\d+)*\s*[:.]/i.test(inlineText(nodes).trim());
  const parts: InlinePart[] = [...(prefix ? [{ value: prefix, bold: false, italics: false, underline: false }] : []), ...inline(nodes, forceBold || isHeading)];
  if (isHeading || isCaption) {
    while (parts.length) { parts[0].value=parts[0].value.replace(/^\s+/,''); if(parts[0].value) break; parts.shift(); }
    while (parts.length) { parts[parts.length-1].value=parts[parts.length-1].value.replace(/\s+$/,''); if(parts[parts.length-1].value) break; parts.pop(); }
  }
  const fullText = parts.map(part => part.value).join('');
  // Only style a recognisable APA journal tail. Leave other publication types alone.
  const journal=bibliography && /\((?:19|20)\d\d[a-z]?\)\./i.test(fullText)
    ? /[.?!]\s+([\p{Lu}][^.!?;:/\n]{1,145},\s*\d{1,4})(?=(?:\([^)]+\))?,\s*(?:Article\s+|[a-z]?\d))/u.exec(fullText) : null;
  const italic=journal ? [{start:journal.index+journal[0].length-journal[1].length,end:journal.index+journal[0].length}] : [];
  const target = bibliography ? references.find(reference => reference.text === fullText.trim().replace(/\s+/g,' ')) : undefined;
  const spans = bibliography ? [] : manuscriptCitationSpans(fullText, references);
  // eslint-disable-next-line no-control-regex -- Stop link capture at XML control characters.
  const urls = bibliography || fullText.includes('https://www.openstreetmap.org/') ? Array.from(fullText.matchAll(/https?:\/\/[^\s<>"\u0000-\u001f]+/gi)).flatMap(match => {
    const value = match[0].replace(/[.,;]+$/, '');
    try { const url = new URL(value); return url.username || url.password ? [] : [{ start: match.index!, end: match.index! + value.length, url: url.href }]; } catch { return []; }
  }) : [];
  let offset = 0;
  const linkedRuns = parts.flatMap((part): Array<TextRun | InternalHyperlink | ExternalHyperlink> => {
    const start = offset; offset += part.value.length;
    if (part.lineBreak) return [new TextRun({ break: 1 })];
    const cuts = [...new Set([start, offset, ...[...spans, ...urls,...italic].flatMap(span => [span.start, span.end]).filter(value => value > start && value < offset)])].sort((a, b) => a - b);
    return cuts.slice(0, -1).map((from, index) => {
      const child = text(part.value.slice(from - start, cuts[index + 1] - start), part.bold, part.italics || italic.some(s=>s.start<=from && from<s.end), part.underline);
      const span = spans.find(item => from >= item.start && from < item.end);
      const url = urls.find(item => from >= item.start && from < item.end);
      return span ? new InternalHyperlink({ anchor: span.anchor, children: [child] }) : url ? new ExternalHyperlink({ link: url.url, children: [child] }) : child;
    });
  });
  return new Paragraph({
    heading: isHeading ? HeadingLevel.HEADING_3 : undefined,
    pageBreakBefore: startSheet || undefined,
    style: isCaption ? 'ResearchCaption' : undefined,
    keepNext: isHeading || isCaption || linkRow || (boundary && !/^time/i.test(boundary[1])) || /break-after:\s*avoid/i.test(style) ? true : undefined,
    keepLines: isHeading || isCaption || bibliography || boundary || /break-inside:\s*avoid/i.test(style) ? true : undefined,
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
export function chapterManuscriptBlocks(html: string, placeholder: string, options: { preserveTableHeaders?: boolean; references?: ManuscriptReferenceLink[]; bibliography?: boolean; instrument?:boolean; tableLabel?:string } = {}): Array<Paragraph | Table> {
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
  let tableNumber=0;
  const blocks = (nodes: DOMNode[], forceBold = false, tableCell = false): Array<Paragraph | Table> => {
    const makeParagraph = (children: DOMNode[], element?: Element, prefix = '', forceBold = false) => {
      const label=inlineText(children).trim();
      const instrumentHeading=!!options.instrument && !tableCell && /^(?:[A-Z]\. (?:Visit observation sheet|Exit interview|Session log(?: \(.+\))?)|Section [A-Z]: .{1,80}|Coding and analysis)$/i.test(label);
      // Short respondent sections flow together. Keep keys off the participant sheet.
      const startSheet = !!options.instrument && !tableCell && !!element &&
        ((instrumentHeading && /^(?:[A-Z]\. (?:Exit interview|Session log)|Coding and analysis)/i.test(label)) ||
          (element.name==='h3' && /\b(?:analyst|scoring|answer key|coding (?:guide|key)|researcher only|page \d+)\b/i.test(label))) &&
        nodes.slice(0,nodes.indexOf(element)).some(n=>n instanceof Element && n.name==='table');
      return paragraph(children, element, prefix, forceBold || instrumentHeading, options.references, options.bibliography, tableCell, instrumentHeading, startSheet);
    };
    return nodes.flatMap((node): Array<Paragraph | Table> => {
    if (node instanceof Text) return node.data.trim() ? node.data.split(/\n{2,}/).filter(value => value.trim()).map(value => makeParagraph([new Text(value)], undefined, '', forceBold)) : [];
    if (!(node instanceof Element) || ['script', 'style', 'iframe', 'object'].includes(node.name)) return [];
    if (['p', 'div'].includes(node.name) && !inlineText(node.children as DOMNode[]).replace(/\u00a0/g, ' ').trim()
      && !node.children.some(child => child instanceof Element && ['p', 'div', 'table', 'ol', 'ul', 'img'].includes(child.name))) return [];
    if (node.name === 'table') {
      const sourceRows = tableRows(node).filter(row => row.children.some(child => child instanceof Element && ['td', 'th'].includes(child.name)));
      const columnCount = sourceRows[0]?.children.filter(child => child instanceof Element && ['td', 'th'].includes(child.name)).length || 0;
      if (!columnCount || sourceRows.some(row => row.children.filter(child => child instanceof Element && ['td', 'th'].includes(child.name)).length !== columnCount)) throw new Error('Table columns do not align. Review the table before downloading; no values were removed.');
      const cells = sourceRows.map(row => row.children.filter((child): child is Element =>
        child instanceof Element && ['td', 'th'].includes(child.name)));
      const values = cells.map(row => row.map(cell => inlineText(cell.children as DOMNode[])));
      const periods = ganttPeriods(values.map(row => row.map(value => value.trim())));
      const preceding=nodes.slice(0,nodes.indexOf(node)).reverse().find(n=>n instanceof Element);
      const label=preceding instanceof Element?inlineText(preceding.children as DOMNode[]).trim():'';
      const captioned=/^Table\s+[A-Z]?\d/i.test(label)||node.children.some(n=>n instanceof Element&&n.name==='caption');
      const items=options.instrument && !captioned && options.tableLabel!=='Table A' && !node.children.some(n=>n instanceof Element && n.name==='tfoot')
        ? questionItems(values.map(row=>row.map(value=>value.trim()))) : undefined;
      if(items)return items.map(({code,question,choices},i)=>new Paragraph({
        alignment:AlignmentType.LEFT,keepLines:true,spacing:{line:300,before:140,after:80},
        children:[text((i+1)+'. '+question+' ('+code+')',true),
          ...choices.flatMap((choice,j)=>[new TextRun({break:1}),text('      '+String.fromCharCode(97+j)+')   '+choice)])]
      }));
      const tableIndex=++tableNumber;
      const caption=!options.tableLabel || captioned ? '' : options.tableLabel==='Table A'
        ? 'Table A'+tableIndex+': '+(preceding instanceof Element && preceding.name==='h3' && label && label.length<=90 ? label.replace(/^Tool \d+:\s*/i,'') : 'Data extraction sheet')
        : options.tableLabel.replace('{n}',String(tableIndex))+(!options.tableLabel.includes('{n}')&&tableIndex>1?' (continued)':'');
      const table = (columnWidths: number[], rows: TableRow[]) => [
        ...(caption?[new Paragraph({style:'ResearchCaption',keepNext:true,keepLines:true,children:[text(caption,true)]})]:[]),
        new Table({ width: { size: 9026, type: WidthType.DXA }, columnWidths, layout: TableLayoutType.FIXED, rows }),
        // Word needs a paragraph between tables; avoid an empty trailing page.
        new Paragraph({ spacing: { line: 20, before: 0, after: 0 }, children: [new TextRun({ text: '', size: 2 })] }),
      ];
      const content = (element: Element, bold: boolean, linkRow = false) => {
        if (linkRow && element.children.every(item=>item instanceof Text))
          return [paragraph(element.children as DOMNode[], undefined, '', bold, [], false, true, true)];
        const children = blocks(element.children as DOMNode[], bold, true);
        return children.length ? children : [paragraph([], undefined, '', false, [], false, true)];
      };
      if (periods) {
        const compact = cells.length <= 10 && values.every(row=>row[0].length <= 60);
        return ganttPanels(periods).flatMap(({ start, headers, widths }) => {
          const rows = cells.map((row, index) => {
            const header = index === 0;
            return new TableRow({
              cantSplit: true, tableHeader: header,
              children: widths.map((size, column) => {
                const active = !header && column > 0 && !!values[index][start + column].trim();
                const lines = header && column ? headers[column - 1] : [];
                return new TableCell({
                  width: { size, type: WidthType.DXA },
                  verticalAlign: VerticalAlign.CENTER,
                  margins: { top: 80, bottom: 80, left: column ? 30 : 100, right: column ? 30 : 100 },
                  shading: active ? { fill: '222222' } : header ? { fill: 'F2F2F2' } : undefined,
                  children: column === 0 ? content(row[0], header, header || compact && index < cells.length-1) : [new Paragraph({
                    alignment: AlignmentType.CENTER, keepNext: header || compact && index < cells.length-1,
                    spacing: { line: 240, before: 0, after: 0 },
                    children: active
                      ? [new TextRun({ text: 'X', font: 'Times New Roman', size: 24, color: 'FFFFFF', bold: true })]
                      : lines.map((line, i) => new TextRun({ text: line, font: 'Times New Roman', size: 24, bold: true, break: i })),
                  })],
                });
              }),
            });
          });
          return table(widths, rows);
        });
      }
      const columnWidths = manuscriptColumnWidths(values);
      const shortTable = values.length<=4 && values.every(row=>row.length<=5 && row.every(value=>value.length<=75));
      const compactComparison = values[0][0]==='Measure' && values[0][1]==='Valid n'
        && values.length<=7 && values[0].length<=6
        && values.every(row=>row[0].length<=(row.length<=4?135:94)
          && row.slice(1).every(value=>value.length<=18) && row.every(value=>!value.includes('\n')));
      return table(columnWidths, cells.map((row,index) => new TableRow({
        cantSplit: true,
        tableHeader: options.preserveTableHeaders ? row.every(cell => cell.name === 'th') : undefined,
        children: row.map((cell, column) => new TableCell({
          width: { size: columnWidths[column], type: WidthType.DXA },
          shading: cell.name === 'th' ? {fill:'F2F2F2'} : undefined,
          children: content(cell, (!!options.preserveTableHeaders && cell.name === 'th') || /^total$/i.test(values[index][0].trim()), cell.name === 'th' || (shortTable || compactComparison) && index < cells.length-1),
          margins: { top: 80, bottom: 80, left: 100, right: 100 },
        })),
      })));
    }
    // Expand only the blank four-field log. Never replace a recorded measurement.
    if(options.instrument && !tableCell && node.name==='p' &&
      /^Position:\s*_+\s+Time:\s*_+:_+\s+Patients ahead:\s*_+\s+Active rooms:\s*_+$/i.test(inlineText(node.children as DOMNode[]).trim()) &&
      nodes.slice(0,nodes.indexOf(node)).some(n=>n instanceof Element && /^(?:[A-Z]\.\s*)?Session log\b/i.test(inlineText(n.children as DOMNode[]).trim()))){
      const row='<tr><td>_____</td><td>____:____</td><td>_____</td><td>_____</td></tr>';
      return chapterManuscriptBlocks('<table><tr><th>Position</th><th>Time (24 h)</th><th>Patients ahead</th><th>Active rooms</th></tr>'+row.repeat(14)+'</table>','',
        {preserveTableHeaders:true,tableLabel:'Table A'+(++tableNumber)+': Clinic session record'});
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
