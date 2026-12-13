import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, FileSearch, FolderOpen, Loader2, Plus, SquarePen, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DocumentUploadField, WorkspaceSectionHeader, WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import { extractDocumentText, type ExtractedDocumentText } from '@/lib/documentTextExtraction';
import { comparisonDocument, ORIGINALITY_COMPARISON_VERSION, STANDARD_PHRASE_VERSION, type ComparisonDocument, type SuppliedSourceReport } from '@/lib/originalityComparison';
import { createSourceComparisonJobs, sourceJobOriginal, SOURCE_JOB_VERSION, type SourceComparisonJob, type SourceJobHeader, type SourceJobInput } from '@/lib/sourceComparisonJobs';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/lib/runtimeConfig';
import { useSourceExportRecovery } from '@/hooks/useSourceExportRecovery';
import { defaultComparisonPolicy, exclusionReasonLabel, type ComparisonScoringPolicy } from '@/lib/originalityScoringPolicy';
import { OriginalityPdfReview } from './OriginalityPdfReview';
import { OriginalityTextReview } from './OriginalityTextReview';
import { MATCH_EVIDENCE_NOTICE } from '@/lib/originalityMatchEvidence';
import { MatchContextEvidence } from './MatchContextEvidence';
import { useMatchContextEvidence } from '@/hooks/useMatchContextEvidence';
import { NEAR_MATCH_VERSION } from '@/lib/originalityNearMatching';
import { prepareRetainedSourceSelection } from '@/lib/sourceComparisonSelection';
import { PDF_FLOW_NOTICE, PDF_FLOW_VERSION } from '@/lib/pdfReadingFlow';
import { sourceMatchWritingHandoff } from '@/lib/sourceMatchWritingHandoff';

type Props = { text: string; fileName: string; extracted: ExtractedDocumentText | null; originalFile: File | null; disabled: boolean;
  onRestore(input: { text: string; fileName: string; extracted: ExtractedDocumentText | null; originalFile: File | null }): void };

