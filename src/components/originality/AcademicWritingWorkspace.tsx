import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Clipboard, Download, FileSearch, FolderOpen, Loader2, RotateCcw, Save, X } from 'lucide-react';
import { toast } from 'sonner';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import { DocumentUploadField, WorkspaceActionDock, WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/contexts/ProjectContext';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import { extractDocumentText, type ExtractedDocumentText } from '@/lib/documentTextExtraction';
import { ACADEMIC_WRITING_VERSION, renderAcceptedWriting, type AcademicWritingReview, type EditorialDecision, type WritingReviewContext } from '@/lib/academicWritingReview';
import { loadOriginalityReportFonts } from '@/lib/originalityReportFonts';
import { clearPreparedDownloads, sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import { isReviewToolHandoff, loadToolHandoff, saveToolHandoff, type ReviewToolHandoff } from '@/lib/toolHandoff';
import { captureProjectSection } from '@/lib/projectCorrection';
import { ProjectCorrectionReview } from '@/components/projects/ProjectCorrectionReview';
import { createAcademicWritingHistory, type EditorialHistoryItem } from '@/lib/academicWritingHistory';
import { createAcademicWritingExports, type EditorialExportInput } from '@/lib/academicWritingExports';
import type { EditorialPdfFormat, EditorialPdfManifest } from '@/lib/academicWritingExportVersion';
import { createAcademicWritingJobs, EDITORIAL_JOB_VERSION, type EditorialJobHeader, type EditorialJobInput } from '@/lib/academicWritingJobs';
import { isSupabaseConfigured } from '@/lib/runtimeConfig';
import { AcademicWritingReviewNotices } from './AcademicWritingReviewNotices';
import { writingSourceLabel } from '@/lib/writingSourceContext';

type Session = { review: AcademicWritingReview; decisions: EditorialDecision[]; rendered: Awaited<ReturnType<typeof renderAcceptedWriting>> };
type Tool = 'humanizer' | 'content-improvement';
type PreparedWritingPdf = { url: string; name: string; input: EditorialExportInput; retained: boolean };

export default function AcademicWritingWorkspace({ tool }: { tool: Tool }) {
  const { user } = useAuth(), ownerId = user?.id ?? 'guest';
  const historyOwner = user ? isSupabaseConfigured ? ownerId : `demo:${ownerId}` : null;
  const history = useMemo(() => createAcademicWritingHistory(), []);
  const exports = useMemo(() => createAcademicWritingExports(), []);
  const jobs = useMemo(() => createAcademicWritingJobs(), []);
  const [retainInput, setRetainInput] = useState(false), [jobItems, setJobItems] = useState<EditorialJobHeader[]>([]), [jobError, setJobError] = useState('');
  const [pendingJob, setPendingJob] = useState<EditorialJobHeader | null>(null), [recoveredCoverage, setRecoveredCoverage] = useState<string | null>(null);
  const [recoveredContext, setRecoveredContext] = useState<WritingReviewContext | null>(null);
  const [savingInput, setSavingInput] = useState(false);
  const activeJob = useRef<{ id: string; revision: number; attempt: string } | null>(null);
  const [exportStatus, setExportStatus] = useState(''), [checkingExport, setCheckingExport] = useState(false), [savingExport, setSavingExport] = useState(false);
  const [historyItems, setHistoryItems] = useState<EditorialHistoryItem[]>([]), [historyError, setHistoryError] = useState('');
  const [retained, setRetained] = useState<{ reviewId: string; head: string; count: number } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<EditorialHistoryItem | null>(null), [savingHistory, setSavingHistory] = useState(false);
  const location = useLocation(), navigate = useNavigate();
  const { readSavedProject } = useProjects();
  const projectReader = useRef(readSavedProject); projectReader.current = readSavedProject;
  const [text, setText] = useState(''), [fileName, setFileName] = useState('Pasted research text');
  const [extracted, setExtracted] = useState<ExtractedDocumentText | null>(null);
  const [handoff, setHandoff] = useState<ReviewToolHandoff | null>(null);
  const [referenceText, setReferenceText] = useState(''), [coverage, setCoverage] = useState<'partial' | 'complete'>('partial');
  const [session, setSession] = useState<Session | null>(null), [busy, setBusy] = useState(false), [stage, setStage] = useState(''), [error, setError] = useState('');
  const [issuePage, setIssuePage] = useState(0), [prepared, setPrepared] = useState<PreparedWritingPdf | null>(null);
  const [preparedText, setPreparedText] = useState<PreparedWritingPdf | null>(null);
  const generation = useRef(0), worker = useRef<Worker | null>(null), abort = useRef<AbortController | null>(null), lock = useRef(false);
  const urls = useRef<string[]>([]), notice = useRef<string | number>();
  const intentionalTransfer = useRef(false);
  const allDecisionsRetained = !!session && retained?.reviewId === session.review.id && retained.count === session.decisions.length && text === session.review.sourceText;
  useWritingNavigationGuard(Boolean(text.trim() || session) && !allDecisionsRetained, intentionalTransfer);
  useEffect(() => () => { generation.current++; worker.current?.terminate(); abort.current?.abort(); urls.current.forEach(url => URL.revokeObjectURL(url)); clearPreparedDownloads(); if (notice.current !== undefined) toast.dismiss(notice.current); }, []);
  useEffect(() => {
    let active = true;
    if (historyOwner) void history.list(historyOwner, tool).then(items => { if (active) setHistoryItems(items); }).catch(() => { if (active) setHistoryError('Device history is unavailable. You can still review and download your text.'); });
    return () => { active = false; };
  }, [history, historyOwner, tool]);
  useEffect(() => {
    let active = true;
    if (historyOwner) void jobs.list(historyOwner, tool).then(items => { if (active) setJobItems(items); }).catch(() => { if (active) setJobError('Retained review jobs are unavailable. Tab-only review is still available.'); });
    return () => { active = false; };
  }, [jobs, historyOwner, tool]);
  useEffect(() => {
    let active = true;
    setCheckingExport(false); setExportStatus('');
    if (!historyOwner || !session || !allDecisionsRetained) return;
    setCheckingExport(true);
    const formats: EditorialPdfFormat[] = ['review', 'accepted-text'];
    void Promise.allSettled(formats.map(format => exports.latest(historyOwner, tool, session.review.id, session.decisions, format))).then(results => {
      if (!active) return;
      results.forEach((result, index) => {
        if (result.status !== 'fulfilled' || !result.value) return;
        const saved = result.value, url = URL.createObjectURL(new Blob([saved.bytes], { type: 'application/pdf' })); urls.current.push(url);
        const set = formats[index] === 'review' ? setPrepared : setPreparedText;
        set({ url, name: saved.fileName, input: { bytes: saved.bytes, fileName: saved.fileName, manifest: saved.manifest }, retained: true });
      });
      setExportStatus(results.some(result => result.status === 'rejected')
        ? 'A retained PDF could not be verified. Other verified copies remain available; earlier files were not changed.'
        : results.some(result => result.status === 'fulfilled' && result.value) ? 'Prepared PDFs recovered from this device. Downloads reuse these exact files.' : '');
    })
      .finally(() => { if (active) setCheckingExport(false); });
    return () => { active = false; };
  }, [exports, historyOwner, tool, session, allDecisionsRetained]);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(location.search), projectId = params.get('project');
    if (projectId) {
      setBusy(true); setStage('Opening saved manuscript section'); lock.current = true;
      void (async () => {
        try {
          const project = await projectReader.current(projectId);
          if (!project) throw new Error('The saved project is unavailable in this account.');
          const source = await captureProjectSection(project, ownerId, params.get('section') || '', params.get('component') || '');
          if (active) { setText(source.text); setFileName(project.title); setHandoff({ ownerId, sourceTool: 'project-editor', selectedText: source.text, projectSection: source.source, fileName: project.title, section: `${source.source.section} / ${source.source.component}` }); }
        } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : 'The saved section could not be opened.'); }
        finally { if (active) { lock.current = false; setBusy(false); } }
      })();
    } else {
      const incoming = isReviewToolHandoff(location.state) && location.state.ownerId === ownerId ? location.state : loadToolHandoff(ownerId);
      if (incoming) { setText(incoming.selectedText); setFileName(incoming.fileName || 'Selected research text'); setHandoff(incoming); }
    }
    return () => { active = false; };
  }, [ownerId, location.search, location.state]);
  const forgetExports = () => { clearPreparedDownloads(); urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current = []; setPrepared(null); setPreparedText(null); setExportStatus(''); };
  const invalidate = () => { generation.current++; worker.current?.terminate(); abort.current?.abort(); setSession(null); setRetained(null); setPendingRestore(null); setPendingJob(null); setRecoveredCoverage(null); setRecoveredContext(null); forgetExports(); setError(''); setIssuePage(0); };
  const changeText = (value: string) => { invalidate(); setText(value); setExtracted(null); setHandoff(null); setFileName('Edited research text'); };
  const refreshJobs = async () => { if (historyOwner) setJobItems(await jobs.list(historyOwner, tool)); };
  const currentReviewContext = () => recoveredContext ?? { ...(handoff?.section ? { section: handoff.section } : {}), ...(referenceText.trim() ? { referenceText, referenceCoverage: coverage } : {}), ...(handoff?.sourceMatch ? { sourceMatch: handoff.sourceMatch } : {}) };
  const currentJobInput = (): EditorialJobInput => ({ version: EDITORIAL_JOB_VERSION, engineVersion: ACADEMIC_WRITING_VERSION, text, context: currentReviewContext(), fileName,
    coverageNote: extracted?.coverage ? `Readable PDF text: ${extracted.coverage.textPages} of ${extracted.coverage.totalPages} pages. OCR has not been run; image-only content is not checked.` : recoveredCoverage });
  const retainForLater = async () => {
    if (!historyOwner || lock.current || !text.trim()) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setSavingInput(true); setStage('Retaining readable input without starting a review'); setJobError('');
    try {
      await jobs.create(historyOwner, tool, currentJobInput());
      if (token !== generation.current) return;
      setRetainInput(true); await refreshJobs();
      if (token === generation.current) toast.success('Input retained for later', { description: 'No review was started and no project was changed. Reopen it from Recover a retained review.' });
    } catch (cause) { if (token === generation.current) setJobError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The input was not retained. Current text is still available.'); }
    finally { if (token === generation.current) { lock.current = false; setBusy(false); setSavingInput(false); } }
  };
  const stop = () => {
    generation.current++; worker.current?.terminate(); worker.current = null; abort.current?.abort(); lock.current = false; setBusy(false);
    const current = activeJob.current; activeJob.current = null;
    if (current && historyOwner) void jobs.stop(historyOwner, tool, current.id, current.revision, current.attempt, 'cancelled', 'Cancelled from this tab. Retained input is available for an explicit retry.')
      .catch(() => setJobError('The cancel status could not be retained. The input is still available; an unfinished attempt may need its recovery window to expire.'))
      .then(refreshJobs).catch(() => setJobError('The recovery list could not refresh. Reopen this page to check the retained job.'));
    if (notice.current !== undefined) toast.dismiss(notice.current); toast.info('Operation cancelled. Your original text is unchanged.');
  };
  const fail = (cause: unknown, token: number) => {
    if (generation.current !== token) return;
    worker.current?.terminate(); worker.current = null; lock.current = false; setBusy(false);
    const message = cause instanceof Error ? cause.message : 'The operation stopped. Your text has been kept.';
    setError(message); toast.error('Writing review needs attention', { id: notice.current, description: message });
    const current = activeJob.current; activeJob.current = null;
    if (current && historyOwner) void jobs.stop(historyOwner, tool, current.id, current.revision, current.attempt, 'failed', message)
      .catch(() => { /* The worker may already have saved failure or a newer attempt may exist. */ }).then(refreshJobs)
      .catch(() => setJobError('The recovery list could not refresh. Reopen this page to check the retained job.'));
  };
  const run = async (decision?: { id: string; choice: EditorialDecision['choice'] }) => {
    if (lock.current || !text.trim()) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setError(''); setStage(decision ? 'Checking the exact edit and decision sequence' : 'Reviewing the supplied text');
    notice.current = toast.loading(decision ? 'Checking wording decision' : 'Reviewing writing');
    try {
      const context = currentReviewContext();
      let retainedJob: Awaited<ReturnType<typeof jobs.create>> | null = null;
      if (!decision && retainInput) {
        if (!historyOwner) throw new Error('Sign in before retaining a review on this device, or turn off retention.');
        setStage('Retaining the exact text and reference context before review');
        retainedJob = await jobs.create(historyOwner, tool, currentJobInput());
        if (token !== generation.current) return;
        await refreshJobs(); if (token !== generation.current) return;
        if (retainedJob.review) {
          lock.current = false; setBusy(false); await restoreJob(retainedJob); toast.dismiss(notice.current); return;
        }
        setStage('Reviewing the retained text in a background worker');
      }
      const instance = new Worker(new URL('../../workers/academicWritingReview.worker.ts', import.meta.url), { type: 'module' }); worker.current = instance;
      instance.onerror = () => fail(new Error('The writing review worker stopped. Retry; the original is unchanged.'), token);
      instance.onmessage = (event: MessageEvent<Session & { error?: string; kind?: string; id?: string; revision?: number; attempt?: string; retentionError?: string }>) => {
        if (token !== generation.current || worker.current !== instance) return;
        if (event.data.kind === 'retained-start') {
          activeJob.current = { id: event.data.id!, revision: event.data.revision!, attempt: event.data.attempt! };
          void refreshJobs().catch(() => { /* The active attempt remains protected even if listing fails. */ }); return;
        }
        if (event.data.error) { fail(new Error(event.data.error), token); return; }
        instance.terminate(); worker.current = null; activeJob.current = null; lock.current = false; setBusy(false); setSession(event.data); forgetExports();
        if (retainedJob) { setJobError(event.data.retentionError || ''); void refreshJobs().catch(() => setJobError('The review finished, but its recovery list could not refresh. Save or download this review from the current tab.')); }
        if (!decision) { setIssuePage(0); setRetained(null); }
        toast.success(decision ? 'Decision recorded in this review' : 'Editorial suggestions ready', { id: notice.current, description: 'Only accepted edits change the preview. No manuscript has been saved.' });
      };
      instance.postMessage(decision && session ? { kind: 'decision', review: session.review, decisions: session.decisions, issueId: decision.id, choice: decision.choice, text }
        : retainedJob ? { kind: 'retained-review', ownerId: historyOwner, tool, id: retainedJob.id, revision: retainedJob.revision }
          : { kind: 'review', text, context });
    } catch (cause) { fail(cause, token); }
  };
  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget, file = input.files?.[0]; if (!file || lock.current) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setStage('Reading the uploaded document'); setError(''); notice.current = toast.loading('Opening research text');
    try {
      const data = await extractDocumentText(file);
      if (token !== generation.current) return;
      setText(data.text); setFileName(file.name); setExtracted(data); setHandoff(null); setSession(null); setRetained(null); setPendingRestore(null); forgetExports();
      setPendingJob(null); setRecoveredCoverage(null); setRecoveredContext(null);
      toast.success('Document text opened', { id: notice.current, description: 'The original file is unchanged. Images are not reviewed.' });
    } catch (cause) { fail(cause, token); }
    finally { input.value = ''; if (token === generation.current) { lock.current = false; setBusy(false); } }
  };
  const downloadText = () => {
    if (!session) return;
    const url = URL.createObjectURL(new Blob([session.rendered.text], { type: 'text/plain;charset=utf-8' })); urls.current.push(url);
    triggerBrowserDownload(url, `${sanitizeFileName(fileName.replace(/\.[^.]+$/, ''))}-accepted-edits.txt`);
  };
  const preparePdf = async (format: EditorialPdfFormat = 'review') => {
    if (!session || lock.current) return;
    const token = ++generation.current, controller = new AbortController(); abort.current = controller;
    const label = format === 'accepted-text' ? 'Accepted-text PDF' : 'Writing review PDF';
    lock.current = true; setBusy(true); setError(''); setStage(`Preparing ${label.toLowerCase()}`); notice.current = toast.loading(`Preparing ${label.toLowerCase()}`);
    try {
      const fonts = await loadOriginalityReportFonts(controller.signal); if (token !== generation.current) return;
      const instance = new Worker(new URL('../../workers/academicWritingPdf.worker.ts', import.meta.url), { type: 'module' }); worker.current = instance;
      instance.onerror = () => fail(new Error('The writing report worker stopped.'), token);
      instance.onmessage = (event: MessageEvent<{ bytes?: ArrayBuffer; manifest?: EditorialPdfManifest; error?: string }>) => {
        if (token !== generation.current || worker.current !== instance) return;
        if (!event.data.bytes || !event.data.manifest) { fail(new Error(event.data.error || 'The writing report could not be prepared.'), token); return; }
        instance.terminate(); worker.current = null; lock.current = false; setBusy(false);
        const url = URL.createObjectURL(new Blob([event.data.bytes], { type: 'application/pdf' })); urls.current.push(url);
        const name = `${sanitizeFileName(fileName.replace(/\.[^.]+$/, ''))}-${format === 'accepted-text' ? 'accepted-text' : 'writing-review'}.pdf`;
        const set = format === 'accepted-text' ? setPreparedText : setPrepared;
        set({ url, name, input: { bytes: event.data.bytes, fileName: name, manifest: event.data.manifest }, retained: false }); toast.success(`${label} ready`, { id: notice.current });
      };
      instance.postMessage({ review: session.review, decisions: session.decisions, fileName, format, ...fonts }, [fonts.regularFont, fonts.boldFont]);
    } catch (cause) { fail(cause, token); }
  };
  const retainPdf = async (format: EditorialPdfFormat = 'review') => {
    const selected = format === 'accepted-text' ? preparedText : prepared;
    if (!selected || !session || !historyOwner || !allDecisionsRetained || lock.current || selected.retained) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setSavingExport(true); setStage('Retaining and verifying the exact prepared PDF'); setExportStatus('');
    try {
      await exports.save(historyOwner, tool, session.review.id, session.decisions, selected.input);
      if (token !== generation.current) return;
      const set = format === 'accepted-text' ? setPreparedText : setPrepared;
      set({ ...selected, retained: true }); setExportStatus('Prepared PDF retained on this device. Download does not prepare the report again.');
      toast.success('Prepared PDF saved on this device', { description: 'Earlier copies and review decisions are unchanged. This is not a cloud backup.' });
    } catch (cause) {
      if (token === generation.current) { setExportStatus(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The PDF was not retained. Download it from this tab; earlier copies are unchanged.'); toast.error('Report not retained', { description: 'The prepared PDF is still available to download.' }); }
    } finally { if (token === generation.current) { lock.current = false; setBusy(false); setSavingExport(false); } }
  };
  const copy = async () => { if (!session) return; try { await navigator.clipboard.writeText(session.rendered.text); toast.success('Text with accepted edits copied'); } catch { toast.error('Copy unavailable. Use Download text instead.'); } };
  const saveHistory = async () => {
    if (!session || !historyOwner || lock.current) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setSavingHistory(true); setStage('Saving and verifying device history'); setHistoryError('');
    try {
      const saved = await history.save(historyOwner, tool, { review: session.review, decisions: session.decisions, fileName }, retained?.reviewId === session.review.id ? retained.head : undefined);
      const items = await history.list(historyOwner, tool);
      if (token !== generation.current) return;
      setRetained({ reviewId: saved.reviewId, head: saved.head, count: saved.count });
      setHistoryItems(items);
      toast.success('Review saved on this device', { description: 'No project was changed. This is not a cloud backup.' });
    } catch (cause) {
      if (token === generation.current) {
        setHistoryError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'History was not saved. Download the current review instead.');
        try { const items = await history.list(historyOwner, tool); if (token === generation.current) setHistoryItems(items); } catch { /* The current review stays available for download. */ }
      }
    }
    finally { if (token === generation.current) { lock.current = false; setBusy(false); setSavingHistory(false); } }
  };
  const restoreHistory = async (item: EditorialHistoryItem) => {
    if (!historyOwner || lock.current) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setStage('Checking retained review and decisions'); setHistoryError('');
    try {
      const saved = await history.get(historyOwner, tool, item.reviewId);
      if (token !== generation.current) return;
      if (!saved) throw new Error('This device no longer has that review. Nothing was replaced.');
      forgetExports(); setText(saved.review.sourceText); setFileName(saved.fileName); setExtracted(null); setHandoff(null); setRecoveredCoverage(null); setPendingJob(null); setRecoveredContext(saved.review.context);
      setReferenceText(saved.review.context.referenceText || ''); setCoverage(saved.review.context.referenceCoverage === 'complete' ? 'complete' : 'partial');
      setSession({ review: saved.review, decisions: saved.decisions, rendered: saved.rendered }); setIssuePage(0); setPendingRestore(null); setError('');
      setRetained({ reviewId: saved.reviewId, head: saved.head, count: saved.count });
      toast.success('Saved review reopened', { description: 'Original text and decisions restored. No project was opened or changed.' });
    } catch (cause) { if (token === generation.current) setHistoryError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The saved review could not be verified. Current writing is unchanged.'); }
    finally { if (token === generation.current) { lock.current = false; setBusy(false); } }
  };
  const restoreJob = async (item: Pick<EditorialJobHeader, 'id'>) => {
    if (!historyOwner || lock.current) return;
    const token = ++generation.current; lock.current = true; setBusy(true); setStage('Verifying retained review input and saved result'); setJobError('');
    try {
      const job = await jobs.get(historyOwner, tool, item.id);
      if (!job) throw new Error('This device no longer has that review job. Current text is unchanged.');
      const saved = job.review ? await history.get(historyOwner, tool, job.review.id) : null;
      const rendered = job.review ? saved?.rendered ?? await renderAcceptedWriting(job.review, []) : null;
      if (token !== generation.current) return;
      forgetExports(); setText(job.input.text); setFileName(saved?.fileName ?? job.input.fileName); setExtracted(null); setHandoff(null); setRecoveredCoverage(job.input.coverageNote);
      setRecoveredContext(job.input.context);
      setReferenceText(job.input.context.referenceText || ''); setCoverage(job.input.context.referenceCoverage === 'complete' ? 'complete' : 'partial');
      setSession(job.review && rendered ? { review: saved?.review ?? job.review, decisions: saved?.decisions ?? [], rendered } : null);
      setRetained(saved ? { reviewId: saved.reviewId, head: saved.head, count: saved.count } : null);
      setRetainInput(true); setPendingJob(null); setPendingRestore(null); setIssuePage(0); setError('');
      toast.success(job.review ? 'Retained result reopened' : 'Retained input reopened', { description: job.review ? 'No new review ran. Saved decisions, if present, were reopened too.' : 'Choose Review suggestions to retry. An active recovery window is respected.' });
    } catch (cause) { if (token === generation.current) setJobError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The retained input could not be verified. Current writing is unchanged.'); }
    finally { if (token === generation.current) { lock.current = false; setBusy(false); } }
  };
  const originality = () => {
    if (!session) return;
    const outgoing: ReviewToolHandoff = { ownerId, sourceTool: tool, selectedText: session.rendered.text, fileName, section: handoff?.section, documentType: handoff?.documentType, issueLabel: 'Text with accepted editorial edits' };
    if (!isReviewToolHandoff(outgoing)) { setError('This text exceeds the cross-tool transfer limit. Download it and review a chapter separately.'); return; }
    saveToolHandoff(outgoing, ownerId); intentionalTransfer.current = true;
    try { navigate('/plagiarism-checker', { state: outgoing }); } catch { intentionalTransfer.current = false; setError('The source-use page could not open. Your reviewed text is still here.'); }
  };
  const latest = new Map(session?.decisions.map(decision => [decision.issueId, decision.choice]) ?? []);
  const title = tool === 'humanizer' ? 'Polish wording' : 'Improve my writing';
  return <DashboardLayout><WorkspacePage width="wide" dockPadding={session ? 'expanded' : 'none'}><WorkspacePageHeader eyebrow="Academic writing review" title={title} description="Review editorial suggestions and keep control of the wording." actions={<Button asChild variant="outline"><Link to="/review-history">Earlier saved reviews</Link></Button>} />
    <div className="my-5"><WorkspaceStatusNote title="Local editorial review" tone="info" description="No authorship score, internet search or AI generation is run. Choose Save review on this device to retain the original and decisions. Device history is not a cloud backup and may be removed by clearing browser data; download a copy too. Avoid saving private work on shared devices." /></div>
    {(session?.review.context.sourceMatch || recoveredContext?.sourceMatch || handoff?.sourceTool === 'plagiarism-checker') && <div className="mb-5"><WorkspaceStatusNote title="Selected passage only" tone="info" description={(() => {
      const source = session?.review.context.sourceMatch ?? recoveredContext?.sourceMatch ?? handoff?.sourceMatch;
      const pageNumber = source ? source.pageNumber : handoff?.pageNumber;
      return <><p>{source ? writingSourceLabel(source) : handoff?.issueLabel || 'A passage was opened from source-use review.'}</p>{pageNumber != null && <p>Original PDF page {pageNumber}.</p>}<p>This is not the full document or a new originality check. Review source attribution separately; accepting wording edits does not clear a source match.</p></>;
    })()} /></div>}
    <section aria-label="Device review history" className="mb-6 space-y-3 border-y py-4"><h2 className="text-sm font-semibold">Saved on this device</h2>
      {historyError && <p role="alert" className="text-sm text-destructive">{historyError}</p>}
      {!historyItems.length && <p className="text-sm text-muted-foreground">No reviews retained here for this account and tool.</p>}
      {!!historyItems.length && <ul className="divide-y">{historyItems.map(item => <li key={item.reviewId} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words text-sm font-medium">{item.fileName}</p><p className="text-xs text-muted-foreground">{item.count} saved decisions / {new Date(item.updatedAt).toLocaleString()}</p></div><Button variant="outline" size="sm" className="gap-2" disabled={busy} onClick={() => { if (text.trim() || session) setPendingRestore(item); else void restoreHistory(item); }}><FolderOpen size={15} />Open saved review</Button></li>)}</ul>}
      {pendingRestore && <div className="space-y-3 border-l-2 border-amber-600 pl-3" role="group" aria-label="Confirm review restore"><p className="text-sm">Replace this tab’s current text and preview with the retained review “{pendingRestore.fileName}”? Unsaved decisions in this tab will be lost. No manuscript or saved history is replaced.</p><div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void restoreHistory(pendingRestore)}>Reopen retained review</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setPendingRestore(null)}>Keep current review</Button></div></div>}
    </section>
    {!!jobItems.length && <section aria-label="Retained writing jobs" className="mb-6 space-y-3 border-b pb-4"><h2 className="text-sm font-semibold">Recover a retained review</h2>
      <ul className="divide-y">{jobItems.map(item => <li key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words text-sm font-medium">{item.fileName}</p><p className="text-xs text-muted-foreground">{item.state === 'completed' ? 'Initial result retained' : item.state === 'running' ? `Started; recovery window ends ${new Date(item.leaseUntil!).toLocaleTimeString()}` : item.state === 'queued' ? 'Input retained; review not started' : item.state === 'cancelled' ? 'Cancelled; input retained' : 'Stopped; input retained'} / {new Date(item.updatedAt).toLocaleString()}</p></div><Button variant="outline" size="sm" disabled={busy} className="gap-2" onClick={() => setPendingJob(item)}><FolderOpen size={15} />Open retained job</Button></li>)}</ul>
      {pendingJob && <div role="group" aria-label="Confirm retained job restore" className="space-y-3 border-l-2 border-amber-600 pl-3"><p className="text-sm">Open retained input/result for “{pendingJob.fileName}” instead of the current text? Unsaved tab decisions will be lost. Saved reviews and projects are not changed.</p><div className="flex flex-wrap gap-2"><Button disabled={busy} size="sm" onClick={() => void restoreJob(pendingJob)}>Reopen retained job</Button><Button disabled={busy} size="sm" variant="outline" onClick={() => setPendingJob(null)}>Keep current writing</Button></div></div>}
    </section>}
    {jobError && <p role="alert" className="mb-4 text-sm text-destructive">{jobError}</p>}
    {error && <WorkspaceStatusNote title="Review needs attention" tone="warning" description={error} />}
    <section aria-label="Document input" className="mb-5 min-w-0 space-y-2">
      <DocumentUploadField id="editorial-document-upload" label="Research document" prompt={fileName === 'Pasted research text' ? 'Upload PDF, DOCX or TXT' : fileName} description="Readable text only; document layout and images are not reproduced." accept=".pdf,.docx,.txt" disabled={busy} onChange={upload} />
      {extracted?.coverage && <p className="text-sm text-muted-foreground">Readable PDF text: {extracted.coverage.textPages} of {extracted.coverage.totalPages} pages. OCR has not been run; image-only content is not checked.</p>}
      {recoveredCoverage && <p className="text-sm text-muted-foreground">{recoveredCoverage}</p>}
    </section>
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2" data-writing-comparison>
      <section className="min-w-0 space-y-3" aria-label="Original writing"><h2 className="text-lg font-semibold">Original text</h2>
        <div className="grid gap-2"><Label htmlFor="editorial-original-text">Text to review</Label><Textarea id="editorial-original-text" className="h-[360px] min-h-[360px] leading-7 sm:h-[420px]" value={text} disabled={busy} maxLength={2_000_000} onChange={event => changeText(event.target.value)} /></div>
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Original text actions"><Button onClick={() => void run()} disabled={busy || !text.trim()} className="w-full gap-2"><FileSearch size={16} />Review suggestions</Button><Button variant="outline" className="w-full gap-2" disabled={busy || !historyOwner || !text.trim()} onClick={() => void retainForLater()}><Save size={16} />Retain input for later</Button>{busy && !savingHistory && !savingExport && !savingInput && <Button variant="outline" onClick={stop}>Cancel operation</Button>}</div>
      </section>
      <section className="min-w-0 space-y-3" aria-label="Accepted-edits preview"><h2 className="text-lg font-semibold">Text with accepted edits</h2>
        <div className="grid gap-2"><Label htmlFor="editorial-preview">Accepted-edits preview</Label><Textarea id="editorial-preview" className="h-[360px] min-h-[360px] leading-7 sm:h-[420px]" value={session?.rendered.text ?? ''} readOnly placeholder="Accepted edits will appear here." /></div>
        {session && <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Accepted text actions"><Button variant="outline" onClick={() => void copy()} disabled={busy} className="w-full gap-2"><Clipboard size={16} />Copy text</Button><Button variant="outline" onClick={downloadText} disabled={busy} className="w-full gap-2"><Download size={16} />Download text</Button><Button variant="outline" onClick={preparedText ? () => triggerBrowserDownload(preparedText.url, preparedText.name) : () => void preparePdf('accepted-text')} disabled={busy || checkingExport} className="w-full gap-2"><Download size={16} />{preparedText ? 'Download accepted-text PDF' : 'Prepare accepted-text PDF'}</Button><Button variant="outline" onClick={prepared ? () => triggerBrowserDownload(prepared.url, prepared.name) : () => void preparePdf()} disabled={busy || checkingExport} className="w-full gap-2"><Download size={16} />{prepared ? 'Download review PDF' : 'Prepare review PDF'}</Button></div>}
        <p className="text-sm text-muted-foreground">Unaccepted wording stays original. Evidence issues need your review.</p>
        {session && <p className="text-sm text-muted-foreground">Accepted-text PDF contains this preview only, without a cover. Review PDF includes the original, suggestions and decisions. Neither is the full proposal or report.</p>}
        {session && <div className="space-y-2 text-sm text-muted-foreground" aria-label="Prepared writing report storage">
          {checkingExport && <p role="status">Checking for a retained prepared PDF...</p>}
          {exportStatus && <p role="status">{exportStatus}</p>}
          {prepared && !prepared.retained && <><p>Retain this exact PDF on this device for downloads after reloading. Nothing is uploaded. Save the review and its current decisions first.</p><Button variant="outline" className="gap-2" disabled={busy || checkingExport || !allDecisionsRetained} onClick={() => void retainPdf()}><Save size={16} />Retain prepared PDF on this device</Button></>}
          {preparedText && !preparedText.retained && <><p>The accepted-text PDF is ready in this tab. Save this review and its decisions before retaining this exact file for later.</p><Button variant="outline" className="gap-2" disabled={busy || checkingExport || !allDecisionsRetained} onClick={() => void retainPdf('accepted-text')}><Save size={16} />Retain accepted-text PDF on this device</Button></>}
        </div>}
      </section>
    </div>
    <section aria-label="Writing review context" className="mt-5 space-y-4 border-y py-4">
      <details><summary className="cursor-pointer text-sm font-medium">Reference-list context</summary><div className="mt-3 space-y-2">
        <Label htmlFor="editorial-references">Readable references</Label><Textarea id="editorial-references" value={referenceText} disabled={busy} maxLength={500_000} onChange={event => { invalidate(); setReferenceText(event.target.value); }} />
        <Label htmlFor="editorial-reference-coverage">Reference-list coverage</Label><select id="editorial-reference-coverage" className="h-11 w-full rounded-md border bg-background px-2 text-sm" disabled={busy} value={coverage} onChange={event => { invalidate(); setCoverage(event.target.value as 'partial' | 'complete'); }}><option value="partial">Fragment or uncertain coverage</option><option value="complete">Complete readable list supplied</option></select>
      </div></details>
      <div className="flex items-start gap-2"><Checkbox id="retain-writing-input" checked={retainInput} disabled={busy || !historyOwner} onCheckedChange={value => setRetainInput(value === true)} /><Label htmlFor="retain-writing-input" className="text-sm font-normal leading-6">Retain this review's readable text, reference context, filename, coverage notice and initial result on this device for recovery. Nothing is uploaded; original files and images are not retained here. Save decisions separately below. Avoid shared devices.</Label></div>
    </section>
    {busy && <p role="status" className="my-4 flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={16} />{stage}</p>}
    {session && <section aria-label="Editorial suggestions" className="mt-6 space-y-4 border-t pt-5"><h2 className="text-lg font-semibold">Review decisions</h2>
      <AcademicWritingReviewNotices review={session.review} />
      <p role="status" className="text-sm tabular-nums">{session.rendered.accepted.length} accepted {session.rendered.accepted.length === 1 ? 'edit' : 'edits'} / {session.rendered.rejected.length} original kept / {session.rendered.pending.length} pending review</p>
      <div className="flex flex-wrap items-center gap-3"><Button variant="outline" className="gap-2" disabled={busy || !historyOwner || (retained?.reviewId === session.review.id && retained.count === session.decisions.length)} onClick={() => void saveHistory()}><Save size={16} />Save review on this device</Button><p role="status" className="text-sm text-muted-foreground">{retained?.reviewId === session.review.id && retained.count === session.decisions.length ? 'This review and all current decisions are retained on this device.' : 'Current review or newer decisions have not been saved on this device.'}</p></div>
      {!session.review.issues.length && <p className="text-sm">No supported editorial issues were identified. Your text is unchanged; this does not certify its quality, originality or evidence.</p>}
      <ol className="divide-y border-y" start={issuePage * 20 + 1}>{session.review.issues.slice(issuePage * 20, (issuePage + 1) * 20).map(issue => <li key={issue.id} className="space-y-3 py-4">
        <div className="flex flex-wrap justify-between gap-2"><h3 className="text-sm font-semibold">{issue.title}</h3><span className="text-xs text-muted-foreground">{issue.category} / {latest.get(issue.id) === 'accepted' ? 'Edit accepted' : latest.get(issue.id) === 'rejected' ? 'Original kept' : 'Pending review'}</span></div>
        <p className="whitespace-pre-wrap break-words border-l-2 border-muted-foreground/40 pl-3 text-sm leading-6">{issue.before}</p>
        {issue.replacement !== null && <p className="whitespace-pre-wrap break-words border-l-2 border-emerald-600 pl-3 text-sm leading-6">{issue.replacement}</p>}
        <p className="text-sm text-muted-foreground">{issue.reason}</p>
        <div className="flex flex-wrap gap-2">{issue.replacement !== null && <Button size="sm" disabled={busy || latest.get(issue.id) === 'accepted'} onClick={() => void run({ id: issue.id, choice: 'accepted' })} className="gap-2"><Check size={15} />Accept edit</Button>}
          <Button size="sm" variant="outline" disabled={busy || latest.get(issue.id) === 'rejected'} onClick={() => void run({ id: issue.id, choice: 'rejected' })} className="gap-2"><X size={15} />Keep original</Button>
          {latest.get(issue.id) && latest.get(issue.id) !== 'pending' && <Button size="icon" variant="ghost" title="Undo decision" aria-label={`Undo decision for ${issue.before}`} disabled={busy} onClick={() => void run({ id: issue.id, choice: 'pending' })}><RotateCcw size={15} /></Button>}
        </div>
      </li>)}</ol>
      {session.review.issues.length > 20 && <div className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={issuePage === 0} onClick={() => setIssuePage(page => page - 1)}>Previous issues</Button><span className="text-sm">{issuePage * 20 + 1}-{Math.min((issuePage + 1) * 20, session.review.issues.length)} of {session.review.issues.length}</span><Button variant="outline" disabled={(issuePage + 1) * 20 >= session.review.issues.length} onClick={() => setIssuePage(page => page + 1)}>Next issues</Button></div>}
      <details className="text-sm"><summary className="cursor-pointer font-medium">Review scope and decision sequence</summary><div className="mt-3 space-y-2">{session.review.warnings.map(warning => <p key={warning}>{warning}</p>)}<p>Method: {session.review.version}</p>{session.decisions.map(decision => <p key={decision.sequence}>{decision.sequence}. {decision.issueId}: {decision.choice}</p>)}</div></details>
      {handoff?.projectSection && handoff.selectedText === session.review.sourceText && <ProjectCorrectionReview source={handoff.projectSection} originalText={session.review.sourceText} improvedText={session.rendered.text} disabled={busy} />}
      <WorkspaceActionDock title="Writing review" description="Selected text only; not the full manuscript" primaryAction={{ label: preparedText ? 'Download accepted-text PDF' : 'Prepare accepted-text PDF', icon: <Download size={16} />, onClick: preparedText ? () => triggerBrowserDownload(preparedText.url, preparedText.name) : () => void preparePdf('accepted-text'), disabled: busy || checkingExport }} secondaryActions={[{ label: 'Download text', icon: <Download size={16} />, onClick: downloadText, disabled: busy }, { label: prepared ? 'Download review PDF' : 'Prepare review PDF', icon: <Download size={16} />, onClick: prepared ? () => triggerBrowserDownload(prepared.url, prepared.name) : () => void preparePdf(), disabled: busy || checkingExport }, { label: 'Check source use', icon: <FileSearch size={16} />, onClick: originality, disabled: busy }]} />
    </section>}
  </WorkspacePage></DashboardLayout>;
}
