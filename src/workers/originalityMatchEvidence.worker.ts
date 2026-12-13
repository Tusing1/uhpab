import { createMatchContextReview, MATCH_EVIDENCE_VERSION } from '../lib/originalityMatchEvidence';
import type { ComparisonDocument, VerifiedSourceMatch } from '../lib/originalityComparison';

self.addEventListener('message', (event: MessageEvent<{ manuscript: ComparisonDocument; matches: VerifiedSourceMatch[] }>) => {
  try {
    if (event.data.matches.length > 20 || event.data.manuscript.segments.length > 500
      || event.data.manuscript.segments.reduce((sum, segment) => sum + segment.text.length, 0) > 8_000_000) throw new Error('Context preview limit exceeded.');
    const inspect = createMatchContextReview({ manuscript: event.data.manuscript });
    self.postMessage({ version: MATCH_EVIDENCE_VERSION, entries: event.data.matches.map(match => [match.id, inspect(match)]) });
  } catch {
    self.postMessage({ error: 'Quotation and citation context is unavailable. Review the readable passage manually; similarity marks are unchanged.' });
  }
});
