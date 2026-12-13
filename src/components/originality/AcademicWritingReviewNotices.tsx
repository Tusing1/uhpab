import { WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import { ACADEMIC_WRITING_VERSION, EDITORIAL_UNCLOSED_LITERAL_WARNING, type AcademicWritingReview } from '@/lib/academicWritingReview';

export function AcademicWritingReviewNotices({ review }: { review: AcademicWritingReview }) {
  return <>
    {review.version !== ACADEMIC_WRITING_VERSION && <WorkspaceStatusNote tone="warning" title="Earlier writing-review rules" description="This saved review and its decisions are unchanged. Run a new review to use the current wording-preservation safeguards." />}
    {review.warnings.includes(EDITORIAL_UNCLOSED_LITERAL_WARNING) && <WorkspaceStatusNote
      tone="warning"
      title="Some text was left unchanged"
      description="An opening quotation or code marker has no closing marker. Text from that marker onward was protected from wording edits. Check the original punctuation, then run a new review if needed. No text was removed."
    />}
  </>;
}
