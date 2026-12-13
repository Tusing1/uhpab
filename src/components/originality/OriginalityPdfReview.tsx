import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ArrowLeft, ArrowRight, Download, FileSearch, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { WorkspaceActionDock, WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import type { ExtractedDocumentText } from '@/lib/documentTextExtraction';
import type { SuppliedSourceReport } from '@/lib/originalityComparison';
import { buildPdfAnnotationPlan, sourceColors, type PdfAnnotationPlan } from '@/lib/originalityPdfAnnotations';
import { openOriginalityPdf, drawOriginalityPdfPage, measureOriginalityPdfRanges, measureOriginalityPdfDocument } from '@/lib/originalityPdfBrowser';
import { loadOriginalityReportFonts } from '@/lib/originalityReportFonts';
import type { AnnotatedPdfProgress } from '@/lib/originalityAnnotatedPdf';
import { clearPreparedDownloads, sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import type { ReviewRenderingContext } from '@/lib/originalityReviewRendering';
import type { SourceExportRecovery, RetainedExportManifest } from '@/lib/sourceComparisonExports';
import { MATCH_EVIDENCE_NOTICE } from '@/lib/originalityMatchEvidence';
import { MatchContextEvidence } from './MatchContextEvidence';
import { useMatchContextEvidence } from '@/hooks/useMatchContextEvidence';

type Props = { file: File; extracted: ExtractedDocumentText; report: SuppliedSourceReport; disabled: boolean; rendering?: ReviewRenderingContext; untouchedFile?: File | null; retention?: SourceExportRecovery };

function PdfPagePreview({ pdf, plan, report, pageNumber, onMatch }: { pdf: PDFDocumentProxy; plan: PdfAnnotationPlan; report: SuppliedSourceReport; pageNumber: number; onMatch: (id: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<Awaited<ReturnType<typeof drawOriginalityPdfPage>> | null>(null);
  const [pagePlan, setPagePlan] = useState(plan);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const render = async () => {
      const page = await pdf.getPage(pageNumber);
      try {
        const viewport = await drawOriginalityPdfPage(page, canvas.current!, controller.signal);
        const ranges = await measureOriginalityPdfRanges(page, plan.pages[pageNumber - 1], plan, controller.signal);
        if (active) { setPagePlan(buildPdfAnnotationPlan(report, plan.pages, ranges)); setView(viewport); }
      } finally { page.cleanup(); }
    };
    render().catch(cause => { if (active && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'This PDF page could not be displayed.'); });
    return () => { active = false; controller.abort(); };
  }, [pdf, plan, report, pageNumber]);
  const marks = pagePlan.marks.filter(mark => mark.pageNumber === pageNumber && mark.quad);
  const gutter = 54;
  const badgePositions = new Map<number, { id: number; sourceNumber: number; top: number }>();
  for (const mark of marks) if (!mark.excluded && mark.matchId !== null) {
    const badge = badgePositions.get(mark.matchId) ?? { id: mark.matchId, sourceNumber: mark.sourceNumber!, top: Infinity };
    for (const point of mark.quad!) badge.top = Math.min(badge.top, view?.convertToViewportPoint(point[0], point[1])[1] ?? 0);
    badgePositions.set(mark.matchId, badge);
  }
  const badges = [...badgePositions.values()].sort((a, b) => a.top - b.top || a.id - b.id);
  let previous = -30;
  return <div className="flex min-h-0 flex-col gap-2">
    <div className="flex items-center justify-end gap-2">
      <Button variant="outline" size="icon" title="Zoom out" aria-label="Zoom out" disabled={zoom <= 100} onClick={() => setZoom(value => value - 25)}><ZoomOut size={16} /></Button>
      <span className="w-12 text-center text-sm tabular-nums">{zoom}%</span>
      <Button variant="outline" size="icon" title="Zoom in" aria-label="Zoom in" disabled={zoom >= 200} onClick={() => setZoom(value => value + 25)}><ZoomIn size={16} /></Button>
    </div>
    {error && <WorkspaceStatusNote title="Page unavailable" tone="danger" description={error} />}
    {!view && !error && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" />Rendering original page...</p>}
    <div className="min-h-0 flex-1 overflow-auto bg-muted p-2">
      <div className="relative bg-white" style={{ width: `${zoom}%`, minWidth: '100%' }}>
        <canvas ref={canvas} aria-label={`Original PDF page ${pageNumber}`} style={{ display: 'block', width: view ? `${view.width / (view.width + gutter) * 100}%` : '100%', marginLeft: view ? `${gutter / (view.width + gutter) * 100}%` : 0, opacity: view ? 1 : 0 }} />
        {view && <svg aria-label="Page highlights and match links" className="absolute inset-0 h-full w-full" viewBox={`${-gutter} 0 ${view.width + gutter} ${view.height}`}>
          {marks.map((mark, index) => {
            const points = mark.quad!.map(point => view.convertToViewportPoint(point[0], point[1]));
            const color = mark.excluded ? '110,118,130' : sourceColors[(mark.sourceNumber! - 1) % sourceColors.length].join(',');
            const approximate = mark.precision === 'approximate-run';
            return <polygon key={index} data-precision={mark.precision} data-match-id={mark.matchId ?? undefined} points={points.map(point => point.join(',')).join(' ')} fill={approximate ? 'none' : `rgba(${color},${mark.excluded ? 0.12 : 0.2})`}
              stroke={approximate ? `rgb(${color})` : 'none'} strokeDasharray={approximate ? '3 3' : undefined} strokeWidth={1.2} pointerEvents="none" />;
          })}
          {badges.map(badge => {
            const y = Math.max(badge.top, previous + 30, 4); previous = y;
            if (y + 25 > view.height) return null;
            const color = sourceColors[(badge.sourceNumber - 1) % sourceColors.length].join(',');
            return <g key={badge.id} role="button" tabIndex={0} aria-label={`Match ${badge.id}, source ${badge.sourceNumber}`} className="cursor-pointer"
              onClick={() => onMatch(badge.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onMatch(badge.id); } }}>
              <title>Match {badge.id}, source {badge.sourceNumber}</title><rect x={-50} y={y} width={44} height={24} fill={`rgb(${color})`} />
              <text x={-28} y={y + 10} textAnchor="middle" fill="white" fontSize={10}>S{badge.sourceNumber}</text>
              <text x={-28} y={y + 20} textAnchor="middle" fill="white" fontSize={8}>M{badge.id}</text>
            </g>;
          })}
        </svg>}
      </div>
    </div>
  </div>;
}

function PdfViewer({ file, report, plan, rendering }: { file: File; report: SuppliedSourceReport; plan: PdfAnnotationPlan; rendering?: ReviewRenderingContext }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [matchId, setMatchId] = useState(report.matches[0]?.id ?? 0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true, close: (() => Promise<void>) | undefined;
    openOriginalityPdf(file, plan.sourceSha256, controller.signal).then(opened => {
      close = () => opened.task.destroy();
      if (active) setPdf(opened.pdf); else void close();
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'The original PDF could not be opened.'); });
    return () => { active = false; controller.abort(); void close?.(); };
  }, [file, plan.sourceSha256]);
  const selected = report.matches.find(match => match.id === matchId);
  const contextIds = useMemo(() => selected ? [selected.id] : [], [selected]);
  const contextReview = useMatchContextEvidence(report, contextIds);
  const goPage = (page: number) => {
    setPageNumber(page);
    setMatchId(report.matches.find(match => match.manuscriptSpans.some(span => span.pageNumber === page))?.id ?? 0);
  };
  return <>
    <div className="flex flex-wrap items-center gap-2 border-b pb-2">
      <Button size="icon" variant="outline" aria-label="Previous PDF page" title="Previous PDF page" disabled={pageNumber <= 1} onClick={() => goPage(pageNumber - 1)}><ArrowLeft size={16} /></Button>
      <label className="sr-only" htmlFor="original-pdf-page">PDF page</label>
      <select id="original-pdf-page" className="h-10 max-w-[160px] rounded-md border bg-background px-2 text-sm tabular-nums" value={pageNumber} onChange={event => goPage(Number(event.target.value))}>
        {plan.pages.map(page => <option key={page.pageNumber} value={page.pageNumber}>{rendering ? 'Review page' : 'PDF page'} {page.pageNumber} of {plan.pages.length}</option>)}
      </select>
      <Button size="icon" variant="outline" aria-label="Next PDF page" title="Next PDF page" disabled={pageNumber >= plan.pages.length} onClick={() => goPage(pageNumber + 1)}><ArrowRight size={16} /></Button>
    </div>
    {error && <WorkspaceStatusNote title="Original PDF unavailable" tone="danger" description={error} />}
    {!pdf && !error && <p role="status">Opening the unchanged original PDF...</p>}
    {pdf && <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-1">
      <PdfPagePreview key={pageNumber} pdf={pdf} plan={plan} report={report} pageNumber={pageNumber} onMatch={setMatchId} />
      <aside aria-label="Match evidence" className="max-h-48 space-y-3 overflow-auto border-t pt-3 lg:max-h-none lg:border-l lg:border-t-0 lg:pl-3 lg:pt-0">
        <Label htmlFor="pdf-evidence-match">Match evidence</Label>
        <select id="pdf-evidence-match" className="h-11 w-full rounded-md border bg-background px-2 text-sm" value={matchId}
          onChange={event => { const id = Number(event.target.value); setMatchId(id); const match = report.matches.find(match => match.id === id); if (match?.manuscriptSpans[0].pageNumber) setPageNumber(match.manuscriptSpans[0].pageNumber); }}>
          {matchId === 0 && <option value={0}>No matching passages on this page</option>}
          {report.matches.map(match => <option key={match.id} value={match.id}>Match {match.id} - source {match.sourceNumber}</option>)}
        </select>
        {selected && <><p className="break-words text-sm font-semibold">Source {selected.sourceNumber}: {report.sources.find(source => source.sourceNumber === selected.sourceNumber)?.name}</p>
          {contextReview.entries.has(selected.id) && <MatchContextEvidence evidence={contextReview.entries.get(selected.id)!} />}
          {contextReview.pending && <p className="text-xs text-muted-foreground" role="status">Reading quotation and citation context...</p>}
          {contextReview.error && <p className="text-xs text-muted-foreground">{contextReview.error}</p>}
          {selected.alignment && <p className="text-sm text-muted-foreground">Lightly edited passage. Only {selected.wordCount} unchanged aligned words count. Highlights target those runs; dashed boxes are approximate. Changed words are shown for comparison, not counted as matches.</p>}
          <h3 className="text-sm font-semibold">Your passage</h3>{(selected.alignment?.manuscriptWindowSpans ?? selected.manuscriptSpans).map((span, index) => <div key={index}><p className="text-xs text-muted-foreground">{rendering ? 'Review-rendered page' : 'PDF page'} {span.pageNumber}</p><p className="break-words text-sm leading-6">{span.text}</p></div>)}
          <h3 className="text-sm font-semibold">Source passage</h3>{(selected.alignment?.sourceWindowSpans ?? selected.sourceSpans).map((span, index) => <p key={index} className="break-words text-sm leading-6">{span.text}</p>)}</>}
        <p className="text-xs leading-5 text-muted-foreground">Colours identify sources, not misconduct. Grey marks are excluded. Dashed outlines are approximate; exact matching text is listed here.</p>
        <p className="text-xs leading-5 text-muted-foreground">{MATCH_EVIDENCE_NOTICE}</p>
        {plan.pages[pageNumber - 1].status !== 'text-readable' && <p className="text-sm text-amber-800">No readable text on this page. It has not been checked.</p>}
        {!!plan.pages[pageNumber - 1].readingFlow?.reasons.length && <p className="text-sm text-amber-800">Reading order on this page needs review. Matching sequences do not cross detected layout jumps; the final score remains pending.</p>}
      </aside>
    </div>}
  </>;
}

