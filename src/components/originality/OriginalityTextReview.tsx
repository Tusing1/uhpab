import { useEffect, useRef, useState } from 'react';
import { Download, FileSearch, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { WorkspaceActionDock, WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import { comparisonDocument, type SuppliedSourceReport } from '@/lib/originalityComparison';
import { extractDocumentText, type ExtractedDocumentText } from '@/lib/documentTextExtraction';
import type { ReviewRenderingContext } from '@/lib/originalityReviewRendering';
import { loadOriginalityReportFonts } from '@/lib/originalityReportFonts';
import { OriginalityPdfReview } from './OriginalityPdfReview';
import type { SourceExportRecovery } from '@/lib/sourceComparisonExports';
import { triggerBrowserDownload } from '@/lib/download';

type Props = { report: SuppliedSourceReport; originalFile: File | null; disabled: boolean; retention?: SourceExportRecovery };

export function OriginalityTextReview({ report, originalFile, disabled, retention }: Props) {
  const [ready, setReady] = useState<{ file: File; extracted: ExtractedDocumentText; report: SuppliedSourceReport; rendering: ReviewRenderingContext } | null>(null);
  const [busy, setBusy] = useState(false), [stage, setStage] = useState(''), [error, setError] = useState('');
  const generation = useRef(0), worker = useRef<Worker | null>(null), controller = useRef<AbortController | null>(null);
  const notice = useRef<string | number>();
  useEffect(() => () => { generation.current++; worker.current?.terminate(); controller.current?.abort(); if (notice.current !== undefined) toast.dismiss(notice.current); }, []);
  const cancel = () => {
    generation.current++; worker.current?.terminate(); worker.current = null; controller.current?.abort(); setBusy(false);
    if (notice.current !== undefined) toast.dismiss(notice.current);
    toast.info('Review rendering cancelled. Your original is unchanged.');
  };
  const prepare = async () => {
    if (busy || disabled) return;
    const token = ++generation.current, abort = new AbortController(); controller.current = abort;
    const current = () => token === generation.current && !abort.signal.aborted;
    setBusy(true); setError(''); setStage('Loading review fonts'); notice.current = toast.loading('Preparing text review pages');
    const fail = (cause: unknown) => {
      if (!current()) return;
      worker.current?.terminate(); worker.current = null; setBusy(false);
      const message = cause instanceof Error ? cause.message : 'Review rendering stopped. Try again; the original is unchanged.';
      setError(message); toast.error('Review pages not prepared', { id: notice.current, description: message });
    };
    try {
      const fonts = await loadOriginalityReportFonts(abort.signal);
      if (!current()) return;
      const instance = new Worker(new URL('../../workers/originalityTextPdf.worker.ts', import.meta.url), { type: 'module' }); worker.current = instance;
      instance.onerror = () => fail(new Error('The text rendering worker stopped.'));
      instance.onmessage = async (event: MessageEvent<{ bytes?: ArrayBuffer; pages?: number; error?: string }>) => {
        if (!current() || worker.current !== instance) return;
        if (event.data.pages) { setStage(`Laying out text: ${event.data.pages} pages`); return; }
        instance.terminate(); worker.current = null;
        if (!event.data.bytes) { fail(new Error(event.data.error || 'The review PDF could not be prepared.')); return; }
        try {
          setStage('Verifying rendered text and page anchors');
          const file = new File([event.data.bytes], 'text-review-rendering.pdf', { type: 'application/pdf' });
          const extracted = await extractDocumentText(file, { signal: abort.signal, pdfFlowBoundaries: !!report.pdfFlowVersion });
          if (!current()) return;
          const check = new Worker(new URL('../../workers/originalityComparison.worker.ts', import.meta.url), { type: 'module' }); worker.current = check;
          check.onerror = () => fail(new Error('The rendering verification worker stopped.'));
          check.onmessage = (response: MessageEvent<{ report?: SuppliedSourceReport; rendering?: ReviewRenderingContext; error?: string }>) => {
            if (!current() || worker.current !== check) return;
            check.terminate(); worker.current = null;
            if (!response.data.report || !response.data.rendering) { fail(new Error(response.data.error || 'The rendered comparison could not be verified.')); return; }
            setReady({ file, extracted, report: response.data.report, rendering: response.data.rendering }); setBusy(false);
            toast.success('Text review pages ready', { id: notice.current, description: 'Word sequence and comparison totals are unchanged.' });
          };
          check.postMessage({ manuscript: comparisonDocument('manuscript', report.manuscript.name, extracted.text, extracted), sources: report.sources,
            options: { minimumMatchWords: report.minimumMatchWords, excludeStandardPhrases: report.excludeStandardPhrases, ...(report.scoring ? { policy: report.scoring.policy } : {}),
              ...(report.matching ? { nearMatchVersion: report.matching.version } : {}), ...(report.pdfFlowVersion ? { pdfFlowVersion: report.pdfFlowVersion } : {}) }, reviewBase: report });
        } catch (cause) { fail(cause); }
      };
      instance.postMessage({ manuscript: report.manuscript, regularFont: fonts.regularFont }, [fonts.regularFont]);
    } catch (cause) { fail(cause); }
  };
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Text-only review rendering. Images, tables and Word formatting are not reproduced. Review page numbers are not the document's original page numbers.</p>
    {!ready && retention?.prepared && <Button disabled={disabled || busy} className="gap-2" onClick={() => triggerBrowserDownload(retention.prepared!.url, retention.prepared!.fileName)}><Download size={16} />Download retained PDF</Button>}
    {!ready && <div className="flex flex-wrap gap-2"><Button disabled={disabled || busy} onClick={prepare} className="gap-2"><FileSearch size={16} />Prepare text review pages</Button>
      {busy && <Button variant="outline" onClick={cancel}>Cancel preparation</Button>}</div>}
    {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" />{stage}</p>}
    {error && <WorkspaceStatusNote title="Review rendering needs attention" tone="danger" description={error} />}
    {!ready && !disabled && <WorkspaceActionDock title="Source comparison" description={retention?.prepared ? 'Retained text-review report' : 'Text-only review rendering'}
      primaryAction={{ label: retention?.prepared ? 'Download retained PDF' : busy ? 'Preparing review pages...' : 'Prepare text review pages', icon: retention?.prepared ? <Download size={16} /> : <FileSearch size={16} />,
        onClick: retention?.prepared ? () => triggerBrowserDownload(retention.prepared!.url, retention.prepared!.fileName) : prepare, disabled: busy }}
      secondaryActions={busy ? [{ label: 'Cancel preparation', onClick: cancel }] : retention?.prepared ? [{ label: 'Prepare text review pages', icon: <FileSearch size={16} />, onClick: prepare }] : []} />}
    {ready && <OriginalityPdfReview file={ready.file} extracted={ready.extracted} report={ready.report} rendering={ready.rendering} untouchedFile={originalFile} disabled={disabled} retention={retention} />}
  </div>;
}
