import pdfMake from 'pdfmake/build/pdfmake.js';
import fontkit from '@pdf-lib/fontkit';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, PDFHexString } from 'pdf-lib';
import type { Content, ContentText, TDocumentDefinitions, CustomTableLayout } from 'pdfmake/interfaces';
import { MANUSCRIPT_PDF_LIMITS, type ManuscriptPdfModel, type ManuscriptParagraph, type ManuscriptRun } from './manuscriptPdfModel';

export type ManuscriptFonts = Record<'normal' | 'bold' | 'italics' | 'bolditalics', Uint8Array>;
export type ManuscriptPdfResult = { blob: Blob; pages: number; mainStart: number; pageMap: Record<string, number>; version: string; openingFit?: 'fits' | 'over' | 'unknown' };
const PAGE = { width: 595.28, height: 841.89, margin: 72 };
const width = PAGE.width - PAGE.margin * 2;
const roman = (number: number) => { let value = ''; for (const [n, s] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) while (number >= n) { value += s; number -= n; } return value; };
const paragraphText = (p: ManuscriptParagraph) => p.runs.map(run => run.text).join('');
const fontStyle = (run: ManuscriptRun) => run.bold ? run.italics ? 'bolditalics' : 'bold' : run.italics ? 'italics' : 'normal';
const base64 = (data: Uint8Array) => { let value = ''; for (let n = 0; n < data.length; n += 16384) value += String.fromCharCode(...data.subarray(n, n + 16384)); return btoa(value); };
const grid: CustomTableLayout = { hLineWidth: () => 0.4, vLineWidth: () => 0.4, hLineColor: () => '#808080', vLineColor: () => '#808080', paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 5, paddingBottom: () => 5 };

function registerManuscriptFonts(fonts: ManuscriptFonts) {
  pdfMake.addVirtualFileSystem(Object.fromEntries(Object.entries(fonts).map(([style, bytes]) => [`Manuscript-${style}.ttf`, base64(bytes)])));
  pdfMake.addFonts({ Manuscript: { normal: 'Manuscript-normal.ttf', bold: 'Manuscript-bold.ttf', italics: 'Manuscript-italics.ttf', bolditalics: 'Manuscript-bolditalics.ttf' } });
}

type OpeningParagraph = Pick<ManuscriptParagraph,'runs'|'spaceAfter'|'alignment'|'single'>;

// Lay out the prose in a half-height text area at full A4 width. The chapter
// title, numbered headings and the gap before 2.1 do not belong to the prose.
// Measure in isolation so moving 2.1 to another page cannot change the result.
export async function fitsOpeningPage(paragraphs: OpeningParagraph[], fonts?: ManuscriptFonts) {
  if (fonts) registerManuscriptFonts(fonts);
  const half = (PAGE.height - 2 * PAGE.margin) / 2;
  const doc: TDocumentDefinitions = {
    pageSize:'A4', pageMargins:[PAGE.margin,PAGE.margin,PAGE.margin,PAGE.margin+half],
    defaultStyle:{font:'Manuscript',fontSize:12,lineHeight:1.7},
    content:paragraphs.map((p,i):ContentText => ({
      text:p.runs.map(({text,bold,italics})=>({text,bold,italics})),
      alignment:p.alignment, lineHeight:p.single ? 1 : 1.7,
      margin:[0,0,0,i===paragraphs.length-1?0:p.spaceAfter || 0],
    })),
  };
  const bytes = await pdfMake.createPdf(doc).getBuffer();
  return (await PDFDocument.load(bytes)).getPageCount() === 1;
}

async function measureOpening(model:ManuscriptPdfModel): Promise<ManuscriptPdfResult['openingFit']> {
  const start=model.blocks.findIndex(b=>b.kind==='paragraph' && b.region==='main' && b.level &&
    /^2\.0\s+Introduction\b/i.test(paragraphText(b).trim()));
  if (start<0) return undefined;
  const paragraphs: ManuscriptParagraph[]=[];
  for(const b of model.blocks.slice(start+1)){
    if(b.kind!=='paragraph') return 'unknown';
    if(b.level) break;
    if(b.breakBefore && paragraphs.length) return 'over';
    if(paragraphText(b).trim()) paragraphs.push(b);
  }
  if(!paragraphs.length || paragraphText(paragraphs[0]).includes('[[')) return undefined;
  try {return await fitsOpeningPage(paragraphs) ? 'fits' : 'over';}
  catch {return 'unknown';}
}

