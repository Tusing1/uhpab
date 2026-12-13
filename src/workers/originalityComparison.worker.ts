import { compareSuppliedSources, type ComparisonDocument, type SuppliedSourceReport } from '../lib/originalityComparison';
import { verifyReviewRendering } from '../lib/originalityReviewRendering';
import { createSourceComparisonJobs, type SourceComparisonJob } from '../lib/sourceComparisonJobs';
import type { ComparisonScoringPolicy } from '../lib/originalityScoringPolicy';
import type { NEAR_MATCH_VERSION } from '../lib/originalityNearMatching';
import type { PDF_FLOW_VERSION } from '../lib/pdfReadingFlow';

self.addEventListener('message', async (event: MessageEvent<{
  manuscript: ComparisonDocument;
  sources: ComparisonDocument[];
  options: { minimumMatchWords: number; excludeStandardPhrases: boolean; policy?: ComparisonScoringPolicy; nearMatchVersion?: typeof NEAR_MATCH_VERSION; pdfFlowVersion?: typeof PDF_FLOW_VERSION };
  reviewBase?: SuppliedSourceReport;
  job?: { ownerId: string; id: string; revision: number };
}>) => {
  const jobs = event.data.job ? createSourceComparisonJobs() : null;
  let running: SourceComparisonJob | null = null;
  try {
    if (jobs && event.data.job) {
      const { ownerId, id, revision } = event.data.job;
      const retained = await jobs.get(ownerId, id);
      if (!retained) throw new Error('The retained comparison input is unavailable. Nothing was run.');
      if (retained.report) { self.postMessage({ report: retained.report, retainedJobId: retained.id }); return; }
      running = await jobs.claim(ownerId, id, revision);
      self.postMessage({ jobStarted: { id: running.id, revision: running.revision, attempt: running.attempt } });
      const report = compareSuppliedSources(running.input.manuscript, running.input.sources, running.input.options);
      await jobs.finish(ownerId, id, running.revision, running.attempt!, report);
      self.postMessage({ report, retainedJobId: id }); return;
    }
    const report = compareSuppliedSources(event.data.manuscript, event.data.sources, event.data.options);
    const rendering = event.data.reviewBase ? await verifyReviewRendering(event.data.reviewBase, report) : undefined;
    self.postMessage({ report, rendering });
  } catch (error) {
    if (jobs && running?.attempt) {
      try { await jobs.stop(running.ownerId, running.id, running.revision, running.attempt, 'failed', error instanceof Error ? error.message : 'The local comparison stopped.'); } catch { /* A newer attempt or completed result must not be overwritten. */ }
    }
    self.postMessage({ error: error instanceof Error ? error.message : 'The comparison could not finish. No final score was produced.' });
  }
});
