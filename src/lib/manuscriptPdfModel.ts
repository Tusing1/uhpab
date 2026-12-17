import { unzipSync, strFromU8 } from 'fflate';

export const MANUSCRIPT_PDF_VERSION = 'whole-manuscript-pdf-1';
export const MANUSCRIPT_PDF_LIMITS = { characters: 1_000_000, blocks: 6000, pages: 500, bytes: 25_000_000 };
export type ManuscriptRun = { text: string; bold?: boolean; italics?: boolean; underline?: boolean; linkToDestination?: string; link?: string; color?: string };
type Base = { id: string; region: 'cover' | 'preliminary' | 'main'; breakBefore?: boolean };
export type ManuscriptParagraph = Base & { kind: 'paragraph'; bookmarks?: string[]; runs: ManuscriptRun[]; level: number; caption: boolean; alignment: 'left' | 'right' | 'center' | 'justify'; single: boolean; hanging: boolean; indentPoints?: number; keepNext?: boolean; keepLines?: boolean; spaceAfter?: number };
export type ManuscriptBlock = ManuscriptParagraph
  | Base & { kind: 'table'; rows: ManuscriptParagraph[][][]; headerRows: number; columnWidths?: number[]; cellFills?: (string | undefined)[][] }
  | Base & { kind: 'image'; data: string; width: number; height: number }
  | Base & { kind: 'toc'; list: 'contents' | 'figures' };
export type ManuscriptPdfModel = { version: typeof MANUSCRIPT_PDF_VERSION; title: string; blocks: ManuscriptBlock[] };
const children = (node: Element) => Array.from(node.childNodes).filter((item): item is Element => item.nodeType === 1);
const child = (node: Element, name: string) => children(node).find(item => item.tagName === name);
const all = (node: Element, name: string): Element[] => Array.from(node.getElementsByTagName(name));
const text = (node: Element): string => node.textContent || '';
const val = (node?: Element) => node?.getAttribute('w:val');
const enabled = (node?: Element) => !!node && !['false', '0', 'none', 'off'].includes(val(node) || '');
const xml = (bytes: Uint8Array) => {
  const parsed = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml');
  if (parsed.getElementsByTagName('parsererror').length) throw new Error('The generated manuscript XML could not be read. Nothing was exported.');
  return parsed.documentElement;
};
const base64 = (bytes: Uint8Array) => { let value = ''; for (let n = 0; n < bytes.length; n += 16384) value += String.fromCharCode(...bytes.subarray(n, n + 16384)); return btoa(value); };

