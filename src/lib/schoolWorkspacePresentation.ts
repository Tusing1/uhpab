import type { SchoolStudentStatus, SchoolSupervisorReview, SchoolSubmission } from '@/lib/schoolWorkspaceStore';

export const schoolStudentStatusLabels: Record<SchoolStudentStatus, string> = {
  ready: 'Ready', 'on-track': 'On track', 'needs-correction': 'Needs correction', 'not-submitted': 'Not submitted',
};

const decisionLabels = {
  pending: 'Awaiting supervisor review', 'needs-correction': 'Needs correction',
  reviewed: 'Reviewed', 'ready-for-admin': 'Ready for school office', approved: 'Approved',
};

export function reviewForLatestSubmission(review: SchoolSupervisorReview | undefined, submission: SchoolSubmission | undefined) {
  return review && submission && review.submissionId === submission.id ? review : undefined;
}

export function supervisorReviewSummary(review: SchoolSupervisorReview | undefined, submission: SchoolSubmission | undefined) {
  const current = !!reviewForLatestSubmission(review, submission);
  const pending = !!submission && (!current || review?.decision === 'pending');
  const validMark = !!review && Number.isFinite(review.awarded) && Number.isFinite(review.total)
    && review.total > 0 && review.awarded >= 0 && review.awarded <= review.total;
  return {
    current,
    pending,
    mark: !review ? 'Not marked by supervisor' : validMark ? `${review.decision === 'pending' ? 'Draft: ' : ''}${review.awarded}/${review.total} marks` : 'Mark unavailable',
    scope: !review ? '' : current ? 'Latest submission' : review.submissionId ? 'Earlier or unavailable submission' : 'Submission not linked',
    decision: pending ? decisionLabels.pending : review ? decisionLabels[review.decision] : 'No review saved',
  };
}
