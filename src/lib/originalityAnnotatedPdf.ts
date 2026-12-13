import { jsPDF } from 'jspdf';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFDict, PDFName, PDFNumber, rgb, degrees, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } from 'pdf-lib';
import type { ExtractedPdfPage } from './documentPageAnchors';
import type { SuppliedSourceReport } from './originalityComparison';
import { originalityReportIdentity } from './originalityComparison';
import { PDF_FLOW_NOTICE } from './pdfReadingFlow';
import { exclusionReasonLabel } from './originalityScoringPolicy';
import { REVIEW_RENDERING_VERSION, type ReviewRenderingContext } from './originalityReviewRendering';
import { buildPdfAnnotationPlan, displayedPdfSize, rotatePdfPoint, sourceColors, type ResolvedPdfRange } from './originalityPdfAnnotations';
import { createFormalReportId, formatFormalReportDate, page as reportPage } from './pdfReportTheme';
import { ORIGINALITY_EXPORT_DESIGN_VERSION, ORIGINALITY_EXPORT_DESIGN_VERSIONS, type OriginalityExportDesignVersion } from './originalityExportVersion';
import { createMatchContextReview, MATCH_EVIDENCE_NOTICE, MATCH_EVIDENCE_VERSION, citationEvidenceLabel, quotationEvidenceLabel } from './originalityMatchEvidence';

export type AnnotatedPdfInput = { originalBytes: ArrayBuffer; report: SuppliedSourceReport; pages: ExtractedPdfPage[]; resolved: ResolvedPdfRange[]; regularFont: ArrayBuffer; boldFont: ArrayBuffer; rendering?: ReviewRenderingContext; designVersion?: OriginalityExportDesignVersion };
export type AnnotatedPdfProgress = { stage: 'validating' | 'evidence' | 'original-pages'; completed: number; total: number };
const mm = 72 / 25.4;
// Local report styling: source colours remain shared with the on-screen review.
const reportFamily = { text: [30, 30, 30], muted: [92, 92, 92], border: [210, 210, 210] } as const;
const clean = (text: string) => Array.from(text.replace(/\r\n?/g, '\n').replace(/\t/g, '    '))
  .filter(char => char === '\n' || (char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)).join('');
const asBase64 = (bytes: ArrayBuffer) => {
  const data = new Uint8Array(bytes); let binary = '';
  for (let offset = 0; offset < data.length; offset += 16384) binary += String.fromCharCode(...data.subarray(offset, offset + 16384));
  return btoa(binary);
};

