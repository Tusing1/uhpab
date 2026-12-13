import { jsPDF } from 'jspdf';
import type { AnalysisResult, DocumentType } from '@/utils/documentAnalysis';
import { MARKING_RUBRIC_VERSION } from '@/data/markingGuide';
import { sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import { criterionAllocation, markingAllocation, gradingExportAllowed } from './markingPresentation';
import { reportFamily, createFormalReportId, drawFormalFooters, drawFormalHero, drawFormalReportPage, drawFormalStatsBar, formatFormalReportDate, type PdfRgb } from './pdfReportTheme';

const clean = (value: string) => value.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7e\n]/g, ' ');
const mark = (value: number) => String(Math.round(value * 100) / 100);
export type MarkingExportContext = { reviewId?: string; savedAt?: string; projectRevision?: string };

export const createMarkingGuidePdfDocument = (
  result: AnalysisResult, documentType: DocumentType, component: string, fileName: string, studentName?: string, olderEngine = false, context: MarkingExportContext = {}
) => {
  const doc = new jsPDF({ orientation: 'portrait', format: 'a4' });
  const left = 14, width = 182, bottom = 270;
  const rubric = result.rubricScore;
  const structural = rubric?.assessmentMode === 'structural';
  const allocation = rubric ? markingAllocation(rubric) : null;
  const finalGrade = gradingExportAllowed(rubric);
  const reportId = createFormalReportId(context.reviewId || `${fileName}:${context.savedAt || 'unrecorded'}`, 'MRK');
  const title = structural ? 'Document structure checklist' : 'Research marking report';
  let y = 0, currentSection = '', currentCriterion = '';
  doc.setProperties({ title: `${title} - ${fileName}`, author: 'UHPAB Study', subject: 'Adapted practice review; not an official grade' });

  const text = (value: string | string[], x: number, at: number, size = 9.5, bold = false, color: PdfRgb = reportFamily.text) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color);
    doc.text(Array.isArray(value) ? value.map(clean) : clean(value), x, at, { lineHeightFactor: 1.25 });
  };
  const lines = (value: string, maxWidth = width, size = 9.5, bold = false): string[] => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size);
    return doc.splitTextToSize(clean(value), maxWidth);
  };
  const newPage = () => {
    doc.addPage(); drawFormalReportPage(doc, title);
    text(lines(currentSection || title, width, 12, true), left, 37, 12, true);
    y = 44 + Math.max(0, lines(currentSection || title, width, 12, true).length - 1) * 5.3;
    if (currentCriterion) {
      const continuation = lines(`${currentCriterion} - continued`, width, 8);
      text(continuation, left, y, 8, false, reportFamily.muted); y += continuation.length * 3.6 + 6;
    }
  };
  const space = (height: number) => { if (y + height > bottom) newPage(); };
  const paragraph = (label: string, value: string, color: PdfRgb = reportFamily.text) => {
    const pending = lines(value || 'Not recorded', width - 12, 9.5);
    let offset = 0;
    while (offset < pending.length) {
      space(22);
      text(label.toUpperCase(), left + 6, y + 3, 7, true, reportFamily.muted);
      const capacity = Math.max(1, Math.floor((bottom - y - 10) / 4.5));
      const chunk = pending.slice(offset, offset + capacity);
      text(chunk, left + 6, y + 10, 9.5, false, color);
      y += 12 + chunk.length * 4.5;
      offset += chunk.length;
      if (offset < pending.length) newPage();
    }
  };

  drawFormalHero(doc, {
    reportId, fileName,
    metaLines: [studentName ? `Prepared for ${studentName}` : 'Student document review', `${documentType === 'report' ? 'Research report' : 'Research proposal'} | ${component === 'full' ? 'Full document' : component.replace(/[._-]/g, ' ')} | ${formatFormalReportDate()}`],
    chips: [{ label: structural ? 'Structure only' : finalGrade ? 'Practice assessment' : 'Incomplete assessment', tone: structural ? 'blue' : finalGrade ? 'success' : 'warning' },
      { label: olderEngine ? 'Historical report' : 'Saved evidence', tone: 'neutral' },
      { label: structural ? 'Not graded' : allocation?.pending ? 'Evidence pending' : 'Supervisor review required', tone: 'neutral' }],
    metric: { value: structural ? '-' : mark(allocation?.awarded || 0), denominator: finalGrade && allocation ? `/${mark(allocation.total)}` : '',
      label: structural ? 'Not academically assessed' : finalGrade ? 'Practice marks' : 'Known awarded',
      caption: structural ? 'Readable cues only' : allocation?.pending ? `${mark(allocation.pending)} mark${allocation.pending === 1 ? '' : 's'} pending` : 'Not an official grade',
      progress: allocation && !structural ? allocation.awarded / Math.max(1, allocation.total) * 100 : 0, tone: reportFamily.green },
  });
  text(title, left, 83, 18, true);
  text(structural ? 'NO ACADEMIC GRADE' : finalGrade ? 'PRACTICE ASSESSMENT SUMMARY' : 'NO FINAL GRADE', left, 93, 8, true, structural ? reportFamily.blue : finalGrade ? reportFamily.green : reportFamily.amber);
  text(lines(structural ? 'Readable text cues are a navigation aid. Presence does not establish quality, and an absent cue does not prove missing work.' : 'Awarded, withheld and pending marks are shown separately. Unreadable evidence stays pending, not zero. This adapted practice review is not an official UHPAB grade or certification.', width, 9), left, 101, 9);
  drawFormalStatsBar(doc, structural ? [
    { value: rubric?.sections.length || 0, label: 'sections checked', tone: reportFamily.blue },
    { value: rubric?.sections.reduce((sum, section) => sum + section.criteria.length, 0) || 0, label: 'criteria listed', tone: reportFamily.text },
    { value: '-', label: 'no quality awards', tone: reportFamily.muted },
  ] : [
    { value: mark(allocation?.awarded || 0), label: 'awarded', tone: reportFamily.green },
    { value: mark(allocation?.pending || 0), label: 'pending', tone: reportFamily.blue },
    { value: mark(allocation?.withheld || 0), label: 'withheld', tone: reportFamily.amber },
    { value: mark(allocation?.total || 0), label: 'available marks', tone: reportFamily.text },
  ], 117);

  y = 151;
  if (olderEngine) {
    paragraph('Historical report', 'HISTORICAL REPORT: Saved with an earlier engine. Original marks and evidence remain unchanged; this export does not recalculate them.');
  }
  currentSection = 'Section breakdown';
  text('Section breakdown', left, y, 12, true); y += 9;
  for (const [index, section] of (rubric?.sections || []).entries()) {
    const sum = markingAllocation(section, structural);
    const names = lines(`${String(index + 1).padStart(2, '0')}   ${section.title}`, 108, 9, true);
    const height = Math.max(18, names.length * 4 + 12);
    space(height);
    text(names, left, y + 4, 9, true);
    const tally = structural ? 'Not assessed' : `${mark(sum.awarded)} awarded / ${mark(sum.total)}`;
    text(tally, left + 115, y + 4, 9, true);
    text(structural ? `${section.criteria.length} readable-cue criteria` : `${mark(sum.pending)} pending | ${mark(sum.withheld)} withheld`, left + 115, y + 9, 7.5, false, reportFamily.muted);
    doc.setFillColor(...reportFamily.border); doc.rect(left + 115, y + 12, 65, 1.5, 'F');
    if (!structural && sum.total > 0) {
      doc.setFillColor(...reportFamily.green); doc.rect(left + 115, y + 12, 65 * sum.awarded / sum.total, 1.5, 'F');
    }
    y += height;
    doc.setDrawColor(...reportFamily.border); doc.setLineWidth(0.2); doc.line(left, y - 2, left + width, y - 2);
  }
  const identity = `Review: ${context.reviewId || reportId}\nSaved review: ${context.savedAt || 'not recorded'}\nOriginal manuscript revision: ${context.projectRevision || 'not recorded'}`;
  if (!structural) { y += 7; space(40); paragraph('Review identity', identity); }

  let number = 0;
  if (structural && rubric?.sections.length) {
    currentSection = 'Readable text cues'; newPage();
    paragraph('Review identity', identity);
    paragraph('How to read this checklist', 'Not academically assessed. A readable cue does not establish quality; no saved cue does not establish that work is missing. Inspect the original document, including layout and unreadable evidence.');
    for (const section of rubric.sections) {
      currentSection = section.title;
      if (y + 24 > bottom) newPage();
      else { text(section.title, left, y + 4, 11, true); y += 12; }
      for (const criterion of section.criteria) {
        number++;
        const heading = lines(`${String(number).padStart(2, '0')} ${criterion.label}`, 86, 9, true);
        const evidence = [criterion.evidenceSnippet, ...(criterion.found || [])].filter((item, i, all) => item && all.indexOf(item) === i).join('\n\n');
        const cue = evidence ? `Readable cue${criterion.pageNumber ? ` - source page ${criterion.pageNumber}` : ''}: ${evidence}` : 'No readable cue saved. Inspect the original.';
        const cueLines = lines(cue, 84, 8.5);
        const height = Math.max(heading.length * 4.1, cueLines.length * 3.9) + 12;
        currentCriterion = criterion.label;
        if (height > 140) {
          space(24); text(heading, left, y + 4, 9, true); y += heading.length * 4.1 + 8;
          paragraph('Readable evidence', cue);
        } else {
          space(height);
          text(heading, left, y + 4, 9, true);
          text(cueLines, left + 98, y + 4, 8.5, false, evidence ? reportFamily.blue : reportFamily.muted);
          y += height;
        }
        doc.setDrawColor(...reportFamily.border); doc.setLineWidth(0.2); doc.line(left, y - 4, left + width, y - 4);
        currentCriterion = '';
      }
      y += 7;
    }
    drawFormalFooters(doc, reportId, `${rubric.rubricVersion || MARKING_RUBRIC_VERSION} - Structure only; not graded`);
    return doc;
  }
  for (const section of rubric?.sections || []) {
    currentSection = section.title; currentCriterion = ''; newPage();
    const sum = markingAllocation(section, structural);
    text(structural ? 'STRUCTURE CUES ONLY - NOT ACADEMICALLY ASSESSED' : `${mark(sum.awarded)} awarded | ${mark(sum.pending)} pending | ${mark(sum.withheld)} withheld / ${mark(sum.total)} available`, left, y, 8, true, structural ? reportFamily.blue : reportFamily.muted);
    y += 12;
    for (const criterion of section.criteria) {
      number++; const criterionTitle = `${String(number).padStart(2, '0')} ${criterion.label}`;
      const value = criterionAllocation(criterion, structural);
      const evidence = [criterion.evidenceSnippet, ...(criterion.found || [])].filter((item, i, all) => item && all.indexOf(item) === i).join('\n\n');
      const evidenceText = evidence || (structural ? 'No readable cue saved. Inspect the original document.' : 'No supporting passage was saved for this criterion.');
      const missing = structural ? 'Quality not assessed. An absent cue is not a confirmed shortfall.' : criterion.missing?.length ? criterion.missing.join('\n\n') : criterion.status === 'met' ? 'No shortfall identified in the assessed requirements.' : criterion.guidance;
      const improvement = structural ? 'Inspect the original section, layout and supporting evidence before academic assessment.' : criterion.improvements?.length ? criterion.improvements.join('\n\n') : criterion.status === 'met' ? 'Retain the supporting evidence and check supervisor feedback.' : criterion.guidance;
      const columnWidth = 80;
      const evidenceLines = lines(evidenceText, columnWidth), missingLines = lines(missing, columnWidth), improvementLines = lines(improvement, columnWidth);
      const columnsHeight = Math.max(10 + evidenceLines.length * 4.5, 23 + (missingLines.length + improvementLines.length) * 4.5);
      const tone = structural || value.pending ? reportFamily.blue : value.awarded >= value.total ? reportFamily.green : value.awarded ? reportFamily.amber : reportFamily.red;
      const heading = lines(criterionTitle, 139, 11, true);
      const headerHeight = Math.max(24, heading.length * 4.9 + 14);
      space(headerHeight + (columnsHeight <= 90 ? columnsHeight + 13 : 25));
      currentCriterion = criterionTitle;
      doc.setFillColor(...tone); doc.rect(left, y, 1.2, headerHeight - 4, 'F');
      text(heading, left + 6, y + 4, 11, true);
      const status = structural ? 'NOT ASSESSED' : value.pending ? 'EVIDENCE PENDING' : value.awarded >= value.total ? 'AWARDED' : value.awarded ? 'PARTIAL' : 'NOT AWARDED';
      text(`${status}${criterion.pageNumber ? ` | Source page ${criterion.pageNumber}` : ''}`, left + 6, y + heading.length * 4.9 + 7, 7.5, true, tone);
      const awardText = structural ? 'Not assessed' : value.pending ? `${value.awarded ? `${mark(value.awarded)} awarded\n` : ''}${mark(value.pending)} pending\nNo final mark` : `${mark(value.awarded)} / ${mark(value.total)}`;
      text(lines(awardText, 32, value.pending || structural ? 8 : 13, true), left + 150, y + 4, value.pending || structural ? 8 : 13, true, tone);
      y += headerHeight;
      if (columnsHeight <= 90) {
        space(columnsHeight + 8);
        const column = (label: string, content: string[], x: number, at: number, color: PdfRgb = reportFamily.text) => {
          text(label.toUpperCase(), x, at + 3, 7, true, reportFamily.muted);
          text(content, x, at + 10, 9.5, false, color);
        };
        column('Evidence found', evidenceLines, left + 6, y);
        column(structural ? 'Assessment boundary' : 'Missing / weak', missingLines, left + 99, y);
        column('Required improvement', improvementLines, left + 99, y + 12 + missingLines.length * 4.5, value.pending && !structural ? reportFamily.blue : reportFamily.text);
        y += columnsHeight;
      } else {
        paragraph('Evidence found', evidenceText);
        paragraph(structural ? 'Assessment boundary' : 'Missing / weak', missing);
        paragraph('Required improvement', improvement, value.pending && !structural ? reportFamily.blue : reportFamily.text);
      }
      y += 5; doc.setDrawColor(...reportFamily.border); doc.setLineWidth(0.2); doc.line(left, y, left + width, y); y += 10;
      currentCriterion = '';
    }
  }
  if (!rubric?.sections.length) paragraph('No saved assessment', 'No detailed rubric evidence was saved. No academic grade can be issued from this record.');
  drawFormalFooters(doc, reportId, `${rubric?.rubricVersion || MARKING_RUBRIC_VERSION} - ${structural ? 'Structure only; not graded' : finalGrade ? 'Practice review; not official' : 'Incomplete review; no final grade'}`);
  return doc;
};

export const markingGuidePdfDownloadDetails = (result: AnalysisResult, fileName: string) => {
  const structural = result.rubricScore?.assessmentMode === 'structural';
  const name = (fileName || 'document').replace(/\.(?:pdf|docx?|txt)$/i, '');
  return {
    fileName: sanitizeFileName(`${structural ? 'structure-checklist' : 'marking-report'}-${name || 'document'}.pdf`),
    message: structural ? 'Structure checklist PDF download started' : 'Marking report PDF download started',
  };
};

export const downloadMarkingGuidePdf = (result: AnalysisResult, documentType: DocumentType, component: string, fileName: string, studentName?: string, olderEngine = false, context?: MarkingExportContext) => {
  const doc = createMarkingGuidePdfDocument(result, documentType, component, fileName, studentName, olderEngine, context);
  const url = URL.createObjectURL(doc.output('blob'));
  const download = markingGuidePdfDownloadDetails(result, fileName);
  triggerBrowserDownload(url, download.fileName, { message: download.message });
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
};
