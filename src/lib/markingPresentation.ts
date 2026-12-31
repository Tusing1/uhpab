import type { RubricCriterionScore, RubricScore, RubricSectionScore } from '@/utils/documentAnalysis/types';
import { sanitizeFileName, triggerBrowserDownload } from './download';

export function criterionAllocation(criterion: RubricCriterionScore, structural = false) {
  const awarded = structural ? 0 : criterion.awarded;
  const remaining=Math.max(0,criterion.marks-awarded);
  const pending = structural ? remaining : criterion.assessmentState === 'unassessable'
    ? Math.min(remaining,Math.max(0,criterion.pendingMarks ?? remaining)) : 0;
  return { awarded, pending, withheld: Math.round((remaining-pending)*100)/100, total: criterion.marks };
}
export function markingAllocation(rubric: RubricScore | RubricSectionScore, structural = 'assessmentMode' in rubric && rubric.assessmentMode === 'structural') {
  const criteria = 'sections' in rubric ? rubric.sections.flatMap(section => section.criteria) : rubric.criteria;
  return criteria.reduce((sum, item) => {
    const next = criterionAllocation(item, structural);
    return { awarded: sum.awarded + next.awarded, pending: sum.pending + next.pending, withheld: sum.withheld + next.withheld, total: sum.total + next.total };
  }, { awarded: 0, pending: 0, withheld: 0, total: 0 });
}
export function criterionMarkLabel(criterion: RubricCriterionScore, structural = false) {
  if (structural) return 'Not academically assessed';
  const value = criterionAllocation(criterion);
  if (value.pending) return value.awarded ? `${value.awarded} awarded; ${value.pending} pending` : `${value.pending} marks pending`;
  return `${criterion.status === 'met' ? 'Awarded' : criterion.status === 'partial' ? 'Partial' : 'Not awarded'}: ${value.awarded}/${value.total}`;
}
export const gradingExportAllowed = (rubric?: RubricScore) => {
  if (!rubric || rubric.assessmentMode !== 'strict' || rubric.provisional) return false;
  const sum = markingAllocation(rubric);
  return sum.pending === 0 && Math.abs(sum.total - rubric.total) < 0.001 && Math.abs(sum.awarded - rubric.awarded) < 0.001;
};

export function savedMarkingSummary(rubric?: RubricScore) {
  if (!rubric || rubric.assessmentMode === 'structural') return { primary: 'Structure check', secondary: 'No academic grade' };
  if (rubric.assessmentMode !== 'strict') return { primary: 'Saved practice review', secondary: 'Earlier saved result; no verified final grade' };
  const allocation = markingAllocation(rubric);
  if (allocation.pending) return { primary: `${rubric.awarded} awarded; ${allocation.pending} pending`, secondary: 'Incomplete assessment; no final grade' };
  if (!gradingExportAllowed(rubric)) return { primary: `${rubric.awarded} awarded`, secondary: 'Review incomplete; no final grade' };
  return { primary: `${rubric.awarded}/${rubric.total} practice marks`, secondary: 'Saved practice assessment' };
}

export function downloadReviewChecklist(rubric: RubricScore, fileName: string) {
  const structural = rubric.assessmentMode === 'structural';
  const total = markingAllocation(rubric);
  const lines = [structural ? 'DOCUMENT STRUCTURE CHECKLIST - NOT AN ACADEMIC GRADE' : 'PRACTICE REVIEW - INCOMPLETE ASSESSMENT', fileName,
    structural ? 'Readable text cues only. Presence does not establish quality; an absent cue does not prove missing work. Images, layout and unreadable text require human inspection.' : `${total.awarded} awarded; ${total.withheld} withheld; ${total.pending} pending. No final grade.`,
    ...rubric.sections.flatMap(section => ['', section.title, ...section.criteria.flatMap(item => [item.label, criterionMarkLabel(item, structural), item.evidenceSnippet ? `Readable cue: ${item.evidenceSnippet}` : 'No readable cue identified; inspect the original document.'])]),
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
  triggerBrowserDownload(url, sanitizeFileName(`${fileName.replace(/\.[^.]+$/, '')}-review.txt`));
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
