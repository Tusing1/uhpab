import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, PencilLine, Save, ScanText } from 'lucide-react';
import type { Project } from '@/types';
import { runtimeConfig, isSupabaseConfigured } from '@/lib/runtimeConfig';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { createSectionReviewStore, type SavedSectionReview } from '@/lib/researchWorkspace/sectionReview';
import { localOverviewHistoryReader, hasUnboundProjectScore, openOverviewHistoryInput, openOverviewHistoryReview, captureOverviewReviewVersion, reviewOverviewSection, type OverviewSectionChoice } from '@/lib/researchWorkspace/projectOverviewHistory';
import type { SavedSectionReference } from '@/lib/researchWorkspace/sectionHandoff';
import { savedWritingToolHref } from '@/lib/researchWorkspace/savedWritingTool';
import { savedSourceUseHref } from '@/lib/researchWorkspace/savedSourceUse';
import { Link } from 'react-router-dom';
import ProjectReviewHistoryPanel, { type HistorySelectionStatus } from './ProjectReviewHistoryPanel';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';

type View = { inputId: string; title: string; text: string; savedAt: string; status: HistorySelectionStatus; review?: SavedSectionReview; sections?: OverviewSectionChoice[] };
const archive = createProjectRevisionArchive(), reviews = createSectionReviewStore();
const ProjectSectionCorrectionDevelopment = React.lazy(() => import('./ProjectSectionCorrectionDevelopment'));
const statusLabels: Record<HistorySelectionStatus, string> = { current: 'Matches the current saved draft', 'earlier-draft': 'Earlier saved draft', 'guide-changed': 'Guide changed', unavailable: 'Saved input not verified', checking: 'Checking saved input' };