/** Only accepts the DOCX just produced by our manuscript builder, never arbitrary uploads. */
export async function manuscriptPdfModel(blob: Blob, title: string, chapterOnly=false): Promise<ManuscriptPdfModel> {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  if (!files['word/document.xml']) throw new Error('The complete manuscript could not be read. Nothing was exported.');
  const document = xml(files['word/document.xml']);
  const body = document && child(document, 'w:body');
  if (!body) throw new Error('The manuscript body is missing. Nothing was exported.');
  const relationships = files['word/_rels/document.xml.rels'] ? xml(files['word/_rels/document.xml.rels']) : undefined;
  const relations = relationships ? children(relationships) : [];
  const blocks: ManuscriptBlock[] = [];
  let region: Base['region'] = chapterOnly?'main':'cover', pendingBreak = false, suppressListBody = false;
  const base = (): Base => ({ id: `manuscript-${blocks.length}`, region, breakBefore: pendingBreak || undefined });
  const paragraph = (node: Element): ManuscriptParagraph => {
    const props = child(node, 'w:pPr'), style = props && val(child(props, 'w:pStyle')) || '';
    const alignment = props && val(child(props, 'w:jc'));
    const runs = all(node, 'w:r').map(run => {
      const props = child(run, 'w:rPr');
      const value = children(run).map(part => part.tagName === 'w:t' ? text(part) : part.tagName === 'w:tab' ? '    ' : part.tagName === 'w:br' && part.getAttribute('w:type') !== 'page' ? '\n' : '').join('');
      const hyperlink = run.parentNode as Element | null;
      const anchor = hyperlink?.tagName === 'w:hyperlink' ? hyperlink.getAttribute('w:anchor') : null;
      const relation = hyperlink?.tagName === 'w:hyperlink' ? relations.find(item=>item.getAttribute('Id')===hyperlink.getAttribute('r:id')) : undefined;
      let link: string | undefined;
      if (relation?.getAttribute('TargetMode') === 'External' && /\/hyperlink$/.test(relation.getAttribute('Type') || '')) {
        try { const url = new URL(relation.getAttribute('Target') || ''); if (/^https?:$/.test(url.protocol) && !url.username && !url.password) link=url.href; } catch { /* Unsafe targets remain ordinary readable text. */ }
      }
      const color = props && val(child(props, 'w:color'));
      return { text: value, bold: enabled(props && child(props, 'w:b')), italics: enabled(props && child(props, 'w:i')), underline: enabled(props && child(props, 'w:u')), linkToDestination: anchor || undefined, link, color: color==='FFFFFF' ? '#FFFFFF' : undefined };
    }).filter(run => run.text);
    if (/^Heading[1-3]$/.test(style) || style==='ResearchCaption') {
      while(runs.length){runs[0].text=runs[0].text.replace(/^\s+/,'');if(runs[0].text)break;runs.shift();}
      while(runs.length){runs[runs.length-1].text=runs[runs.length-1].text.replace(/\s+$/,'');if(runs[runs.length-1].text)break;runs.pop();}
    }
    const spacing = props && child(props, 'w:spacing'), indent = props && child(props, 'w:ind');
    return { ...base(), kind: 'paragraph', bookmarks: all(node, 'w:bookmarkStart').map(item => item.getAttribute('w:name') || '').filter(Boolean), runs, level: /^Heading[1-3]$/.test(style) ? Number(style.slice(-1)) : 0,
      caption: style === 'ResearchCaption', alignment: alignment === 'center' || alignment === 'right' || alignment === 'left' ? alignment : 'justify',
      indentPoints: Math.min(72, Number(indent?.getAttribute('w:hanging') || 0) / 20),
      keepNext: enabled(props && child(props,'w:keepNext')), keepLines: enabled(props && child(props,'w:keepLines')),
      single: spacing?.getAttribute('w:line') === '240', hanging: Number(indent?.getAttribute('w:hanging')) > 0, spaceAfter: Math.max(0, Math.min(24, Number(spacing?.getAttribute('w:after') || 0) / 20)) };
  };
  const push = (block: ManuscriptBlock) => { block.id = `manuscript-${blocks.length}`; blocks.push(block); pendingBreak = false; };
  for (const node of children(body)) {
    if (node.tagName === 'w:sectPr') continue;
    if (node.tagName === 'w:tbl') {
      if (suppressListBody) continue;
      const rows = children(node).filter(row => row.tagName === 'w:tr');
      const cells = rows.map(row => children(row).filter(cell => cell.tagName === 'w:tc').map(cell => {
        if (all(cell, 'w:tbl').length || all(cell, 'w:drawing').length) throw new Error('A nested table or image in a table needs layout review. Download the Word copy instead.');
        return children(cell).filter(p => p.tagName === 'w:p').map(paragraph);
      }));
      if (!cells.length || !cells[0].length || cells.some(row => row.length !== cells[0].length)) throw new Error('The table has inconsistent columns. No incomplete PDF was created.');
      let headerRows = 0;
      for (const row of rows) { if (!all(row, 'w:tblHeader').some(enabled)) break; headerRows++; }
      const columnWidths=all(node,'w:gridCol').map(column=>Number(column.getAttribute('w:w')));
      const cellFills=rows.map(row=>children(row).filter(cell=>cell.tagName==='w:tc').map(cell=>{
        const fill=child(cell,'w:tcPr') && child(child(cell,'w:tcPr')!,'w:shd')?.getAttribute('w:fill');
        return fill==='222222' ? '#222222' : undefined;
      }));
      push({ ...base(), kind: 'table', rows: cells, headerRows, cellFills, columnWidths: columnWidths.length===cells[0].length && columnWidths.every(value=>value>0&&Number.isFinite(value)) ? columnWidths : undefined });
      continue;
    }
    if (node.tagName === 'w:sdt' && suppressListBody) continue;
    if (node.tagName !== 'w:p') throw new Error('A manuscript block has no PDF layout. Download the Word copy instead.');
    const pageBreak = all(node, 'w:br').some(item => item.getAttribute('w:type') === 'page');
    const sectionEnd = all(node, 'w:sectPr').length > 0;
    if (all(node, 'w:pageBreakBefore').some(enabled)) { pendingBreak = true; suppressListBody = false; }
    const item = paragraph(node), value = item.runs.map(run => run.text).join('');
    if (item.level && /^(TABLE OF CONTENTS|LIST OF TABLES, FIGURES AND PICTURES)$/i.test(value)) {
      push(item);
      push({ ...base(), kind: 'toc', list: /^TABLE/.test(value) ? 'contents' : 'figures' });
      suppressListBody = true;
    } else if (!suppressListBody) {
      const drawing = all(node, 'w:drawing');
      if (drawing.length) {
        if (value.trim() || drawing.length !== 1) throw new Error('An image shares a paragraph with text. Download the Word copy while its layout is reviewed.');
        const blip = all(drawing[0], 'a:blip')[0], extent = all(drawing[0], 'wp:extent')[0];
        const relation = relations.find(relation => relation.getAttribute('Id') === blip?.getAttribute('r:embed'));
        const target = relation?.getAttribute('Target') || '';
        if (relation?.getAttribute('TargetMode') || !/^media\/[\w.-]+\.(png|jpe?g)$/i.test(target) || !files[`word/${target}`]) throw new Error('An appendix image cannot be included safely. No incomplete PDF was created.');
        const width = Number(extent?.getAttribute('cx')) / 12700, height = Number(extent?.getAttribute('cy')) / 12700;
        if (!(width > 0 && height > 0)) throw new Error('An appendix image has invalid dimensions.');
        push({ ...base(), kind: 'image', data: `data:image/${/png$/i.test(target) ? 'png' : 'jpeg'};base64,${base64(files[`word/${target}`])}`, width, height });
      } else if (value.trim()) push(item);
    }
    if (pageBreak || sectionEnd) { pendingBreak = true; suppressListBody = false; }
    if (sectionEnd) region = region === 'cover' ? 'preliminary' : 'main';
  }
  const totalText = blocks.reduce((sum, block) => sum + (block.kind === 'paragraph' ? block.runs.map(run => run.text).join('').length : block.kind === 'table' ? block.rows.flat(2).reduce((n, p) => n + p.runs.map(r => r.text).join('').length, 0) : 0), 0);
  if (blocks.length > MANUSCRIPT_PDF_LIMITS.blocks || totalText > MANUSCRIPT_PDF_LIMITS.characters) throw new Error('This manuscript exceeds the PDF layout limit. Download its Word copy instead.');
  if (!blocks.some(block => block.region === 'main')) throw new Error('The complete chapter content could not be identified.');
  return { version: MANUSCRIPT_PDF_VERSION, title, blocks };
}