export function SourceComparisonPanel({ text, fileName, extracted, originalFile, disabled, onRestore }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth(), ownerId = user ? isSupabaseConfigured ? user.id : `demo:${user.id}` : null;
  const jobs = useMemo(() => createSourceComparisonJobs(), []);
  const [sources, setSources] = useState<ComparisonDocument[]>([]);
  const [sourceFiles, setSourceFiles] = useState<Record<string, File>>({});
  const [retain, setRetain] = useState(false), [retainedJobs, setRetainedJobs] = useState<SourceJobHeader[]>([]);
  const [pendingRestore, setPendingRestore] = useState<SourceJobHeader | null>(null), [retainedId, setRetainedId] = useState<string | null>(null);
  const [comparisonStage, setComparisonStage] = useState('Verifying matching passages');
  const exportRecovery = useSourceExportRecovery(ownerId, retainedId);
  const retention = exportRecovery.recovery ? { ...exportRecovery.recovery, save: retain ? exportRecovery.recovery.save : undefined } : undefined;
  const runningJob = useRef<{ id: string; revision: number; attempt: string } | null>(null);
  const restoring = useRef<{ text: string; fileName: string; extracted: ExtractedDocumentText | null } | null>(null);
  const [report, setReport] = useState<SuppliedSourceReport | null>(null);
  const [opening, setOpening] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState('');
  const [minimum, setMinimum] = useState(8);
  const [excludeStandard, setExcludeStandard] = useState(true);
  const [nearMatching, setNearMatching] = useState(false);
  const [policy, setPolicy] = useState<ComparisonScoringPolicy | null>(defaultComparisonPolicy);
  const [exclusionPage, setExclusionPage] = useState(0);
  const [page, setPage] = useState(0);
  const [pendingWritingMatch, setPendingWritingMatch] = useState<number | null>(null);
  const contextIds = useMemo(() => report?.matches.slice(page * 20, (page + 1) * 20).map(match => match.id) ?? [], [report, page]);
  const contextReview = useMatchContextEvidence(report, contextIds);
  const [sourceName, setSourceName] = useState('');
  const [sourceText, setSourceText] = useState('');
  const generation = useRef(0);
  const alive = useRef(true);
  const worker = useRef<Worker | null>(null);
  const sourceRead = useRef<AbortController | null>(null);
  const [sourceReadStage, setSourceReadStage] = useState('Reading source');
  const busy = disabled || opening || comparing;
  const changePolicy = (change: (current: ComparisonScoringPolicy) => ComparisonScoringPolicy) => {
    setPolicy(current => change(current ?? defaultComparisonPolicy())); setReport(null); setRetainedId(null); setExclusionPage(0);
  };
  const comparisonOptions = (): SourceJobInput['options'] => ({ minimumMatchWords: minimum, excludeStandardPhrases: excludeStandard, pdfFlowVersion: PDF_FLOW_VERSION, ...(policy ? { policy } : {}), ...(nearMatching ? { nearMatchVersion: NEAR_MATCH_VERSION } : {}) });
  const refreshJobs = async () => { const token = generation.current; if (ownerId) { const items = await jobs.list(ownerId); if (alive.current && token === generation.current) setRetainedJobs(items); } };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // Invalidate the latest operation, not the operation captured at mounting.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++; worker.current?.terminate(); worker.current = null;
      sourceRead.current?.abort(); sourceRead.current = null;
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (ownerId) void jobs.list(ownerId).then(items => { if (active) setRetainedJobs(items); }).catch(() => { if (active) setError('Device comparison history is unavailable. Tab-only comparison is still available.'); });
    return () => { active = false; };
  }, [jobs, ownerId]);

  useEffect(() => {
    const restored = restoring.current; restoring.current = null;
    if (restored && restored.text === text && restored.fileName === fileName && restored.extracted === extracted) return;
    generation.current++;
    sourceRead.current?.abort(); sourceRead.current = null;
    worker.current?.terminate();
    worker.current = null;
    setReport(null);
    setError('');
    setOpening(false);
    setComparing(false);
    setRetainedId(null); runningJob.current = null;
  }, [text, fileName, extracted, ownerId]);

  useEffect(() => { setSources([]); setSourceFiles({}); }, [ownerId]);
  useEffect(() => { setPendingWritingMatch(null); }, [report]);

  const addSource = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget, file = input.files?.[0];
    if (!file || busy) return;
    const token = ++generation.current;
    const controller = new AbortController(); sourceRead.current = controller;
    setOpening(true);
    setSourceReadStage('Reading source');
    setError('');
    const notice = toast.loading('Reading comparison source');
    try {
      const data = await extractDocumentText(file, { pdfFlowBoundaries: true, signal: controller.signal,
        onProgress: stage => { if (token === generation.current) setSourceReadStage(stage); } });
      if (token !== generation.current) { toast.dismiss(notice); return; }
      if (controller.signal.aborted) { toast.dismiss(notice); return; }
      const previous = sources.find(source => source.sourceSha256 === data.sourceSha256);
      const refresh = previous?.textScope === 'embedded-pdf-text' && !previous.pdfFlow && data.sourceType === 'pdf'
        && data.pdfPages?.some(page => page.readingFlow);
      if (previous && !refresh) throw new Error('This exact source is already selected.');
      if (!previous && sources.length >= 8) throw new Error('Eight sources are already selected. Remove one before adding another; the current selection is unchanged.');
      const source = comparisonDocument(previous?.id ?? `source-${data.sourceSha256}`, previous?.name ?? file.name, data.text, data);
      setSources(current => previous ? current.map(item => item.id === previous.id ? source : item) : [...current, source]);
      setSourceFiles(current => ({ ...current, [source.id]: file }));
      setReport(null);
      setRetainedId(null);
      toast.success(refresh ? 'PDF source refreshed with current reading-order checks' : 'Comparison source added', { id: notice });
    } catch (cause) {
      if (token === generation.current) {
        if (controller.signal.aborted) { toast.info('Source reading cancelled', { id: notice, description: 'Your selected sources and current result have been kept.' }); return; }
        const message = cause instanceof Error ? cause.message : 'The source could not be read.';
        setError(message);
        toast.error('Source not added', { id: notice, description: message });
      } else toast.dismiss(notice);
    } finally {
      input.value = '';
      if (sourceRead.current === controller) sourceRead.current = null;
      if (token === generation.current) setOpening(false);
    }
  };

  const addPastedSource = async () => {
    if (busy || !sourceText.trim() || sources.length >= 8) return;
    const token = ++generation.current;
    setOpening(true); setError('');
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sourceText));
      if (token !== generation.current) return;
      const sha = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (sources.some(source => source.sourceSha256 === sha)) throw new Error('This exact source is already selected.');
      const source = { ...comparisonDocument(`source-${sha}`, sourceName.trim() || `Pasted source ${sources.length + 1}`, sourceText),
        sourceSha256: sha, extractionVersion: 'supplied-source-text-1' };
      setSources(current => [...current, source]); setReport(null); setRetainedId(null); setSourceText(''); setSourceName('');
      toast.success('Source text added');
    } catch (cause) {
      if (token === generation.current) setError(cause instanceof Error ? cause.message : 'The source could not be added.');
    } finally {
      if (token === generation.current) setOpening(false);
    }
  };

  const launch = (token: number, retained?: SourceComparisonJob) => {
    const instance = new Worker(new URL('../../workers/originalityComparison.worker.ts', import.meta.url), { type: 'module' });
    worker.current = instance;
    instance.onmessage = (event: MessageEvent<{ report?: SuppliedSourceReport; error?: string; jobStarted?: { id: string; revision: number; attempt: string }; retainedJobId?: string }>) => {
      if (token !== generation.current || worker.current !== instance) return;
      if (event.data.jobStarted) { runningJob.current = event.data.jobStarted; setComparisonStage('Comparing retained inputs and saving verified evidence'); void refreshJobs().catch(() => {}); return; }
      instance.terminate(); worker.current = null; runningJob.current = null; setComparing(false);
      if (event.data.report) {
        setReport(event.data.report); setPage(0); setExclusionPage(0); setRetainedId(event.data.retainedJobId || null);
        toast.success('Source comparison ready', { description: `${event.data.report.matchedWords} eligible words match supplied sources.${event.data.retainedJobId ? ' Result retained on this device.' : ''}` });
      } else { const message = event.data.error || 'The comparison did not finish. No final score was produced.'; setError(message); toast.error('Comparison not completed', { description: message }); }
      if (ownerId) void refreshJobs().catch(() => setError('The result is available, but device history could not refresh.'));
    };
    instance.onerror = () => {
      if (token !== generation.current || worker.current !== instance) return;
      const active = runningJob.current;
      instance.terminate(); worker.current = null; runningJob.current = null; setComparing(false);
      setError('The comparison worker stopped. Retained inputs remain in device history; no final score was produced.');
      if (active && ownerId) void jobs.stop(ownerId, active.id, active.revision, active.attempt, 'failed', 'The comparison worker stopped.').then(refreshJobs).catch(() => { /* The retained lease allows later explicit recovery. */ });
    };
    if (retained && ownerId) instance.postMessage({ job: { ownerId, id: retained.id, revision: retained.revision } });
    else instance.postMessage({ manuscript: comparisonDocument('manuscript', fileName || 'Pasted text', text, extracted), sources, options: comparisonOptions() });
  };
  const compare = async () => {
    if (busy || !text.trim() || !sources.length) return;
    setError('');
    setReport(null);
    setComparing(true);
    const token = ++generation.current;
    runningJob.current = null; setRetainedId(null); setComparisonStage(retain ? 'Retaining exact inputs and original files on this device' : 'Verifying matching passages');
    try {
      let retained: SourceComparisonJob | undefined;
      if (retain) {
        if (!ownerId) throw new Error('Sign in before retaining private comparisons on this device.');
        const originals = [];
        if (originalFile) originals.push(await sourceJobOriginal('manuscript', originalFile));
        for (const source of sources) if (sourceFiles[source.id]) originals.push(await sourceJobOriginal(source.id, sourceFiles[source.id]));
        retained = await jobs.create(ownerId, { version: SOURCE_JOB_VERSION, engineVersion: ORIGINALITY_COMPARISON_VERSION, phraseVersion: STANDARD_PHRASE_VERSION,
          corpusVersion: 'explicitly-supplied-sources-1', manuscriptText: text, manuscript: comparisonDocument('manuscript', fileName || 'Pasted text', text, extracted), sources,
          options: comparisonOptions(), extracted, originals });
        if (token !== generation.current) return;
        await refreshJobs();
        if (token !== generation.current) return;
        if (retained.report) { setReport(retained.report); setPage(0); setExclusionPage(0); setRetainedId(retained.id); setComparing(false); toast.success('Exact retained comparison reopened', { description: 'No comparison was rerun.' }); return; }
      }
      if (token !== generation.current) return;
      launch(token, retained);
      toast.info('Comparing supplied sources');
    } catch (cause) {
      if (token !== generation.current) return;
      worker.current?.terminate(); worker.current = null; setComparing(false);
      setError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The comparison could not start. Your inputs are unchanged.');
    }
  };

  const cancel = () => {
    generation.current++; worker.current?.terminate(); worker.current = null;
    const active = runningJob.current; runningJob.current = null;
    setComparing(false); toast.info('Comparison stopped. Retained inputs or completed results remain in device history.');
    if (active && ownerId) void jobs.stop(ownerId, active.id, active.revision, active.attempt, 'cancelled', 'Stopped by the user.').then(refreshJobs).catch(() => { void refreshJobs().catch(() => {}); });
  };
  const restore = async (item: SourceJobHeader) => {
    if (!ownerId || busy) return;
    const token = ++generation.current; setOpening(true); setError('');
    try {
      const job = await jobs.get(ownerId, item.id); if (token !== generation.current) return;
      if (!job) throw new Error('This retained comparison is unavailable on this device.');
      const input = job.input, files = Object.fromEntries(input.originals.map(original => [original.documentId, new File([original.bytes], original.name, { type: original.type, lastModified: original.lastModified })]));
      const manuscript = { text: input.manuscriptText, fileName: input.manuscript.name, extracted: input.extracted };
      restoring.current = manuscript; onRestore({ ...manuscript, originalFile: files[input.manuscript.id] || null });
      setSources(input.sources); setSourceFiles(files); setMinimum(input.options.minimumMatchWords); setExcludeStandard(input.options.excludeStandardPhrases); setRetain(true);
      setNearMatching(input.options.nearMatchVersion === NEAR_MATCH_VERSION);
      setPolicy(input.options.policy ?? null); setExclusionPage(0);
      setReport(job.report); setRetainedId(job.id); setPendingRestore(null); setSourceText(''); setSourceName(''); setPage(0);
      toast.success(job.report ? 'Retained comparison reopened' : 'Retained inputs reopened', { description: job.report ? 'Originals and saved result restored without comparing again.' : 'Choose Compare sources to resume explicitly. An active recovery window may need to expire first.' });
    } catch (cause) { if (token === generation.current) setError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The retained comparison could not be verified. Current inputs are unchanged.'); }
    finally { if (token === generation.current) setOpening(false); }
  };
  const addRetainedSources = async (item: SourceJobHeader) => {
    if (!ownerId || busy) return;
    const token = ++generation.current; setOpening(true); setError('');
    const notice = toast.loading('Opening saved comparison sources');
    try {
      const job = await jobs.get(ownerId, item.id); if (token !== generation.current) { toast.dismiss(notice); return; }
      if (!job) throw new Error('These retained sources are unavailable on this device.');
      const manuscript = comparisonDocument('manuscript', fileName || 'Pasted text', text, extracted);
      const selected = prepareRetainedSourceSelection({ ownerId, job, currentSources: sources, currentFiles: sourceFiles,
        manuscriptCharacters: manuscript.segments.reduce((sum, segment) => sum + segment.text.length, 0) });
      if (selected.added) { setSources(selected.sources); setSourceFiles(selected.files); setReport(null); setRetainedId(null); setPage(0); setExclusionPage(0); }
      toast.success(selected.added ? 'Saved sources added' : 'These sources are already selected', { id: notice,
        description: `${selected.added} added; ${selected.duplicates} already selected. Your current manuscript and matching settings were kept. No comparison was run.` });
    } catch (cause) {
      if (token === generation.current) { const message = cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The saved sources could not be verified. Current inputs are unchanged.'; setError(message); toast.error('Saved sources not added', { id: notice, description: message }); }
      else toast.dismiss(notice);
    } finally { if (token === generation.current) setOpening(false); }
  };
  const pageCount = report ? Math.ceil(report.matches.length / 20) : 0;
  const openWritingReview = (matchId: number) => {
    if (!report || !user || busy) return;
    try {
      const handoff = sourceMatchWritingHandoff(report, matchId, user.id);
      // Route state only: this action does not retain manuscript/source text on the device.
      navigate('/content-improvement', { state: handoff });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The writing review could not open. Your comparison is unchanged.'); }
  };

  return <div className="min-w-0 space-y-5">
    <WorkspaceSectionHeader title="2. Compare with sources" icon={<FileSearch size={18} />} />
    <WorkspaceStatusNote title="Supplied sources only" tone="info" description="No internet, publication database or other students' documents are searched. Retaining inputs below is optional and device-only, not a cloud backup. Browser-data clearing can remove them; avoid retaining private work on shared devices." />
    {!!retainedJobs.length && <section aria-label="Retained source comparisons" className="space-y-3 border-y py-3"><h3 className="text-sm font-semibold">Comparisons retained on this device</h3><ul className="divide-y">{retainedJobs.map(item => <li key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0"><p className="break-words text-sm font-medium">{item.fileName}</p><p className="text-xs text-muted-foreground">{item.state === 'partial' ? 'Partial / final score pending' : item.state === 'running' ? 'Running or interrupted / recovery window applies' : item.state} / {new Date(item.updatedAt).toLocaleString()}</p></div><div className="flex min-w-0 flex-wrap gap-2"><Button variant="outline" size="sm" className="h-auto min-h-9 gap-2 whitespace-normal text-left" disabled={busy} onClick={() => void addRetainedSources(item)}><Plus size={15} />Add saved sources</Button><Button variant="outline" size="sm" className="h-auto min-h-9 gap-2 whitespace-normal text-left" disabled={busy} onClick={() => setPendingRestore(item)}><FolderOpen size={15} />Open comparison</Button></div></li>)}</ul>
      {pendingRestore && <div role="group" aria-label="Confirm comparison restore" className="space-y-2 border-l-2 border-amber-600 pl-3"><p className="text-sm">Replace this tab’s current manuscript, sources and result with “{pendingRestore.fileName}”? No project or retained history is changed.</p><div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void restore(pendingRestore)}>Reopen retained comparison</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setPendingRestore(null)}>Keep current comparison</Button></div></div>}
    </section>}
    <DocumentUploadField id="comparison-source-upload" label="Comparison source" prompt="Add PDF, DOCX or TXT source" accept=".pdf,.docx,.txt"
      description={`${sources.length} of 8 comparison sources selected`} disabled={busy} onChange={addSource} />
    <details className="border-y py-3 text-sm"><summary className="cursor-pointer font-medium">Paste source text</summary>
      <div className="mt-4 space-y-3">
        <div className="space-y-2"><Label htmlFor="pasted-source-name">Source name or URL</Label><Input id="pasted-source-name" value={sourceName} maxLength={200} disabled={busy}
          onChange={event => setSourceName(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="pasted-source-text">Source passage</Label><Textarea id="pasted-source-text" value={sourceText} maxLength={1_000_000} disabled={busy}
          className="min-h-40" onChange={event => setSourceText(event.target.value)} /></div>
        <Button variant="outline" disabled={busy || !sourceText.trim() || sources.length >= 8} onClick={addPastedSource} className="gap-2"><Plus size={16} />Add source text</Button>
      </div>
    </details>
    {opening && <div className="space-y-2"><p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" />{sourceRead.current ? sourceReadStage : 'Opening saved comparison...'}</p>
      {sourceRead.current && <Button type="button" variant="outline" onClick={() => sourceRead.current?.abort()}>Cancel source reading</Button>}</div>}
    {sources.length > 0 && <ol className="divide-y rounded-md border">{sources.map((source, index) => <li key={source.id} className="flex min-w-0 items-center justify-between gap-2 p-3">
      <div className="min-w-0"><p className="break-words text-sm font-medium">{index + 1}. {source.name}</p>
        {source.partial && <p className="text-sm text-amber-800">Some PDF text is unreadable or its reading order needs review. Final score will remain pending.</p>}
        {!!source.pdfFlow?.flaggedPages.length && <p className="text-sm text-amber-800">Reading-order flags on PDF pages {source.pdfFlow.flaggedPages.map(page => page.pageNumber).join(', ')}.</p>}</div>
      <Button type="button" variant="ghost" size="icon" disabled={busy} aria-label={`Remove ${source.name} from comparison`} title="Remove from comparison"
        onClick={() => { setSources(current => current.filter(item => item.id !== source.id)); setSourceFiles(current => { const next = { ...current }; delete next[source.id]; return next; }); setReport(null); setRetainedId(null); }}><X size={16} /></Button>
    </li>)}</ol>}
    <div className="flex flex-wrap items-end gap-4">
      <div className="space-y-2"><Label htmlFor="minimum-match-words">Minimum matching words</Label><Input id="minimum-match-words" type="number" min={8} max={50} step={1}
        value={minimum} disabled={busy} className="w-24" onChange={event => { setMinimum(Number(event.target.value)); changePolicy(current => current); }} /></div>
      <div className="flex items-center gap-2 pb-3"><Checkbox id="exclude-standard-phrases" checked={excludeStandard} disabled={busy}
        onCheckedChange={checked => { setExcludeStandard(checked === true); changePolicy(current => current); }} /><Label htmlFor="exclude-standard-phrases">Exclude standard research phrases</Label></div>
    </div>
    <div className="space-y-2 border-t py-4">
      <div className="flex items-start gap-2"><Checkbox id="compare-lightly-edited" checked={nearMatching} disabled={busy} onCheckedChange={value => { setNearMatching(value === true); changePolicy(current => current); }} /><Label htmlFor="compare-lightly-edited" className="leading-6">Also compare lightly edited passages</Label></div>
      <p className="text-xs leading-5 text-muted-foreground">Checks short passages with at least {Math.max(16, minimum)} unchanged words and high word agreement. Only unchanged aligned words count; inserted or replaced words do not. This is not semantic paraphrase detection.</p>
    </div>
    <section aria-label="Student preview exclusion settings" className="space-y-3 border-y py-4">
      <h3 className="text-sm font-semibold">Student preview exclusions</h3>
      {!policy && <p className="text-sm text-muted-foreground">This saved result uses its earlier phrase-only settings. Changing a setting creates a new versioned preview; the saved result is not replaced.</p>}
      <div className="flex items-start gap-2"><Checkbox id="exclude-paired-quotes" disabled={busy} checked={policy?.excludeQuotations ?? false} onCheckedChange={value => changePolicy(current => ({ ...current, excludeQuotations: value === true }))} /><Label htmlFor="exclude-paired-quotes" className="leading-6">Exclude paired double-quoted passages</Label></div>
      <div className="flex items-start gap-2"><Checkbox id="exclude-reference-list" disabled={busy} checked={policy?.excludeBibliography ?? false} onCheckedChange={value => changePolicy(current => ({ ...current, excludeBibliography: value === true }))} /><Label htmlFor="exclude-reference-list" className="leading-6">Exclude readable reference-list sections</Label></div>
      <p className="text-xs leading-5 text-muted-foreground">Excluded wording remains visible. Quotation and reference-list exclusions do not verify citations or permission. These preview settings are not an institution-approved policy.</p>
      {policy?.templates.map((template, index) => <div key={index} className="space-y-2 border-l-2 pl-3">
        <div className="flex items-center gap-2"><Label htmlFor={`exclusion-template-label-${index}`} className="flex-1">Template block {index + 1} name</Label><Button type="button" size="icon" variant="ghost" disabled={busy} aria-label={`Remove template block ${index + 1}`} title="Remove template block" onClick={() => changePolicy(current => ({ ...current, templates: current.templates.filter((_, i) => i !== index) }))}><X size={16} /></Button></div>
        <Input id={`exclusion-template-label-${index}`} value={template.label} maxLength={200} disabled={busy} onChange={event => changePolicy(current => ({ ...current, templates: current.templates.map((item, i) => i === index ? { ...item, label: event.target.value } : item) }))} />
        <Label htmlFor={`exclusion-template-text-${index}`}>Exact template text ({index + 1})</Label><Textarea id={`exclusion-template-text-${index}`} className="min-h-28" value={template.text} maxLength={20_000} disabled={busy} onChange={event => changePolicy(current => ({ ...current, templates: current.templates.map((item, i) => i === index ? { ...item, text: event.target.value } : item) }))} />
        <p className="text-xs text-muted-foreground">8-2,000 words. Only complete matching sequences are excluded.</p>
      </div>)}
      <Button variant="outline" disabled={busy || (policy?.templates.length ?? 0) >= 3} className="gap-2" onClick={() => changePolicy(current => ({ ...current, templates: [...current.templates, { label: `Template ${current.templates.length + 1}`, text: '' }] }))}><Plus size={16} />Add template block</Button>
    </section>
    <div className="flex items-start gap-2"><Checkbox id="retain-source-comparison" checked={retain} disabled={busy || !ownerId} onCheckedChange={checked => setRetain(checked === true)} /><Label htmlFor="retain-source-comparison" className="leading-6">Retain this comparison, supplied text, selected original files and prepared reports on this device for recovery. Nothing is uploaded.</Label></div>
    <div className="flex flex-wrap gap-2"><Button onClick={compare} disabled={busy || !text.trim() || !sources.length} className="gap-2"><FileSearch size={16} />Compare sources</Button>
      {comparing && <Button variant="outline" onClick={cancel}>Cancel comparison</Button>}</div>
    {comparing && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" />{comparisonStage}</p>}
    {retainedId && <p role="status" className="text-sm text-muted-foreground">This exact input is retained on this device.{report ? ' The completed or partial result is retained too.' : ' No completed result is being displayed.'}</p>}
    {error && <WorkspaceStatusNote tone="danger" title="Comparison needs attention" description={error} />}
    {report && <section aria-label="Supplied-source comparison result" className="space-y-5 border-t pt-5">
      {exportRecovery.checking && <p role="status" className="text-sm">Checking for a retained prepared PDF...</p>}
      {exportRecovery.saving && <p role="status" className="text-sm">Retaining the ready PDF on this device. Download is available now.</p>}
      {exportRecovery.prepared && !exportRecovery.saving && <p role="status" className="text-sm text-muted-foreground">Prepared PDF retained on this device. Download does not prepare or compare again.</p>}
      {exportRecovery.error && <WorkspaceStatusNote title="Prepared report history needs attention" tone="warning" description={exportRecovery.error} />}
      {originalFile && extracted?.pdfPages && report.manuscript.sourceSha256 === extracted.sourceSha256 && report.manuscript.textScope === 'embedded-pdf-text'
        ? <OriginalityPdfReview key={retainedId || generation.current} file={originalFile} extracted={extracted} report={report} disabled={busy} retention={retention} />
        : report.manuscript.textScope !== 'embedded-pdf-text' ? <OriginalityTextReview key={retainedId || generation.current} report={report} originalFile={originalFile} disabled={busy} retention={retention} />
          : <p className="text-sm text-muted-foreground">Original-page annotation needs the unchanged uploaded PDF. Re-upload it to restore page review.</p>}
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div><dt className="text-muted-foreground">Supplied-text similarity</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{report.similarityPercent === null ? report.complete ? 'Not calculated' : 'Pending' : `${report.similarityPercent}%`}</dd></div>
        <div><dt className="text-muted-foreground">Matched / eligible words</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{report.matchedWords.toLocaleString()} / {report.eligibleWords.toLocaleString()}</dd></div>
        <div><dt className="text-muted-foreground">Excluded words</dt><dd>{report.excludedWords.toLocaleString()}</dd></div>
        <div><dt className="text-muted-foreground">Matching passages</dt><dd>{report.matches.length.toLocaleString()}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">Word-sequence matching ignores case and normalizes forms such as ligatures. Paraphrased matches are not checked. Overlapping sources count once. This is similarity to selected source text, not a plagiarism verdict or an authorship score.</p>
      {report.scoring && <div className="space-y-2 text-sm"><h3 className="font-semibold">Student preview accounting</h3><p>{report.totalWords} total - {report.excludedWords} excluded = {report.eligibleWords} eligible words.</p><dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">{report.scoring.breakdown.map(item => <div key={item.reason} className="contents"><dt>{exclusionReasonLabel(item.reason)}</dt><dd className="tabular-nums">{item.words}</dd></div>)}</dl><p className="text-xs text-muted-foreground">Overlapping exclusions count once, assigned in the order shown. Matching passages remain inspectable even when fully excluded.</p>{report.scoring.warnings.map(warning => <p key={warning} className="text-xs text-muted-foreground">{warning}</p>)}</div>}
      {[report.manuscript, ...report.sources].some(document => document.textScope !== 'supplied-text') && <p className="text-sm text-muted-foreground">Extracted text only. Images, handwritten content and unreadable tables are not covered.</p>}
      {[report.manuscript, ...report.sources].some(document => document.pdfFlow) && <p className="text-sm text-muted-foreground">{PDF_FLOW_NOTICE}</p>}
      {[report.manuscript, ...report.sources].some(document => document.textScope === 'embedded-pdf-text' && !document.pdfFlow) && <WorkspaceStatusNote tone="warning" title="Earlier PDF extraction"
        description={report.pdfFlowVersion ? 'At least one PDF has no reading-order check. Re-upload that original PDF to apply current checks; the final score remains pending.' : 'This saved result used an earlier PDF extraction. Its score has not been changed. Re-upload the original PDFs for current reading-order checks.'} />}
      {!report.complete && <WorkspaceStatusNote tone="warning" title="Partial comparison - no final score" description="At least one PDF has unreadable or unverified pages. Matches from readable text remain available below." />}
      {report.eligibleWords === 0 && <WorkspaceStatusNote tone="warning" title="No eligible words" description="All supplied text is excluded by the current settings. No numeric score is available." />}
      <ol className="divide-y border-y">{report.sources.map(source => <li key={source.id} className="flex min-w-0 justify-between gap-3 py-2 text-sm">
        <span className="break-words font-medium">{source.sourceNumber}. {source.name}</span><span className="shrink-0 tabular-nums">{source.matchedWords} matched words</span>
      </li>)}</ol>
      {report.exclusions.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-medium">Excluded passages ({report.excludedWords} unique words)</summary>
        <ul className="mt-2 space-y-2 text-muted-foreground">{report.exclusions.slice(exclusionPage * 20, (exclusionPage + 1) * 20).map((exclusion, index) => <li key={index}><span className="font-medium">{exclusionReasonLabel(exclusion.reason)}: </span>{exclusion.spans.map(span => span.text).join(' ')}</li>)}</ul>
        {report.exclusions.length > 20 && <nav aria-label="Excluded passage pages" className="mt-3 flex items-center justify-between gap-3"><Button size="icon" variant="outline" aria-label="Previous excluded passages" title="Previous exclusions" disabled={exclusionPage === 0} onClick={() => setExclusionPage(value => value - 1)}><ArrowLeft size={16} /></Button><span>{exclusionPage * 20 + 1}-{Math.min((exclusionPage + 1) * 20, report.exclusions.length)} of {report.exclusions.length}</span><Button size="icon" variant="outline" aria-label="Next excluded passages" title="Next exclusions" disabled={(exclusionPage + 1) * 20 >= report.exclusions.length} onClick={() => setExclusionPage(value => value + 1)}><ArrowRight size={16} /></Button></nav>}
      </details>}
      {report.matches.length === 0 && <p className="text-sm">No word-sequence matches met the chosen threshold in the supplied source text. This does not establish originality.</p>}
      {report.matches.length > 0 && <p className="text-xs leading-5 text-muted-foreground">{MATCH_EVIDENCE_NOTICE}</p>}
      <ol className="divide-y border-y" start={page * 20 + 1}>{report.matches.slice(page * 20, (page + 1) * 20).map(match => <li key={match.id} className="space-y-3 py-4">
        <h3 className="text-sm font-semibold">Match {match.id} - source {match.sourceNumber} - {match.wordCount} words</h3>
        {match.alignment && <p className="text-sm text-muted-foreground">Lightly edited passage: only {match.wordCount} unchanged aligned words count. {match.alignment.manuscriptChangedWords} inserted/replaced words in your text and {match.alignment.sourceChangedWords} removed/replaced source words do not count.</p>}
        {contextReview.entries.has(match.id) && <MatchContextEvidence evidence={contextReview.entries.get(match.id)!} />}
        {contextReview.pending && <p className="text-xs text-muted-foreground" role="status">Reading quotation and citation context...</p>}
        {contextReview.error && <p className="text-xs text-muted-foreground">{contextReview.error}</p>}
        {match.eligibleWordCount !== undefined && <p className="text-sm text-muted-foreground">{match.eligibleWordCount} eligible words after exclusions.</p>}
        <div><p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Your text</p>{(match.alignment?.manuscriptWindowSpans ?? match.manuscriptSpans).map((span, index) => <blockquote key={index} className="break-words border-l-2 border-teal-500 pl-3 text-sm leading-6">
          {span.pageNumber !== null && <span className="mr-2 text-xs text-muted-foreground">PDF page {span.pageNumber}</span>}{span.text}</blockquote>)}</div>
        <div><p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Source evidence</p>{(match.alignment?.sourceWindowSpans ?? match.sourceSpans).map((span, index) => <blockquote key={index} className="break-words border-l-2 border-amber-500 pl-3 text-sm leading-6">
          {span.pageNumber !== null && <span className="mr-2 text-xs text-muted-foreground">PDF page {span.pageNumber}</span>}{span.text}</blockquote>)}</div>
        <Button type="button" variant="outline" size="sm" className="gap-2" disabled={busy || !user} onClick={() => setPendingWritingMatch(match.id)}><SquarePen size={15} />Review wording</Button>
        {pendingWritingMatch === match.id && <div role="group" aria-label={`Open writing review for match ${match.id}`} className="space-y-3 border-l-2 border-amber-600 pl-3 text-sm">
          <p>Open only your displayed passage in writing review? No source passage is copied into your writing. Wording changes do not resolve citation, quotation or permission requirements.</p>
          <p>{retainedId ? 'This comparison is retained in device history; return here and reopen it after reviewing.' : 'This comparison is not retained. Leaving this page will lose its tab-only result and selected sources. Stay here to download it or choose device retention and compare again first.'}</p>
          <div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={busy || !user} onClick={() => openWritingReview(match.id)}>Open writing review</Button><Button type="button" size="sm" variant="outline" onClick={() => setPendingWritingMatch(null)}>Stay with comparison</Button></div>
        </div>}
      </li>)}</ol>
      {pageCount > 1 && <nav aria-label="Matching passage pages" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Button size="icon" variant="outline" disabled={page === 0} onClick={() => setPage(value => value - 1)} aria-label="Previous matching passages" title="Previous matches"><ArrowLeft size={16} /></Button>
        <span>Matches {page * 20 + 1}-{Math.min((page + 1) * 20, report.matches.length)} of {report.matches.length}</span>
        <Button size="icon" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setPage(value => value + 1)} aria-label="Next matching passages" title="Next matches"><ArrowRight size={16} /></Button>
      </nav>}
    </section>}
  </div>;
}