export function OriginalityPdfReview({ file, extracted, report, disabled, rendering, untouchedFile, retention }: Props) {
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [prepared, setPrepared] = useState<{ url: string; fileName: string } | null>(null);
  const generation = useRef(0), worker = useRef<Worker | null>(null), abort = useRef<AbortController | null>(null), preparedUrl = useRef<string | null>(null);
  const noticeRef = useRef<string | number | undefined>();
  const originalUrl = useRef<string | null>(null);
  const original = untouchedFile === undefined ? file : untouchedFile;
  const downloadable = prepared ?? retention?.prepared;
  const [plan] = useState(() => buildPdfAnnotationPlan(report, extracted.pdfPages!));
  useEffect(() => () => { generation.current++; abort.current?.abort(); worker.current?.terminate(); if (preparedUrl.current) URL.revokeObjectURL(preparedUrl.current); if (originalUrl.current) URL.revokeObjectURL(originalUrl.current); clearPreparedDownloads(); if (noticeRef.current !== undefined) toast.dismiss(noticeRef.current); }, []);
  const cancel = () => { generation.current++; abort.current?.abort(); worker.current?.terminate(); worker.current = null; if (noticeRef.current !== undefined) toast.dismiss(noticeRef.current); setPreparing(false); toast.info('PDF preparation cancelled. The original is unchanged.'); };
  const prepare = async () => {
    if (disabled || preparing) return;
    const token = ++generation.current, controller = new AbortController(); abort.current = controller;
    setPreparing(true); setError(''); setStage('Opening the original PDF');
    const notice = toast.loading('Preparing annotated PDF');
    noticeRef.current = notice;
    let close: (() => Promise<void>) | undefined;
    try {
      const opened = await openOriginalityPdf(file, plan.sourceSha256, controller.signal); close = () => opened.task.destroy();
      const resolved = await measureOriginalityPdfDocument(opened.pdf, plan, controller.signal, (completed, total) => {
        if (token === generation.current) setStage(`Aligning highlights: ${completed} of ${total} pages`);
      });
      if (token !== generation.current) { toast.dismiss(notice); return; }
      setStage('Loading report fonts');
      const fonts = await loadOriginalityReportFonts(controller.signal);
      const bytes = await file.arrayBuffer();
      if (token !== generation.current) { toast.dismiss(notice); return; }
      const instance = new Worker(new URL('../../workers/originalityAnnotatedPdf.worker.ts', import.meta.url), { type: 'module' }); worker.current = instance;
      instance.onmessage = (event: MessageEvent<{ progress?: AnnotatedPdfProgress; bytes?: ArrayBuffer; manifest?: RetainedExportManifest; error?: string }>) => {
        if (token !== generation.current || worker.current !== instance) return;
        if (event.data.progress) { const progress = event.data.progress; setStage(progress.stage === 'validating' ? 'Validating the original revision' : `${progress.stage === 'evidence' ? 'Evidence' : 'Original pages'}: ${progress.completed} of ${progress.total}`); return; }
        instance.terminate(); worker.current = null; setPreparing(false);
        if (event.data.bytes) {
          const blob = new Blob([event.data.bytes], { type: 'application/pdf' });
          if (preparedUrl.current) URL.revokeObjectURL(preparedUrl.current);
          preparedUrl.current = URL.createObjectURL(blob);
          const fileName = `${sanitizeFileName((rendering?.originalName ?? file.name).replace(/\.(?:pdf|docx|txt)$/i, ''))}-source-comparison.pdf`;
          setPrepared({ url: preparedUrl.current, fileName });
          if (retention?.save && event.data.manifest) void retention.save({ bytes: event.data.bytes, fileName, manifest: event.data.manifest,
            ...(rendering ? { rendering, reviewReport: report } : {}) });
          toast.success('Annotated PDF ready', { id: notice, description: 'Use Download annotated PDF. The original file is unchanged.' });
        } else { const message = event.data.error || 'The PDF could not be prepared.'; setError(message); toast.error('PDF not prepared', { id: notice, description: message }); }
      };
      instance.onerror = () => {
        if (token !== generation.current) return;
        instance.terminate(); worker.current = null; setPreparing(false); setError('The PDF worker stopped. Prepare it again; the original is unchanged.'); toast.error('PDF preparation stopped', { id: notice });
      };
      instance.postMessage({ originalBytes: bytes, report, pages: extracted.pdfPages, resolved, rendering, ...fonts }, [bytes, fonts.regularFont, fonts.boldFont]);
    } catch (cause) {
      if (token === generation.current) { setPreparing(false); const message = cause instanceof Error ? cause.message : 'The PDF could not be prepared.'; setError(message); toast.error('PDF not prepared', { id: notice, description: message }); }
      else toast.dismiss(notice);
    } finally { await close?.(); }
  };
  const download = () => { if (downloadable && !disabled) triggerBrowserDownload(downloadable.url, downloadable.fileName); };
  const downloadOriginal = () => {
    if (!original || disabled) return;
    originalUrl.current ??= URL.createObjectURL(original);
    triggerBrowserDownload(originalUrl.current, original.name);
  };
  const viewLabel = rendering ? 'View marked text pages' : 'View marked PDF';
  return <div className="space-y-3 border-t pt-4">
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={disabled} onClick={() => setOpen(true)} className="gap-2"><FileSearch size={16} />{viewLabel}</Button>
      <Button disabled={disabled || preparing} onClick={downloadable ? download : prepare} className="gap-2"><Download size={16} />{downloadable ? 'Download annotated PDF' : 'Prepare annotated PDF'}</Button>
      {downloadable && <Button variant="outline" disabled={disabled || preparing} onClick={prepare} className="gap-2"><FileSearch size={16} />Prepare another PDF</Button>}
      {original && <Button variant="outline" disabled={disabled} onClick={downloadOriginal} className="gap-2"><Download size={16} />Download original file</Button>}
      {preparing && <Button variant="outline" onClick={cancel}>Cancel preparation</Button>}</div>
    {preparing && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" />{stage}</p>}
    {error && <WorkspaceStatusNote tone="danger" title="PDF needs attention" description={error} />}
    {downloadable && <p className="text-xs leading-5 text-muted-foreground">Saved PDFs keep their original wording. Prepare another PDF to include current quotation and citation context notes; earlier retained copies are not replaced.</p>}
    {!disabled && !open && <WorkspaceActionDock title="Source comparison" description={rendering ? 'Text review rendering and annotated PDF' : 'Original-page review and annotated PDF'} primaryAction={{ label: downloadable ? 'Download annotated PDF' : preparing ? 'Preparing PDF...' : 'Prepare annotated PDF', icon: <Download size={16} />, onClick: downloadable ? download : prepare, disabled: preparing }}
      secondaryActions={[{ label: viewLabel, icon: <FileSearch size={16} />, onClick: () => setOpen(true) }, ...(downloadable ? [{ label: 'Prepare another PDF', icon: <FileSearch size={16} />, onClick: prepare, disabled: preparing }] : []), ...(original ? [{ label: 'Download original file', icon: <Download size={16} />, onClick: downloadOriginal }] : []), ...(preparing ? [{ label: 'Cancel preparation', onClick: cancel }] : [])]} />}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="flex h-[92dvh] w-[96vw] max-w-[1440px] flex-col overflow-hidden p-3 sm:p-5">
      <DialogTitle className="pr-8">{rendering ? 'Marked text review' : 'Marked original PDF'}</DialogTitle><DialogDescription className={rendering ? 'text-sm' : 'sr-only'}>{rendering ? 'Reflowed extracted text only. These are review pages, not original Word pagination; images and layout are not reproduced.' : 'Original PDF pages with supplied-source matches and supporting evidence.'}</DialogDescription>
      {open && <PdfViewer file={file} report={report} plan={plan} rendering={rendering} />}
    </DialogContent></Dialog>
  </div>;
}
