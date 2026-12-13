import { useEffect, useState } from 'react';
import type { SuppliedSourceReport } from '@/lib/originalityComparison';
import { MATCH_EVIDENCE_VERSION, type MatchContextEvidence } from '@/lib/originalityMatchEvidence';

export function useMatchContextEvidence(report: SuppliedSourceReport | null, matchIds: readonly number[]) {
  const [result, setResult] = useState<{ report: SuppliedSourceReport; ids: readonly number[]; entries: Map<number, MatchContextEvidence>; error?: string } | null>(null);
  useEffect(() => {
    if (!report || !matchIds.length) return;
    let active = true, worker: Worker | undefined, deadline: ReturnType<typeof setTimeout> | undefined;
    const failed = () => { clearTimeout(deadline); if (active) setResult({ report, ids: matchIds, entries: new Map(), error: 'Context unavailable; review quotations and citations manually. Similarity marks are unchanged.' }); worker?.terminate(); };
    try {
      worker = new Worker(new URL('../workers/originalityMatchEvidence.worker.ts', import.meta.url), { type: 'module' });
      deadline = setTimeout(failed, 30_000);
      worker.onmessage = (event: MessageEvent<{ version?: string; entries?: Array<[number, MatchContextEvidence]>; error?: string }>) => {
        if (!active) return;
        if (event.data.error || event.data.version !== MATCH_EVIDENCE_VERSION || !event.data.entries
          || event.data.entries.length !== matchIds.length || new Set(event.data.entries.map(([id]) => id)).size !== matchIds.length
          || event.data.entries.some(([id, evidence]) => !matchIds.includes(id) || evidence.version !== MATCH_EVIDENCE_VERSION)) { failed(); return; }
        clearTimeout(deadline); setResult({ report, ids: matchIds, entries: new Map(event.data.entries) }); worker?.terminate();
      };
      worker.onerror = failed;
      worker.onmessageerror = failed;
      const wanted = new Set(matchIds);
      worker.postMessage({ manuscript: report.manuscript, matches: report.matches.filter(match => wanted.has(match.id)).map(match => ({ ...match, sourceSpans: [] })) });
    } catch { failed(); }
    return () => { active = false; clearTimeout(deadline); worker?.terminate(); };
  }, [report, matchIds]);
  return result?.report === report && result.ids === matchIds ? { entries: result.entries, error: result.error, pending: false }
    : { entries: new Map<number, MatchContextEvidence>(), error: undefined, pending: !!report && matchIds.length > 0 };
}
