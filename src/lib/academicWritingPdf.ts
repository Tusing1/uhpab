import { jsPDF } from 'jspdf';
import { PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { renderAcceptedWriting, type AcademicWritingReview, type EditorialDecision } from './academicWritingReview';
import { editorialExportIdentity, editorialPdfSubject, type EditorialPdfFormat } from './academicWritingExportVersion';
import { createFormalReportId, drawFormalHero, drawFormalStatsBar, drawFormalReportPage, drawFormalFooters, formatFormalReportDate, page, reportFamily, setRgb } from './pdfReportTheme';
import { writingSourceLabel } from './writingSourceContext';

export type AcademicWritingPdfInput = { review: AcademicWritingReview; decisions: EditorialDecision[]; fileName: string; regularFont: ArrayBuffer; boldFont: ArrayBuffer; format?: EditorialPdfFormat };
const base64 = (buffer: ArrayBuffer) => { const bytes = new Uint8Array(buffer); let text = ''; for (let n = 0; n < bytes.length; n += 16384) text += String.fromCharCode(...bytes.subarray(n, n + 16384)); return btoa(text); };

export async function createAcademicWritingPdf(input: AcademicWritingPdfInput) {
  const result = await renderAcceptedWriting(input.review, input.decisions);
  const fontDocument = await PDFDocument.create(); fontDocument.registerFontkit(fontkit);
  const font = await fontDocument.embedFont(input.regularFont), supported = new Set(font.getCharacterSet());
  const checked = (text: string) => {
    for (const char of text) if (!/[\r\n\t]/.test(char) && !supported.has(char.codePointAt(0)!)) throw new Error('A character is not supported by the report font. No incomplete report was produced.');
    return text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  };
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('NotoSans-Regular.ttf', base64(input.regularFont)); doc.addFileToVFS('NotoSans-Bold.ttf', base64(input.boldFont));
  doc.addFont('NotoSans-Regular.ttf', 'helvetica', 'normal'); doc.addFont('NotoSans-Bold.ttf', 'helvetica', 'bold');
  if (input.format !== undefined && input.format !== 'review' && input.format !== 'accepted-text') throw new Error('Unsupported writing PDF format. Nothing was exported.');
  const textOnly = input.format === 'accepted-text';
  const reportId = createFormalReportId(input.review.id + JSON.stringify(input.decisions), textOnly ? 'TEXT' : 'EDIT');
  const identity = await editorialExportIdentity(input.review.id, input.decisions, input.fileName, input.format);
  doc.setProperties({ subject: editorialPdfSubject(identity) });
  if (textOnly) {
    let y = 34;
    const newPage = () => {
      if (doc.getNumberOfPages() >= 1000) throw new Error('This text exceeds the local report-page limit. Export a chapter separately.');
      doc.addPage(); drawFormalReportPage(doc, 'Accepted text'); y = 30;
    };
    const line = (text: string, size: number, bold = false, muted = false) => {
      if (y + 6 > page.contentBottom) newPage();
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
      setRgb(doc, muted ? reportFamily.muted : reportFamily.text); doc.text(text, page.margin, y); y += 6;
    };
    const wrapped = (text: string, size: number, bold = false, muted = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
      for (const textLine of doc.splitTextToSize(checked(text), page.contentWidth) as string[]) line(textLine, size, bold, muted);
    };
    drawFormalReportPage(doc, 'Accepted text');
    wrapped('Text with accepted edits', 14, true); y += 2;
    wrapped(input.fileName, 9, false, true);
    wrapped('Selected text only. Reflowed text; original document layout and images are not reproduced.', 8.5, false, true);
    if (input.review.context.sourceMatch) wrapped(writingSourceLabel(input.review.context.sourceMatch), 8.5, false, true);
    y += 5;
    // This companion contains the exact accepted preview, never proposed or pending replacements.
    wrapped(result.text, 11);
    drawFormalFooters(doc, reportId, 'Accepted wording only - not a complete manuscript or academic clearance');
    const bytes = doc.output('arraybuffer');
    if (bytes.byteLength > 25_000_000) throw new Error('The accepted-text PDF exceeds 25 MB. Export a chapter separately.');
    return { bytes, pages: doc.getNumberOfPages(), reportId, manifest: { ...identity, pages: doc.getNumberOfPages(), reportId } };
  }
  drawFormalHero(doc, { reportId, fileName: checked(input.fileName), metaLines: ['ACADEMIC WRITING REVIEW', formatFormalReportDate()],
    chips: [{ label: 'Student-reviewed edits', tone: 'blue' }, { label: 'Not an authorship assessment', tone: 'neutral' }] });
  drawFormalStatsBar(doc, [{ value: input.review.issues.length, label: 'Editorial issues', tone: reportFamily.navy },
    { value: result.accepted.length, label: 'Accepted edits', tone: reportFamily.green }, { value: result.rejected.length, label: 'Kept original', tone: reportFamily.blue },
    { value: result.pending.length, label: 'Pending review', tone: reportFamily.amber }]);
  let y = 112;
  const next = () => { if (doc.getNumberOfPages() >= 1000) throw new Error('This review exceeds the local report-page limit. Review a chapter separately.'); doc.addPage(); drawFormalReportPage(doc, 'Writing review'); y = 30; };
  const ensure = (height: number) => { if (y + height > page.contentBottom) next(); };
  const paragraph = (text: string, bold = false, title = 'Writing review (continued)') => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 11 : 9.5);
    const lines: string[] = doc.splitTextToSize(checked(text), page.contentWidth);
    for (const line of lines) {
      const previous = doc.getNumberOfPages(); ensure(5);
      if (previous !== doc.getNumberOfPages()) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9); setRgb(doc, reportFamily.text); doc.text(checked(title), page.margin, y); y += 7;
      }
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 11 : 9.5); setRgb(doc, bold ? reportFamily.text : reportFamily.muted);
      doc.text(line, page.margin, y); y += 5;
    }
    y += 3;
  };
  paragraph('Review scope', true);
  for (const warning of input.review.warnings) paragraph(warning);
  paragraph('Only accepted wording edits appear in the reviewed text. Keeping original wording or leaving an issue pending does not resolve missing evidence. These are reflowed text pages, not original document pagination. Images and rich document structures are not reproduced.');
  paragraph(`Method: ${input.review.version}. Exact original/context identifier: ${input.review.id}`, false);
  next(); paragraph('Decisions and editorial evidence', true);
  if (!input.review.issues.length) paragraph('No supported editorial issues were identified. This is not a certification of academic quality, originality or factual accuracy.');
  const latest = new Map(input.decisions.map(decision => [decision.issueId, decision.choice]));
  for (let n = 0; n < input.review.issues.length; n++) {
    const issue = input.review.issues[n], choice = latest.get(issue.id) ?? 'pending';
    ensure(30); paragraph(`${n + 1}. ${issue.title} | ${choice === 'accepted' ? 'Accepted edit' : choice === 'rejected' ? 'Original kept' : 'Pending review'}`, true);
    ensure(15); paragraph('Original wording', true); paragraph(issue.before, false, `Issue ${n + 1} - original wording (continued)`);
    if (issue.replacement !== null) { ensure(15); paragraph('Proposed wording', true); paragraph(issue.replacement, false, `Issue ${n + 1} - proposed wording (continued)`); }
    ensure(15); paragraph('Review reason', true); paragraph(issue.reason, false, `Issue ${n + 1} - reason (continued)`);
  }
  next(); paragraph('Original text', true); paragraph(input.review.sourceText, false, 'Original text (continued)');
  next(); paragraph('Text with accepted edits only', true); paragraph(result.text, false, 'Accepted-edits text (continued)');
  next(); paragraph('Decision sequence', true);
  if (!input.decisions.length) paragraph('No Accept/Keep original decisions have been made. The original text is unchanged.');
  for (const decision of input.decisions) paragraph(`${decision.sequence}. ${decision.issueId} - ${decision.choice}`);
  drawFormalFooters(doc, reportId, 'Local editorial review - evidence issues may remain');
  const bytes = doc.output('arraybuffer');
  if (bytes.byteLength > 25_000_000) throw new Error('The writing review PDF exceeds 25 MB. Review a chapter separately.');
  return { bytes, pages: doc.getNumberOfPages(), reportId, manifest: { ...identity, pages: doc.getNumberOfPages(), reportId } };
}
