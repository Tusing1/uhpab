import { reviewAcademicWriting, renderAcceptedWriting, decideWritingSuggestion, type AcademicWritingReview, type EditorialDecision, type WritingReviewContext } from '../lib/academicWritingReview';
import { createAcademicWritingJobs, EditorialJobConflict, type EditorialJob } from '../lib/academicWritingJobs';

type Request = { kind: 'review'; text: string; context: WritingReviewContext }
  | { kind: 'retained-review'; ownerId: string; tool: EditorialJob['tool']; id: string; revision: number }
  | { kind: 'decision'; review: AcademicWritingReview; decisions: EditorialDecision[]; issueId: string; choice: EditorialDecision['choice']; text: string };
self.addEventListener('message', async (event: MessageEvent<Request>) => {
  let active: EditorialJob | null = null;
  const jobs = createAcademicWritingJobs();
  try {
    const request = event.data;
    if (request.kind === 'retained-review') {
      active = await jobs.claim(request.ownerId, request.tool, request.id, request.revision);
      self.postMessage({ kind: 'retained-start', id: active.id, revision: active.revision, attempt: active.attempt });
      const review = await reviewAcademicWriting(active.input.text, active.input.context, active.input.engineVersion), rendered = await renderAcceptedWriting(review, []);
      try {
        await jobs.finish(request.ownerId, request.tool, active.id, active.revision, active.attempt!, review);
        self.postMessage({ review, decisions: [], rendered, jobSaved: active.id });
      } catch (error) {
        if (error instanceof EditorialJobConflict) throw error;
        const retentionError = error instanceof Error ? error.message : 'The completed review could not be retained. Save or download it from this tab.';
        try { await jobs.stop(request.ownerId, request.tool, active.id, active.revision, active.attempt!, 'failed', retentionError); } catch { /* A newer attempt or storage failure must not be overwritten. */ }
        self.postMessage({ review, decisions: [], rendered, retentionError });
      }
      return;
    }
    const review = request.kind === 'review' ? await reviewAcademicWriting(request.text, request.context) : request.review;
    const decisions = request.kind === 'review' ? [] : await decideWritingSuggestion(review, request.decisions, request.issueId, request.choice, request.text);
    const rendered = await renderAcceptedWriting(review, decisions, request.text);
    self.postMessage({ review, decisions, rendered });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The editorial review stopped. No text was changed.';
    if (active) try { await jobs.stop(active.ownerId, active.tool, active.id, active.revision, active.attempt!, 'failed', message); } catch { /* Never overwrite a newer attempt. */ }
    self.postMessage({ error: message });
  }
});