async function destinationPages(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes), pages = pdf.getPages(), refs = new Map(pages.map((page, index) => [page.ref.toString(), index + 1]));
  const result: Record<string, number> = {};
  const names = pdf.catalog.lookupMaybe(PDFName.of('Names'), PDFDict)?.lookupMaybe(PDFName.of('Dests'), PDFDict);
  const walk = (node: PDFDict) => {
    const entries = node.lookupMaybe(PDFName.of('Names'), PDFArray);
    if (entries) for (let i = 0; i < entries.size(); i += 2) {
      const key = entries.lookup(i), target = entries.lookup(i + 1);
      if (!(key instanceof PDFString || key instanceof PDFHexString)) continue;
      const destination = target instanceof PDFDict ? target.lookup(PDFName.of('D'), PDFArray) : target;
      if (destination instanceof PDFArray) { const page = refs.get(destination.get(0).toString()); if (page) result[key.decodeText()] = page; }
    }
    const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
    if (kids) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i, PDFDict));
  };
  if (names) walk(names);
  return { pageMap: result, pages: pages.length };
}

export async function renderManuscriptPdf(model: ManuscriptPdfModel, fonts: ManuscriptFonts, progress: (message: string) => void = () => {}): Promise<ManuscriptPdfResult> {
  const parsed = Object.fromEntries(Object.entries(fonts).map(([style, bytes]) => [style, fontkit.create(bytes)]));
  const coverage = Object.fromEntries(Object.entries(parsed).map(([style, font]) => [style, new Set<number>(font.characterSet)]));
  const check = (runs: ManuscriptRun[]) => { for (const run of runs) for (const char of run.text) if (char !== '\n' && (!coverage[fontStyle(run)].has(char.codePointAt(0)!) || char.codePointAt(0)! < 32 || /[\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(char))) throw new Error(`The manuscript font cannot preserve character U+${char.codePointAt(0)!.toString(16).toUpperCase()}. Download Word while this character is reviewed.`); };
  for (const block of model.blocks) {
    if (block.kind === 'paragraph') check(block.runs);
    if (block.kind === 'table') block.rows.flat(2).forEach(p => check(p.runs));
  }
  check([{ text: model.title }]);
  registerManuscriptFonts(fonts);
  pdfMake.addTableLayouts({ manuscriptGrid: grid, manuscriptCaptionGrid: { ...grid, hLineWidth: index => index === 0 ? 0 : 0.4 } });
  const main = model.blocks.find(block => block.region === 'main')!;
  const prelim = model.blocks.find(block => block.region === 'preliminary')!;
  const entries = model.blocks.filter((block): block is ManuscriptParagraph => block.kind === 'paragraph' && block.region !== 'cover' && !!block.level && !/^(TABLE OF CONTENTS|LIST OF TABLES, FIGURES AND PICTURES)$/i.test(paragraphText(block)));
  const captions = model.blocks.filter((block): block is ManuscriptParagraph => block.kind === 'paragraph' && block.caption);
  const citationTargets = new Map<string, string[]>();
  for (const block of model.blocks) if (block.kind === 'paragraph') for (const bookmark of block.bookmarks || []) {
    citationTargets.set(bookmark, [...(citationTargets.get(bookmark) || []), block.id]);
  }
  let previous: Record<string, number> = {};
  const headingBreaks = new Set<string>();
  // A trailing margin can create a page of its own just before the next
  // chapter forces another break. Keep spacing between flowing paragraphs.
  const endsPage = new Set(model.blocks.flatMap((block,index)=>
    block.breakBefore && index>0 ? [model.blocks[index-1].id] : []));
  const inline = (runs: ManuscriptRun[]) => runs.map(run => {
    const targets = run.linkToDestination ? citationTargets.get(run.linkToDestination) : undefined;
    return { ...run, linkToDestination: targets?.length === 1 ? targets[0] : undefined, decoration: run.underline ? 'underline' as const : undefined };
  });
  const p = (block: ManuscriptParagraph): ContentText & { id: string } => ({ id: block.id, text: inline(block.runs), bold: !!block.level, headlineLevel: block.level || undefined,
    alignment: block.alignment, lineHeight: block.single ? 1 : 1.7, margin: [block.hanging ? block.indentPoints || 36 : 0, block.level ? 10 : 0, 0, endsPage.has(block.id) ? 0 : block.level ? 3 : block.spaceAfter || 0], leadingIndent: block.hanging ? -(block.indentPoints || 36) : undefined });
  // Measure cover blocks with the embedded font, then distribute the remaining
  // vertical space between them instead of inserting blank paragraphs.
  const cover = model.blocks.filter((block): block is ManuscriptParagraph => block.region === 'cover' && block.kind === 'paragraph');
  const coverHeights = cover.map(block => {
    let lines = 1, used = 0;
    for (const run of block.runs) {
      const font = parsed[fontStyle(run)];
      for (const token of run.text.split(/(\s+)/)) {
        if (token.includes('\n')) { lines += token.split('\n').length - 1; used = 0; continue; }
        const size = font.layout(token).glyphs.reduce((sum: number, glyph: { advanceWidth: number }) => sum + glyph.advanceWidth, 0) / font.unitsPerEm * 12;
        if (used && used + size > width) { lines++; used = 0; }
        used += size;
      }
    }
    return lines * (parsed.normal.ascent - parsed.normal.descent + parsed.normal.lineGap) / parsed.normal.unitsPerEm * 12 * 1.7;
  });
  const gap = (660 - coverHeights.reduce((sum, height) => sum + height, 0)) / Math.max(1, cover.length - 1);
  const standalone=model.blocks.every(block=>block.region==='main');
  if (!standalone && (cover.length !== 4 || gap < 20)) throw new Error('The title-page details are too long for the required single-page cover. Shorten them or download Word for layout review.');
  for (let attempt = 0; attempt < 6; attempt++) {
    progress(attempt ? 'Checking contents, page numbers and final layout...' : 'Laying out the complete manuscript...');
    const mainStart = previous[main.id] || 2;
    const label = (id: string) => !previous[id] ? '000' : previous[id] < mainStart ? roman(previous[id] - 1) : String(previous[id] - mainStart + 1);
    const content: Content[] = standalone?[]:[{ stack: cover.map((block, index) => ({ ...p(block), margin: [0, 0, 0, index < cover.length - 1 ? gap : 0], alignment: 'center' })), unbreakable: true }];
    const consumed = new Set<string>();
    for (let index = 0; index < model.blocks.length; index++) {
      const block = model.blocks[index];
      if (block.region === 'cover' || consumed.has(block.id)) continue;
      let value: Content;
      if (block.kind === 'paragraph') {
        if (block.caption && model.blocks[index + 1]?.kind === 'table') continue;
        const next = model.blocks[index + 1];
        // Keep a chart heading inside the figure stack, avoiding a second orphan break.
        if (block.level && next?.kind==='image' && !next.breakBefore && !block.breakBefore && paragraphText(block).length<120) continue;
        const body = model.blocks[index + 2];
        const last = model.blocks[index + 3];
        // Keep a short, labelled Scope with its heading, but allow long or custom sections to flow.
        if (block.level && /^1\.6\s+scope\b/i.test(paragraphText(block)) &&
            next?.kind==='paragraph' && body?.kind==='paragraph' && last?.kind==='paragraph' &&
            [next,body,last].every(item=>!item.level && !item.breakBefore && !item.caption) &&
            /^Content scope:/i.test(paragraphText(next)) && /^Geographical scope:/i.test(paragraphText(body)) &&
            /^Time scope:/i.test(paragraphText(last)) &&
            [next,body,last].map(paragraphText).join('').length<=900 &&
            [next,body,last].every(item=>!paragraphText(item).includes('\n'))) {
          value={stack:[p(block),p(next),p(body),p(last)],unbreakable:true};
          for(const item of [next,body,last]) consumed.add(item.id);
        } else if (block.level && next?.kind === 'paragraph' && next.level && !next.breakBefore &&
            body?.kind === 'paragraph' && !body.level && !body.caption && !body.breakBefore &&
            paragraphText(block).length + paragraphText(next).length + paragraphText(body).length <= 790 &&
            paragraphText(body).split('\n').length <= 8) {
          value = { stack: [p(block), p(next), p(body)], unbreakable: true };
          consumed.add(next.id);
          consumed.add(body.id);
        } else if ((block.level || block.keepNext) && next?.kind === 'paragraph' && !next.level && !next.caption && !next.breakBefore && paragraphText(next).length <= 600) {
          value = { stack: [p(block), p(next)], unbreakable: true };
          consumed.add(next.id);
        } else if (block.keepLines && paragraphText(block).length <= 600 && paragraphText(block).split('\n').length <= 14) {
          value = { stack: [p(block)], unbreakable: true };
        } else value = p(block);
      }
      else if (block.kind === 'toc') {
        const items = block.list === 'contents' ? entries : captions;
        value = items.length ? { table: { dontBreakRows: true, widths: ['*', 36], body: items.map(entry => [
          { text: paragraphText(entry), linkToDestination: entry.id, margin: [(entry.level > 1 ? entry.level - 1 : 0) * 12, 2, 0, 2], bold: entry.level === 1 },
          { text: label(entry.id), alignment: 'right', linkToDestination: entry.id, margin: [0, 2, 0, 2] },
        ]) }, layout: 'noBorders', lineHeight: 1.2 } : { text: 'No captioned tables, figures or pictures are present in this saved manuscript.', lineHeight: 1.7 };
      } else if (block.kind === 'table') {
        const columns = block.rows[0].length;
        const previousBlock = model.blocks[index - 1];
        const caption = previousBlock?.kind === 'paragraph' && previousBlock.caption ? previousBlock : undefined;
        const sourceHeaders = block.headerRows < block.rows.length ? block.headerRows : 0;
        const headerRows = sourceHeaders + (caption ? 1 : 0);
        const totalWidth=block.columnWidths?.reduce((sum,value)=>sum+value,0);
        const widths=totalWidth ? block.columnWidths!.map(value=>value/totalWidth*(width-columns*12-(columns+1)*0.4)) : Array(columns).fill('*');
        const estimatedHeight=block.rows.reduce((sum,row)=>sum+10+Math.max(...row.map((cell,column)=>cell.reduce((lines,item)=>lines+paragraphText(item).split('\n').reduce((count,line)=>count+Math.max(1,Math.ceil(line.length*12/Math.max(16,typeof widths[column]==='number'?widths[column]:(width-columns*12)/columns))),0),0)))*14.4,0);
        // The generic estimate assumes full-em glyphs. Compact response grids
        // have short numeric columns and a single wrapping question column.
        const shortGrid = caption && /responses by measure$/i.test(paragraphText(caption)) &&
          block.rows.length<=7 && columns<=6 && block.rows.every(row=>row.every((cell,i)=>
            cell.length===1 && !paragraphText(cell[0]).includes('\n') && paragraphText(cell[0]).length<=(i===0?(columns<=4?135:94):18)));
        const shortPlan = caption && /presentation of findings by objective/i.test(paragraphText(caption)) &&
          block.rows.length<=5 && columns<=4 && block.rows.every(row=>row.every(cell=>cell.length===1 &&
            !paragraphText(cell[0]).includes('\n') && paragraphText(cell[0]).length<=120));
        value = { id: block.id, unbreakable: shortGrid || shortPlan || block.rows.length<=12 && estimatedHeight<480 || undefined, table: { widths, headerRows, dontBreakRows: true, keepWithHeaderRows: headerRows ? 1 : 0,
          body: [
            ...(caption ? [[{ stack: [{ ...p(caption), id: undefined, alignment: 'left' as const }], colSpan: columns, border: [false, false, false, false] as [boolean, boolean, boolean, boolean] }, ...Array.from({ length: columns - 1 }, () => ({ text: '', border: [false, false, false, false] as [boolean, boolean, boolean, boolean] }))]] : []),
            ...block.rows.map((row, rowIndex) => row.map((cell, column) => ({ stack: [
              // Repeated headers must not overwrite the caption's first-page
              // destination. Its anchor travels with the first body row only.
              ...(caption && rowIndex === sourceHeaders && column === 0 ? [{ id: caption.id, text: ' ', fontSize: 0.1, lineHeight: 0.1 }] : []),
              ...cell.map(item => ({ ...p(item), id: undefined, fontSize: 12, lineHeight: 1.2 })),
            ], bold: rowIndex < block.headerRows, fillColor: block.cellFills?.[rowIndex]?.[column] || (rowIndex < block.headerRows ? '#f2f2f2' : undefined) }))),
          ] }, layout: caption ? 'manuscriptCaptionGrid' : 'manuscriptGrid', margin: [0, 6, 0, 10] };
      } else {
        const next = model.blocks[index + 1], caption = next?.kind === 'paragraph' && next.caption ? next : undefined;
        if (caption) consumed.add(caption.id);
        const scale = Math.min(1, width / block.width, 450 / block.height);
        const prior = model.blocks[index-1];
        const label = prior?.kind==='paragraph' && prior.level && !block.breakBefore && !prior.breakBefore && paragraphText(prior).length<120 ? [p(prior)] : [];
        value = { stack: [...label,{ id: block.id, image: block.data, width: block.width * scale, height: block.height * scale, alignment: 'center' }, ...(caption ? [{ ...p(caption), alignment: 'center' as const }] : [])], unbreakable: true, margin: [0, 8, 0, 8] };
      }
      // Keep forced breaks on a wrapper so the inner heading still participates
      // in orphan prevention and has its own named PDF destination.
      content.push(block.breakBefore || headingBreaks.has(block.id) ? { stack: [value], pageBreak: 'before' } : value);
    }
    const definition: TDocumentDefinitions = { pageSize: 'A4', pageMargins: [72, 72, 72, 72], defaultStyle: { font: 'Manuscript', fontSize: 12, color: '#000000', lineHeight: 1.7 },
      info: { title: model.title, creator: 'UHPAB Study', subject: `${standalone?'Report extract':'Complete saved manuscript'}; ${model.version}. References and approvals remain unverified.` }, content,
      footer: current => !standalone && current === 1 ? null : { text: current < mainStart ? roman(current - 1) : String(current - mainStart + 1), font: 'Manuscript', lineHeight: 1, alignment: 'center', fontSize: 12, margin: [72, 20, 72, 0] },
      pageBreakBefore: node => {
        if (node.pages > MANUSCRIPT_PDF_LIMITS.pages) throw new Error('The manuscript exceeds 500 PDF pages. Download its Word copy instead.');
        // Headings are moved once, using actual destinations below. A second
        // automatic break here can leave an empty sheet before a table.
        const shortParagraph = typeof node.text === 'string' ? node.text.length <= 600 : Array.isArray(node.text) && JSON.stringify(node.text).length <= 900;
        return !!node.id?.startsWith('manuscript-') && !!node.text && !node.headlineLevel && node.pageNumbers.length > 1 && (shortParagraph || PAGE.height - PAGE.margin - node.startPosition.top < 48);
      },
    };
    const bytes = new Uint8Array(await pdfMake.createPdf(definition).getBuffer());
    if (bytes.byteLength > MANUSCRIPT_PDF_LIMITS.bytes) throw new Error('This PDF exceeds 25 MB. Use smaller appendix images or download Word.');
    const actual = await destinationPages(bytes);
    if (standalone ? actual.pageMap[main.id]!==1 : actual.pageMap[prelim.id] !== 2 || !actual.pageMap[main.id]) throw new Error('The cover or chapter numbering could not be verified. No incomplete PDF was created.');
    const targets = [main, ...entries, ...captions];
    const missingTarget=targets.find(entry=>!actual.pageMap[entry.id]);
    if (missingTarget) throw new Error(`A contents entry could not be linked to its manuscript page: ${missingTarget.kind==='paragraph' ? paragraphText(missingTarget) : 'section'}. No incomplete PDF was created.`);
    // A later widow move can strand a heading after the first layout pass.
    // Repair from actual destinations, without keeping long prose unbreakable.
    let headingMoved=false;
    for (let index=0;index<model.blocks.length-1;index++) {
      const block=model.blocks[index],next=model.blocks[index+1];
      if(block.kind==='paragraph' && block.level && next.kind==='paragraph' && !next.breakBefore && actual.pageMap[block.id] && actual.pageMap[next.id]>actual.pageMap[block.id] && !headingBreaks.has(block.id)) {headingBreaks.add(block.id);headingMoved=true;}
    }
    if (attempt && !headingMoved && targets.every(entry => actual.pageMap[entry.id] === previous[entry.id])) return { blob: new Blob([bytes], { type: 'application/pdf' }), ...actual, openingFit: await measureOpening(model), mainStart: actual.pageMap[main.id], version: model.version };
    previous = actual.pageMap;
  }
  throw new Error('The contents-page layout did not settle. Download Word for layout review. No incorrectly numbered PDF was created.');
}
