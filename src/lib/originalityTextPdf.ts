import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';
import type { ComparisonDocument } from './originalityComparison';

export type TextReviewPdfInput = { manuscript: ComparisonDocument; regularFont: ArrayBuffer };

export async function createTextReviewPdf(input: TextReviewPdfInput, onPage: (pages: number) => void = () => {}) {
  const { manuscript } = input;
  if (manuscript.textScope === 'embedded-pdf-text' || manuscript.partial) throw new Error('PDFs need original-page review, not a text reconstruction.');
  if (!manuscript.segments.length || manuscript.segments.reduce((sum, segment) => sum + segment.text.length, 0) > 2_000_000) {
    throw new Error('This text exceeds the local two-million-character rendering limit.');
  }
  const pdf = await PDFDocument.create(); pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(input.regularFont, { subset: true });
  const supported = new Set(font.getCharacterSet());
  const width = 595.28, height = 841.89, margin = 54, available = width - margin * 2, size = 11, spacing = 17;
  let page = pdf.addPage([width, height]), y = height - margin;
  const line = (text: string) => {
    if (!text) { y = Math.max(margin - spacing, y - spacing); return; }
    if (y < margin + size) {
      if (pdf.getPageCount() >= 500) throw new Error('The review rendering exceeds 500 pages. Review a smaller section.');
      page = pdf.addPage([width, height]); y = height - margin; onPage(pdf.getPageCount());
    }
    page.drawText(text, { x: margin, y, font, size, color: rgb(0, 0, 0) });
    y -= spacing;
  };
  let anyText = false;
  for (const segment of manuscript.segments) {
    for (const paragraph of segment.text.split(/\r\n|\r|\n/u)) {
      const words = paragraph.match(/\S+/gu) ?? [];
      let current = '';
      for (const word of words) {
        for (const char of word) if (char.codePointAt(0)! < 32 || !supported.has(char.codePointAt(0)!)) {
          throw new Error('Some text characters cannot be preserved by the review font. Use a text-based PDF for original-page review.');
        }
        if (font.widthOfTextAtSize(word, size) > available) throw new Error('An unbroken word is too wide for the review page. It has not been split or omitted.');
        const candidate = current ? `${current} ${word}` : word;
        if (current && font.widthOfTextAtSize(candidate, size) > available) { line(current); current = word; }
        else current = candidate;
        anyText = true;
      }
      line(current);
    }
    line('');
  }
  if (!anyText) throw new Error('No readable text was available for the review rendering.');
  pdf.setTitle('Text-only review rendering - not original pagination');
  pdf.setProducer('UHPAB Research Assistant');
  const bytes = await pdf.save();
  if (bytes.length > 25_000_000) throw new Error('The text review PDF exceeds 25 MB.');
  onPage(pdf.getPageCount());
  return { bytes, pages: pdf.getPageCount() };
}