export default function ProjectReviewHistoryDevelopment({ project, ownerId }: { project: Project; ownerId: string }) {
  const [view, setView] = useState<View | null>(null), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [historyVersion, setHistoryVersion] = useState(0), [section, setSection] = useState('');
  const [operation, setOperation] = useState('Opening saved history'), [notice, setNotice] = useState('');
  const [correction, setCorrection] = useState<SavedSectionReference | null>(null), [correctionClose, setCorrectionClose] = useState(0);
  const correctionButton = useRef<HTMLButtonElement | null>(null), returnToReview = useRef(false);
  const dialogHeading = useRef<HTMLHeadingElement | null>(null);
  const request = useRef(0), running = useRef(false);
  const opener = useRef<HTMLElement | null>(null), historyRoot = useRef<HTMLDivElement | null>(null);
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, project.id, { getItem: key => window.localStorage.getItem(key) }), [ownerId, project.id]);
  useEffect(() => { if (window.location.hash === '#project-review-history') historyRoot.current?.focus(); }, []);
  useEffect(() => { const generation = request; return () => { generation.current++; }; }, []);
  const selectedStatus = useCallback((status: HistorySelectionStatus) => setView(previous => previous ? { ...previous, status } : previous), []);
  const available = import.meta.env.DEV && runtimeConfig.projectReviewHistory && !isSupabaseConfigured && ownerId === project.userId;
  const show = async (action: () => Promise<View>, label = 'Opening saved history', storedNotice = '') => {
    if (!available || running.current) return;
    if (!open) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    running.current = true; const current = ++request.current;
    setOpen(true); if (!open) { setView(null); setSection(''); } setBusy(true); setError(''); setNotice(''); setOperation(label);
    try { const result = await action(); if (current === request.current) { setView(result); setSection(''); setNotice(storedNotice); } }
    catch (failure) { if (current === request.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'This saved history item could not be verified. Close this view and reload history.'); }
    finally { if (current === request.current) { running.current = false; setBusy(false); setHistoryVersion(value => value + 1); } }
  };
  const host = useMemo(() => ({ ownerId, projectId: project.id, archive, reviews, readSaved }), [ownerId, project.id, readSaved]);
  const correctionSaved = useCallback(() => { setView(previous => previous ? { ...previous, status: 'earlier-draft' } : previous); setHistoryVersion(value => value + 1); }, []);
  useEffect(() => { if (!correction && returnToReview.current) { returnToReview.current = false; if (correctionButton.current && !correctionButton.current.disabled) correctionButton.current.focus(); else dialogHeading.current?.focus(); } }, [correction]);
  const exitCorrection = useCallback((target: 'dialog' | 'review') => {
    setCorrection(null); setCorrectionClose(0);
    if (target === 'review') returnToReview.current = true;
    else { request.current++; running.current = false; setBusy(false); setError(''); setOpen(false); }
  }, []);
  const openInput = (inputId: string) => void show(() => openOverviewHistoryInput(inputId, host));
  const openReview = (reference: SavedSectionReference) => void show(() => openOverviewHistoryReview(reference, host));
  const capture = () => void show(() => captureOverviewReviewVersion(project, host), 'Saving review version', 'Review version kept on this device. Your manuscript is unchanged.');
  const reviewSection = () => {
    const selected = view?.sections?.find(choice => choice.value === section);
    if (!view || view.status !== 'current' || !selected) return;
    const reference = { projectId: project.id, inputId: view.inputId, sectionId: selected.sectionId, componentId: selected.componentId, purpose: 'review' as const };
    void show(() => reviewOverviewSection(reference, host), 'Reviewing saved section', 'Review kept on this device. Your manuscript is unchanged.');
  };
  if (!import.meta.env.DEV || !runtimeConfig.projectReviewHistory || ownerId !== project.userId) return null;
  if (isSupabaseConfigured) return <WorkspaceStatusNote tone="warning" title="Device-only history preview" description="This history preview does not read cloud manuscripts or local review archives for cloud accounts."/>;
  return <div ref={historyRoot} tabIndex={-1} role="group" aria-label="Saved project history preview" className="space-y-5" data-preview="development-project-review-history">
    <p className="text-sm font-medium text-muted-foreground">Development preview / device-only history</p>
    <div className="flex flex-wrap items-center justify-between gap-3 border-y py-4">
      <div className="min-w-0"><h2 className="font-semibold">Review the saved draft</h2><p className="mt-1 text-sm text-muted-foreground">Device-only copy. Your manuscript stays unchanged; appendix image files are not copied.</p></div>
      <Button disabled={busy} onClick={capture} className="max-w-full gap-2"><Save size={16}/>Save review version</Button>
    </div>
    {hasUnboundProjectScore(project) && <WorkspaceStatusNote tone="warning" title="Older score is not verified for this draft" description="This project contains an older unlinked source-use score. It is not included in the current saved-version review counts."/>}
    <ProjectReviewHistoryPanel ownerId={ownerId} projectId={project.id} projectUpdatedAt={project.updatedAt} refreshVersion={historyVersion} readSaved={readSaved} disabled={busy || !!correction} selectedInputId={view?.inputId} wholeReviewEnabled={runtimeConfig.projectStudyJourney} onOpenInput={openInput} onOpenReview={openReview} onSelectedStatus={selectedStatus}/>
    <Dialog open={open} onOpenChange={next => { if (!next && correction) { setCorrectionClose(value => value + 1); return; } if (!next) { request.current++; running.current = false; setBusy(false); setError(''); } setOpen(next); }}>
      <DialogContent onCloseAutoFocus={event => {
        event.preventDefault();
        if (opener.current?.isConnected && !opener.current.matches(':disabled')) opener.current.focus({ preventScroll: true });
        else historyRoot.current?.focus({ preventScroll: true });
      }} style={{ maxWidth: '52rem', maxHeight: '85vh', width: 'calc(100% - 2rem)', overflowY: 'auto' }}>
        <DialogHeader className="text-left"><DialogTitle ref={dialogHeading} tabIndex={-1} className="pr-7 leading-6 tracking-normal outline-none">{correction ? 'Correct a saved section' : view?.title || (busy ? operation : 'Project review')}</DialogTitle><DialogDescription>{project.title}. {correction ? 'The original stays archived. Changes save only after preview and confirmation.' : 'Read-only; your manuscript will not be changed.'}</DialogDescription></DialogHeader>
        {correction ? <React.Suspense fallback={<p role="status">Opening correction workspace...</p>}><ProjectSectionCorrectionDevelopment reference={correction} host={host} status={view?.status || 'unavailable'} closeRequest={correctionClose} onExit={exitCorrection} onSaved={correctionSaved}/></React.Suspense> : <>
        {busy && <p role="status" className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>{operation}...</p>}
        {error && <WorkspaceStatusNote tone="danger" title="Review action not completed" description={error}/>}
        {notice && <p role="status" className="text-sm font-medium text-success-foreground">{notice}</p>}
        {view && <>
          <WorkspaceStatusNote tone={view.status === 'current' ? 'info' : 'warning'} title={statusLabels[view.status]} description={new Date(view.savedAt).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' })}/>
          {!view.review && <section aria-label="Start section review" className="min-w-0 space-y-3 border-t pt-4">
            {!!view.sections?.length && <div className="grid min-w-0 gap-2"><Label htmlFor="overview-review-section">Section to review</Label>
              <select id="overview-review-section" className="h-11 w-full min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" value={section} disabled={busy || view.status !== 'current'} onChange={event => setSection(event.target.value)}>
                <option value="">Choose a saved section</option>{[...new Set(view.sections.map(choice => choice.sectionId))].map(sectionId => <optgroup key={sectionId} label={view.sections!.find(choice => choice.sectionId === sectionId)!.groupLabel}>
                  {view.sections!.filter(choice => choice.sectionId === sectionId).map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                </optgroup>)}
              </select></div>}
            {!view.sections?.length && <p className="text-sm text-muted-foreground">No saved text sections are available for this guide. Save your section in the writing workspace before creating a review version.</p>}
            {view.status !== 'current' && <p className="text-sm text-muted-foreground">Only the current saved version can start a new review. Earlier reviews remain in history.</p>}
            <p className="text-sm text-muted-foreground">Local wording review, not marking-guide assessment or verified originality checking.</p>
            <Button className="max-w-full gap-2" disabled={busy || !section || view.status !== 'current'} onClick={reviewSection}><ScanText size={16}/>Review saved section</Button>
          </section>}
          <WorkspaceTextField id="overview-history-original" label={view.review ? 'Original reviewed section' : 'Saved manuscript text'} value={view.text} readOnly style={{ minHeight: '12rem', height: '12rem' }}/>
          {view.review && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy} asChild><Link to={savedSourceUseHref(view.review.reference)}><ScanText size={16}/>Check saved source use</Link></Button>}
          {view.review && <section aria-label="Read-only wording findings"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Local wording findings</h3><Button ref={correctionButton} variant="outline" disabled={busy || view.status !== 'current'} className="max-w-full gap-2" onClick={() => { setCorrectionClose(0); setCorrection({ ...view.review!.reference, purpose: 'improve' }); }}><PencilLine size={16}/>Improve this section</Button></div>
            <div className="my-3 flex flex-wrap gap-3">{(['content-improvement', 'humanizer'] as const).map(tool => busy || view.status !== 'current' ? <Button key={tool} variant="outline" disabled className="h-auto min-h-11 max-w-full whitespace-normal"><PencilLine size={16}/>{tool === 'humanizer' ? 'Open wording polish' : 'Open content improvement'}</Button> : <Button key={tool} variant="outline" asChild className="h-auto min-h-11 max-w-full whitespace-normal"><Link to={savedWritingToolHref(tool, { ...view.review!.reference, purpose: 'improve' })}><PencilLine size={16}/>{tool === 'humanizer' ? 'Open wording polish' : 'Open content improvement'}</Link></Button>)}</div>
            {!view.review.findings.length && <p className="mt-3 text-sm">No configured wording patterns were found. This is not an academic, factual accuracy or originality clearance.</p>}
            <ul className="mt-3 divide-y">{view.review.findings.map(finding => <li className="py-3" key={finding.id}><h4 className="font-medium">{finding.label}</h4><p className="mt-1 text-sm">{finding.description}</p>{finding.quotes.map(quote => <blockquote key={quote} className="my-2 border-l-2 pl-3 text-sm">{quote}</blockquote>)}<p className="text-sm text-muted-foreground">{finding.suggestion}</p></li>)}</ul>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{view.review.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
          </section>}
        </>}
        </>}
      </DialogContent>
    </Dialog>
  </div>;
}