export async function createAnnotatedOriginalityPdf(input: AnnotatedPdfInput, onProgress: (progress: AnnotatedPdfProgress) => void = () => {}) {
  const designVersion = input.designVersion ?? ORIGINALITY_EXPORT_DESIGN_VERSION;
  if (!ORIGINALITY_EXPORT_DESIGN_VERSIONS.includes(designVersion)) throw new Error('This report layout version is not supported. Earlier exports are unchanged.');
  const compact = designVersion === 'source-review-compact-2';
  onProgress({ stage: 'validating', completed: 0, total: 1 });
  const digest = await crypto.subtle.digest('SHA-256', input.originalBytes);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== input.report.manuscript.sourceSha256) throw new Error('The original PDF does not match the compared revision. Upload and compare it again.');
  const plan = buildPdfAnnotationPlan(input.report, input.pages, input.resolved);
  const source = await PDFDocument.load(input.originalBytes, { updateMetadata: false, throwOnInvalidObject: true });
  if (source.getPageCount() !== plan.pages.length) throw new Error('The original PDF page count has changed.');
  if (source.catalog.has(PDFName.of('Perms')) || source.catalog.has(PDFName.of('OCProperties'))) {
    throw new Error('Certified or layered PDFs need a clean, flattened review copy. The original file has not been changed.');
  }
  for (const page of source.getPages()) {
    const annotations = page.node.Annots();
    if (annotations) for (let index = 0; index < annotations.size(); index++) {
      const annotation = annotations.lookup(index, PDFDict);
      if (annotation.lookupMaybe(PDFName.of('Subtype'), PDFName)?.toString() !== '/Link') {
        throw new Error('This PDF contains existing annotations or form fields. Use a clean review copy so nothing is silently omitted.');
      }
    }
  }
  const result = await PDFDocument.create();
  result.registerFontkit(fontkit);
  const regular = await result.embedFont(input.regularFont, { subset: true });
  const supported = new Set(regular.getCharacterSet());
  const checked = (text: string) => {
    const value = clean(text);
    for (const char of value) if (char !== '\n' && !supported.has(char.codePointAt(0)!)) {
      throw new Error('Some report characters are not supported by the report font. No incomplete PDF was produced; the original remains unchanged.');
    }
    return value;
  };
  const report = input.report;
  const rendering = input.rendering;
  if (rendering && (rendering.version !== REVIEW_RENDERING_VERSION || !['extracted-word-text', 'supplied-text'].includes(rendering.originalScope)
    || !/^[a-f0-9]{64}$/.test(rendering.originalTextSha256) || (rendering.originalSourceSha256 !== null && !/^[a-f0-9]{64}$/.test(rendering.originalSourceSha256)))) {
    throw new Error('The text review rendering provenance is invalid. Prepare it again.');
  }
  const reportId = createFormalReportId(originalityReportIdentity(report), 'SRC');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('NotoSans-Regular.ttf', asBase64(input.regularFont));
  doc.addFileToVFS('NotoSans-Bold.ttf', asBase64(input.boldFont));
  // Keep the shared report theme's font calls while embedding Unicode-capable faces.
  doc.addFont('NotoSans-Regular.ttf', 'helvetica', 'normal');
  doc.addFont('NotoSans-Bold.ttf', 'helvetica', 'bold');
  const rule = (top: number) => {
    doc.setDrawColor(...reportFamily.border); doc.setLineWidth(0.2);
    doc.line(reportPage.margin, top, reportPage.width - reportPage.margin, top);
  };
  const shell = (section: string) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...reportFamily.text);
    doc.text('UHPAB Research Assistant', reportPage.margin, 13);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...reportFamily.muted);
    doc.text(section, reportPage.width - reportPage.margin, 13, { align: 'right' });
    rule(19);
  };
  shell('Supplied-source review');
  let y = 32;
  let compactBody = false;
  const nextPage = () => {
    if (doc.getNumberOfPages() >= 1500) throw new Error('This comparison produces too many evidence pages. Compare a smaller document.');
    doc.addPage(); shell('Supplied-source review'); y = 32;
  };
  const ensure = (height: number) => { if (y + height > reportPage.contentBottom) nextPage(); };
  const paragraph = (text: string, bold = false, size = 9.3, continuation?: { title: string; label: string }, inset = 0) => {
    const color = bold ? reportFamily.text : reportFamily.muted;
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color[0], color[1], color[2]);
    const lines: string[] = doc.splitTextToSize(checked(text), reportPage.contentWidth - inset);
    const lineHeight = Math.max(compactBody ? 4.5 : 4.8, size * 0.43);
    for (const line of lines) {
      const previousPage = doc.getCurrentPageInfo().pageNumber;
      ensure(lineHeight);
      if (continuation && doc.getCurrentPageInfo().pageNumber !== previousPage) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...reportFamily.text);
        doc.text(`${continuation.title} (continued)`, reportPage.margin, y); y += 6;
        doc.setFontSize(9); doc.text(continuation.label, reportPage.margin, y); y += 7;
      }
      doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color[0], color[1], color[2]);
      doc.text(line, reportPage.margin + inset, y); y += lineHeight;
    }
    y += compactBody ? 2 : 3;
  };
  paragraph('Originality Report', true, 22);
  y += 3;
  paragraph(report.manuscript.name, true, 13);
  paragraph(rendering ? 'Supplied-source comparison / Text review rendering' : 'Supplied-source comparison', false, 9);
  rule(y); y += 11;
  paragraph('Document details', true, 11);
  const metadataRow = (left: [string, string], right: [string, string]) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    const values = [left, right].map(([label, value]) => ({ label, lines: doc.splitTextToSize(checked(value), 84) as string[] }));
    const height = 10 + Math.max(...values.map(value => value.lines.length)) * 4.5;
    ensure(height);
    values.forEach((value, index) => {
      const x = reportPage.margin + index * 96;
      doc.setFontSize(7.5); doc.setTextColor(...reportFamily.muted); doc.text(value.label, x, y);
      doc.setFontSize(9); doc.setTextColor(...reportFamily.text); doc.text(value.lines, x, y + 5, { lineHeightFactor: 1.4 });
    });
    y += height;
  };
  metadataRow(['Report ID', reportId], ['Generated', formatFormalReportDate()]);
  metadataRow([rendering ? 'Review-rendered pages' : 'Original PDF pages', String(plan.pages.length)], ['Compared PDF size', `${(input.originalBytes.byteLength / 1024).toFixed(1)} KB`]);
  metadataRow(['Extracted manuscript words', String(report.totalWords)], ['Review status', report.complete ? 'Readable-text review complete' : 'Partial review / final score pending']);
  rule(y); y += 13;
  paragraph(`${report.similarityPercent === null ? report.complete ? 'Not calculated' : 'Pending' : `${report.similarityPercent}%`}  Supplied-text similarity`, true, 18);
  paragraph(`${report.matchedWords} matched / ${report.eligibleWords} eligible words. Overlapping source matches count once.`, false, 9);
  paragraph('Not an authorship score or a plagiarism verdict. Only supplied sources were compared.', false, 9);
  y += 3;
  metadataRow(['Supplied sources', String(report.sources.length)], ['Matching passages', String(report.matches.length)]);
  metadataRow([report.scoring ? 'Excluded words (all selected rules)' : 'Excluded standard-phrase words', String(report.excludedWords)], ['Minimum match length', `${report.minimumMatchWords} words`]);
  paragraph(`Standard phrase exclusions: ${report.excludeStandardPhrases ? 'on' : 'off'}. Empty or incomplete evidence has no final score.`, false, 9);
  nextPage();
  compactBody = compact;
  paragraph('Review scope', true, 12);
  paragraph('Only the source files or passages supplied for this comparison were searched. No internet, publication database or other students\' papers were checked. Similarity is not a plagiarism verdict. Paraphrased matches are not checked.');
  if (!compact) paragraph(`Minimum match: ${report.minimumMatchWords} words. Standard phrase exclusions: ${report.excludeStandardPhrases ? 'on' : 'off'}. Overlapping source matches count once in the overall numerator. Empty or incomplete evidence has no final score.`);
  if (report.pdfFlowVersion || [report.manuscript, ...report.sources].some(document => document.pdfFlow)) paragraph(PDF_FLOW_NOTICE);
  if (report.pdfFlowVersion && [report.manuscript, ...report.sources].some(document => document.textScope === 'embedded-pdf-text' && !document.pdfFlow)) paragraph('An earlier PDF extraction has no reading-order check. Re-upload that original PDF before a final score can be calculated.');
  for (const document of [report.manuscript, ...report.sources]) if (document.pdfFlow?.flaggedPages.length) {
    const pages = document.pdfFlow.flaggedPages;
    paragraph(`${document.name}: reading-order flags on PDF pages ${pages.slice(0, 12).map(page => page.pageNumber).join(', ')}${pages.length > 12 ? ` and ${pages.length - 12} more` : ''}.`, false, 9);
  }
  if (report.matching) paragraph(`Lightly edited passage alignment: ${report.matching.version}. Three-word seeds; up to ${report.matching.maxWindowWords} words per aligned window, at most ${report.matching.maxEditLength} word insertions/deletions and at least ${report.matching.minimumUnchangedWords} unchanged words with ${report.matching.minimumAgreementPercent}% word agreement. Only unchanged aligned words count. This is not semantic paraphrase or meaning verification.`, false, 9);
  if (report.scoring) {
    paragraph('Student preview exclusion settings', true, 11);
    paragraph(`Paired quotations: ${report.scoring.policy.excludeQuotations ? 'excluded' : 'included'}. Readable reference-list sections: ${report.scoring.policy.excludeBibliography ? 'excluded' : 'included'}. Supplied template blocks: ${report.scoring.policy.templates.length}. These are not an institution-approved marking policy.`);
    for (const template of report.scoring.policy.templates) paragraph(`Template: ${template.label}`, false, 9);
    paragraph('Excluded words, assigned once in this order: ' + report.scoring.breakdown.map(item => `${exclusionReasonLabel(item.reason)} ${item.words}`).join('; ') + '.');
    for (const warning of report.scoring.warnings) paragraph(warning, false, 9);
  }
  paragraph(rendering ? 'Reading the review-page marks' : 'Reading the original-page marks', true, 11);
  paragraph('Colour identifies a source, not a misconduct decision. Grey marks show excluded phrases. Solid highlights follow the PDF text layer. Dashed outlines are approximate run boundaries; use the exact passages in the evidence pages. Badges show source and match numbers and link to evidence.');
  paragraph(`Placement: ${plan.approximateMarks} approximate regions; ${plan.unplacedMarks} regions could not be placed. These remain described in the evidence, not silently removed.`);
  paragraph(rendering ? 'TEXT-ONLY REVIEW RENDERING: extracted text is reflowed onto new pages. Word pagination, images, tables and formatting are not reproduced. Review page numbers are not original document page numbers. Matching word sequence and scoring totals were checked against the original comparison; this does not establish complete Word extraction.'
    : 'This is a derived review copy. Original page proportions and content are retained inside report margins. It does not authenticate signatures, approvals or research findings. Image-only content has not undergone OCR.');
  paragraph(`${rendering ? 'Review-rendering PDF' : 'Compared file'} SHA-256: ${hash}`, false, 7.5);
  if (rendering) {
    paragraph(`Original ${rendering.originalSourceSha256 ? 'file SHA-256: ' + rendering.originalSourceSha256 : 'input: pasted or edited text; no original file fingerprint'}`, false, 7.5);
    paragraph(`Compared text SHA-256: ${rendering.originalTextSha256}`, false, 7.5);
  }
  if (compact) { y += 5; ensure(32); } else nextPage();
  paragraph('Supplied source index', true, 13);
  for (const item of report.sources) {
    ensure(20);
    const palette = sourceColors[(item.sourceNumber - 1) % sourceColors.length];
    doc.setFillColor(palette[0], palette[1], palette[2]); doc.rect(reportPage.margin, y - 3.5, 8, 6, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(255, 255, 255);
    doc.text(String(item.sourceNumber), reportPage.margin + 4, y + 0.6, { align: 'center' });
    paragraph(`Source ${item.sourceNumber}: ${item.name}`, true, 10.5, undefined, 12);
    paragraph(`${item.matchedWords} eligible manuscript words matched. ${item.partial ? 'Source coverage is incomplete.' : 'Readable supplied text only.'}`, false, 9, undefined, 12);
    rule(y); y += 8;
  }
  if (report.exclusions.length) {
    paragraph(report.scoring ? 'Excluded passages (still visible in grey)' : 'Excluded standard phrases', true, 11);
    const grouped = new Map<string, number>();
    for (const exclusion of report.exclusions) { const text = (report.scoring ? exclusionReasonLabel(exclusion.reason) + ': ' : '') + exclusion.spans.map(span => span.text).join(' '); grouped.set(text, (grouped.get(text) ?? 0) + 1); }
    for (const [text, count] of grouped) paragraph(`${text} (${count} ${count === 1 ? 'occurrence' : 'occurrences'})`, false, 9);
  }
  const evidencePages = new Map<number, number>();
  if (compact) { y += 5; ensure(90); } else nextPage();
  paragraph('Matching passage evidence', true, 13);
  paragraph(`Context notes version: ${MATCH_EVIDENCE_VERSION}`, false, 8);
  paragraph(MATCH_EVIDENCE_NOTICE, false, 9);
  const contextReview = createMatchContextReview(report);
  if (!report.matches.length) paragraph('No supplied-source word-sequence matches met the chosen threshold. This does not establish originality.');
  for (let index = 0; index < report.matches.length; index++) {
    const match = report.matches[index];
    const manuscriptText = (match.alignment?.manuscriptWindowSpans ?? match.manuscriptSpans).map(span => `${span.pageNumber === null ? 'Supplied text' : `${rendering ? 'Review-rendered page' : 'Original PDF page'} ${span.pageNumber}`}: ${span.text}`);
    const sourceText = (match.alignment?.sourceWindowSpans ?? match.sourceSpans).map(span => `${span.pageNumber === null ? 'Supplied source text' : `Source PDF page ${span.pageNumber}`}: ${span.text}`);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.3);
    const bodyHeight = [...manuscriptText, ...sourceText].reduce((sum, text) => sum + doc.splitTextToSize(checked(text), reportPage.contentWidth).length * 4.8 + 3, 0);
    ensure(Math.min(reportPage.contentBottom - 30, bodyHeight + 28));
    evidencePages.set(match.id, doc.getCurrentPageInfo().pageNumber - 1);
    const title = `Match ${match.id} | Source ${match.sourceNumber}`;
    const palette = sourceColors[(match.sourceNumber - 1) % sourceColors.length];
    doc.setDrawColor(palette[0], palette[1], palette[2]); doc.setLineWidth(0.8);
    doc.line(reportPage.margin, y - 5, reportPage.margin + 16, y - 5);
    paragraph(`${title} | ${match.wordCount} raw matching words`, true, 10.5);
    if (match.alignment) paragraph(`Lightly edited passage. Only unchanged aligned words count. Dashed outline placement is approximate. ${match.alignment.manuscriptChangedWords} inserted/replaced manuscript words and ${match.alignment.sourceChangedWords} removed/replaced source words do not count. Full passages below retain those differences for review.`, false, 9);
    const context = contextReview(match);
    paragraph(`${quotationEvidenceLabel(context.quotation)}. ${citationEvidenceLabel(context)}.`, false, 9);
    for (const cue of context.citationCues) paragraph(`Visible wording${cue.pageNumber !== null ? ` (compared PDF page ${cue.pageNumber})` : ''}: ${cue.text}`, false, 9);
    if (match.eligibleWordCount !== undefined) paragraph(`${match.eligibleWordCount} eligible words in this passage after exclusions. Overlaps between sources still count once overall.`, false, 9);
    const label = (text: string) => {
      const previousPage = doc.getCurrentPageInfo().pageNumber;
      ensure(18);
      if (doc.getCurrentPageInfo().pageNumber !== previousPage) paragraph(`${title} (continued)`, true, 9.5);
      paragraph(text, true, 9);
    };
    label('Manuscript passage');
    for (const text of manuscriptText) paragraph(text, false, 9.3, { title, label: 'Manuscript passage' });
    label('Supporting source passage');
    for (const text of sourceText) paragraph(text, false, 9.3, { title, label: 'Supporting source passage' });
    y += 3;
    onProgress({ stage: 'evidence', completed: index + 1, total: report.matches.length });
  }
  const front = await PDFDocument.load(doc.output('arraybuffer'));
  const frontPages = await result.copyPages(front, front.getPageIndices());
  frontPages.forEach(page => result.addPage(page));
  const frontCount = frontPages.length;
  const marksByPage = new Map<number, typeof plan.marks>();
  for (const mark of plan.marks) {
    const bucket = marksByPage.get(mark.pageNumber) ?? [];
    bucket.push(mark); marksByPage.set(mark.pageNumber, bucket);
  }
  const matchesById = new Map(report.matches.map(match => [match.id, match]));
  let omittedBadges = 0;
  for (let index = 0; index < plan.pages.length; index++) {
    const metadata = plan.pages[index], original = source.getPage(index);
    const crop = original.getCropBox(), media = original.getMediaBox();
    const cropBox = [Math.max(crop.x, media.x), Math.max(crop.y, media.y), Math.min(crop.x + crop.width, media.x + media.width), Math.min(crop.y + crop.height, media.y + media.height)];
    const rotation = ((original.getRotation().angle % 360) + 360) % 360;
    const unit = original.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
    if (cropBox.some((value, offset) => Math.abs(value - metadata.viewBox[offset]) > 0.02) || rotation !== metadata.rotation
      || !Number.isFinite(unit) || unit <= 0 || Math.abs(unit - (metadata.userUnit ?? 1)) > 0.001) throw new Error('The original page geometry differs from the extracted revision.');
    const size = displayedPdfSize(metadata.viewBox, rotation);
    if (Math.max(size.width * unit, size.height * unit) > 20000) throw new Error('The physical PDF page is too large for this review.');
    const landscape = size.width > size.height;
    const width = (landscape ? 297 : 210) * mm, height = (landscape ? 210 : 297) * mm;
    const target = result.addPage([width, height]);
    const fit = Math.min(1, (width - 68) / (size.width * unit), (height - 108) / (size.height * unit));
    const scale = fit * unit;
    const originX = 48, originY = 54;
    const rawWidth = metadata.viewBox[2] - metadata.viewBox[0], rawHeight = metadata.viewBox[3] - metadata.viewBox[1];
    if (original.node.Contents()) {
      const embedded = await result.embedPage(original, { left: cropBox[0], bottom: cropBox[1], right: cropBox[2], top: cropBox[3] });
      const x = originX + (rotation === 180 ? rawWidth * scale : rotation === 270 ? rawHeight * scale : 0);
      const y = originY + (rotation === 90 ? rawWidth * scale : rotation === 180 ? rawHeight * scale : 0);
      target.drawPage(embedded, { x, y, width: rawWidth * scale, height: rawHeight * scale, rotate: degrees(-rotation) });
    }
    target.drawLine({ start: { x: 20, y: height - 38 }, end: { x: width - 20, y: height - 38 }, thickness: 0.5, color: rgb(0.82, 0.82, 0.82) });
    target.drawText('UHPAB Research Assistant', { x: 20, y: height - 24, font: regular, size: 9, color: rgb(0.12, 0.12, 0.12) });
    const label = `${rendering ? 'Review-rendered text page' : 'Original PDF page'} ${metadata.pageNumber}`;
    target.drawText(label, { x: width - 20 - regular.widthOfTextAtSize(label, 8.5), y: height - 24, font: regular, size: 8.5, color: rgb(0.36, 0.36, 0.36) });
    const projected = (point: readonly [number, number]): readonly [number, number] => {
      const rotated = rotatePdfPoint(point, metadata.viewBox, rotation);
      return [originX + rotated[0] * scale, originY + rotated[1] * scale];
    };
    const marks = marksByPage.get(metadata.pageNumber) ?? [];
    const drawn = new Set<string>();
    target.pushOperators(pushGraphicsState(), rectangle(originX, originY, size.width * scale, size.height * scale), clip(), endPath());
    for (const mark of marks) {
      if (!mark.quad) continue;
      const points = mark.quad.map(projected);
      const key = points.map(point => point.map(value => value.toFixed(2)).join(',')).join(';') + String(mark.excluded);
      if (drawn.has(key)) continue; drawn.add(key);
      const palette = mark.excluded ? [110, 118, 130] : sourceColors[(mark.sourceNumber! - 1) % sourceColors.length];
      const color = rgb(palette[0] / 255, palette[1] / 255, palette[2] / 255);
      const path = points.map((point, index) => `${index ? 'L' : 'M'} ${point[0]} ${-point[1]}`).join(' ') + ' Z';
      if (mark.precision === 'approximate-run') {
        for (let edge = 0; edge < 4; edge++) target.drawLine({ start: { x: points[edge][0], y: points[edge][1] },
          end: { x: points[(edge + 1) % 4][0], y: points[(edge + 1) % 4][1] }, color, thickness: 0.7, dashArray: [2, 2] });
      } else target.drawSvgPath(path, { color, opacity: mark.excluded ? 0.12 : 0.2 });
    }
    target.pushOperators(popGraphicsState());
    const badgeTops = new Map<number, number>();
    for (const mark of marks) if (!mark.excluded && mark.quad && mark.matchId !== null) {
      let top = badgeTops.get(mark.matchId) ?? -Infinity;
      for (const point of mark.quad) top = Math.max(top, projected(point)[1]);
      badgeTops.set(mark.matchId, top);
    }
    const badges = Array.from(badgeTops, ([id, top]) => ({ match: matchesById.get(id)!, top }))
      .sort((a, b) => b.top - a.top || a.match.id - b.match.id);
    let previous = originY + size.height * scale + 4, pageOmitted = 0;
    for (const { match, top } of badges) {
      const y = Math.min(top - 10, previous - 20);
      if (y < originY) { pageOmitted++; continue; }
      previous = y;
      const palette = sourceColors[(match.sourceNumber - 1) % sourceColors.length];
      target.drawRectangle({ x: 8, y, width: 32, height: 16, color: rgb(palette[0] / 255, palette[1] / 255, palette[2] / 255) });
      target.drawText(`S${match.sourceNumber} M${match.id}`, { x: 10, y: y + 5, size: match.id > 999 ? 4.8 : 5.8, font: regular, color: rgb(1, 1, 1) });
      const destination = evidencePages.get(match.id)!;
      const link = result.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [8, y, 40, y + 16], Border: [0, 0, 0],
        Dest: [result.getPage(destination).ref, PDFName.of('Fit')] });
      target.node.addAnnot(result.context.register(link));
    }
    omittedBadges += pageOmitted;
    const note = metadata.status !== 'text-readable' ? 'No readable text on this page - not checked.'
      : metadata.readingFlow?.reasons.length ? 'Reading order needs review; matches do not cross detected layout jumps.'
        : pageOmitted ? `${pageOmitted} additional match links are listed in the evidence pages.`
        : 'S = source, M = match. Highlights follow the text layer; dashed outlines are approximate.';
    target.drawText(note, { x: 20, y: 35, size: 6.6, font: regular, color: rgb(0.36, 0.36, 0.36) });
    onProgress({ stage: 'original-pages', completed: index + 1, total: plan.pages.length });
  }
  const total = result.getPageCount();
  for (let index = 0; index < total; index++) {
    const target = result.getPage(index), width = target.getWidth();
    target.drawLine({ start: { x: 20, y: 25 }, end: { x: width - 20, y: 25 }, thickness: 0.5, color: rgb(0.82, 0.82, 0.82) });
    target.drawText(`${reportId} | Supplied-source review`, { x: 20, y: 13, font: regular, size: 6.8, color: rgb(0.36, 0.36, 0.36) });
    const footer = `Review page ${index + 1} of ${total}`;
    target.drawText(footer, { x: width - 20 - regular.widthOfTextAtSize(footer, 6.8), y: 13, font: regular, size: 6.8, color: rgb(0.36, 0.36, 0.36) });
  }
  result.setTitle('UHPAB supplied-source comparison'); result.setProducer('UHPAB Research Assistant');
  const bytes = await result.save();
  if (bytes.length > 25_000_000) throw new Error('The prepared PDF exceeds 25 MB. Compare a smaller document; the original has not changed.');
  return { bytes, manifest: { version: plan.version, designVersion, originalSha256: rendering ? rendering.originalSourceSha256 : hash, comparedPdfSha256: hash,
    renderingVersion: rendering?.version ?? null, contextEvidenceVersion: MATCH_EVIDENCE_VERSION, originalPages: plan.pages.length, evidencePages: frontCount,
    totalPages: total, approximateMarks: plan.approximateMarks, unplacedMarks: plan.unplacedMarks, omittedBadges, reportId } };
}
