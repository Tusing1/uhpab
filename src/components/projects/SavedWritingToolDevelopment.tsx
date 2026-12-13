import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Download, History, Loader2, PenLine, RefreshCw, WandSparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/contexts/ProjectContext';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { createSectionReviewStore } from '@/lib/researchWorkspace/sectionReview';
import { localOverviewHistoryReader } from '@/lib/researchWorkspace/projectOverviewHistory';
import { openSavedWritingTool, previewSavedWritingTool, saveSavedWritingTool, savedWritingToolHref, savedWritingToolReference, suggestSavedWritingTool, type PreparedSavedWritingTool, type SavedWritingTool, type SavedWritingToolView } from '@/lib/researchWorkspace/savedWritingTool';
import { withProjectReviewInput } from '@/lib/projectWorkspaceNavigation';
import { savedSourceUseHref } from '@/lib/researchWorkspace/savedSourceUse';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import { WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';
import { Button } from '@/components/ui/button';
import { ProjectWorkspaceNav } from './ProjectWorkspaceNav';

const archive = createProjectRevisionArchive(), reviews = createSectionReviewStore();
const date = (value: string) => new Date(value).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' });
export default function SavedWritingToolDevelopment({ tool }: { tool: SavedWritingTool }) {
  const { user } = useAuth(), { updateProject } = useProjects(), location = useLocation(), navigate = useNavigate();
  const ownerId = user?.id || '', params = new URLSearchParams(location.search), projectId = params.get('projectId') || '';
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, projectId, { getItem: key => window.localStorage.getItem(key) }), [ownerId, projectId]);
  const host = useMemo(() => ({ ownerId, projectId, archive, reviews, readSaved }), [ownerId, projectId, readSaved]);
  const [view, setView] = useState<SavedWritingToolView | null>(null), [working, setWorking] = useState(''), [proposal, setProposal] = useState<PreparedSavedWritingTool | null>(null);
  const [loading, setLoading] = useState(true), [operation, setOperation] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [sourceVerified, setSourceVerified] = useState(false);
  const [refresh, setRefresh] = useState(0), [confirmed, setConfirmed] = useState(false), [savedAt, setSavedAt] = useState('');
  const [leaveTarget, setLeaveTarget] = useState(''), [leaving, setLeaving] = useState(false);
  const initialized = useRef(false), readSequence = useRef(0), actionSequence = useRef(0), running = useRef(false);
  const heading = useRef<HTMLHeadingElement | null>(null), errorFocus = useRef<HTMLDivElement | null>(null), keep = useRef<HTMLButtonElement | null>(null);
  const dirty = !!view && !savedAt && working !== view.source.text, busy = loading || !!operation;
  const editable = !!view && sourceVerified && view.source.status === 'current' && !view.restriction && !savedAt && !busy && !error;
  useWritingNavigationGuard((dirty || operation === 'Saving correction') && !leaving);
  useEffect(() => { const generation = actionSequence; return () => { generation.current++; }; }, []);
  useEffect(() => {
    const focus = () => setRefresh(value => value + 1), storage = (event: StorageEvent) => { if (event.key === null || event.key === `projects_${ownerId}`) setRefresh(value => value + 1); };
    window.addEventListener('focus', focus); window.addEventListener('storage', storage);
    return () => { window.removeEventListener('focus', focus); window.removeEventListener('storage', storage); };
  }, [ownerId]);
  useEffect(() => {
    let active = true; const generation = readSequence, current = ++generation.current; setLoading(true); setSourceVerified(false); setError(''); setConfirmed(false);
    void Promise.resolve().then(() => openSavedWritingTool(savedWritingToolReference(location.search), tool, host)).then(opened => {
      if (active && current === generation.current) { setView(opened); setSourceVerified(true); if (!initialized.current) { setWorking(opened.source.text); initialized.current = true; } }
    }).catch(failure => { if (active && current === generation.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'This saved-section link or result could not be verified. No other text was substituted.'); }).finally(() => { if (active && current === generation.current) setLoading(false); });
    return () => { active = false; generation.current++; };
  }, [host, location.search, refresh, tool]);
  useEffect(() => { if (error) errorFocus.current?.focus(); else if (leaveTarget && !leaving) keep.current?.focus(); else heading.current?.focus(); }, [error, leaveTarget, leaving, proposal, savedAt]);
  useEffect(() => { if (leaving && leaveTarget) navigate(leaveTarget); }, [leaving, leaveTarget, navigate]);
  const leave = (target: string) => { if (operation === 'Saving correction') return; setLeaveTarget(target); if (!dirty) setLeaving(true); };
  const run = async (label: string, action: () => Promise<void>) => {
    if (running.current || busy) return; running.current = true; const current = ++actionSequence.current; setOperation(label); setError(''); setNotice('');
    try { await action(); } catch (failure) { if (current === actionSequence.current) { setSourceVerified(false); setConfirmed(false); setError(failure instanceof Error && failure.name !== 'ZodError' ? `${failure.message} Your working correction is kept. Check saved status before retrying.` : 'This correction could not be verified. Your working text has been kept. Check saved status before retrying.'); } }
    finally { running.current = false; if (current === actionSequence.current) setOperation(''); }
  };
  const suggest = () => void run('Preparing local suggestion', async () => { if (!view) return; const current = actionSequence.current, result = await suggestSavedWritingTool(view.source.reference, tool, host); if (current === actionSequence.current) { setWorking(result.text); setProposal(null); setConfirmed(false); setNotice(result.text === view.source.text ? 'No local replacement was suggested. The original remains unchanged.' : 'Local suggestion loaded for review. Nothing has been saved.'); } });
  const preview = () => void run('Preparing comparison', async () => { if (!view) return; const current = actionSequence.current, prepared = await previewSavedWritingTool(view.source.reference, tool, working, host); if (current === actionSequence.current) { setProposal(prepared); setConfirmed(false); } });
  const save = () => void run('Saving correction', async () => { if (!proposal || !confirmed) return; const current = actionSequence.current, saved = await saveSavedWritingTool(proposal, proposal.confirmationHash, host, updateProject); if (current === actionSequence.current) { setSavedAt(saved.updatedAt); setConfirmed(false); } });
  const copy = async () => { try { await navigator.clipboard.writeText(working); setNotice('Working correction copied.'); } catch { setError('Copy was unavailable. Your working text is still here.'); } };
  const download = () => {
    const url = URL.createObjectURL(new Blob([working], { type: 'text/plain;charset=utf-8' })); triggerBrowserDownload(url, `${sanitizeFileName(view?.project.title || 'section')}-${tool}.txt`); window.setTimeout(() => URL.revokeObjectURL(url), 4000); setNotice('Text download started.');
  };
  const title = tool === 'humanizer' ? 'Polish saved wording' : 'Improve a saved section';
  const history = projectId && /^[A-Za-z0-9_-]+$/.test(projectId) ? `${withProjectReviewInput(`/projects/${projectId}`, view?.source.reference.inputId || null)}#project-review-history` : '/projects';
  const sectionLabel = view ? (view.project.type === 'report' ? reportStructure : proposalStructure)[view.source.reference.sectionId]?.sections?.[view.source.reference.componentId]?.title || view.source.sectionTitle : '';
  return <DashboardLayout><WorkspacePage width="wide" className="space-y-6" data-preview="development-saved-writing-tool">
    {view && <ProjectWorkspaceNav project={view.project} active="review" showTitle busy={busy} unsaved={dirty} reviewInputId={view.source.reference.inputId}/>}
    <WorkspacePageHeader eyebrow="Saved-section correction" title={title} description="Local wording assistance. Facts, source support, originality and academic marks are not verified." actions={<><Button variant="outline" className="max-w-full whitespace-normal" disabled={busy} onClick={() => leave(history)}><History size={16}/>Project review history</Button><Button variant="outline" className="max-w-full whitespace-normal" disabled={busy} onClick={() => leave(`/${tool}`)}><PenLine size={16}/>Paste or upload instead</Button></>}/>
    {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" aria-hidden="true"/>{operation || 'Verifying saved section'}...</p>}
    {error && <div ref={errorFocus} tabIndex={-1} className="outline-none"><WorkspaceStatusNote tone="danger" title="Saved-section action not completed" description={error}/></div>}
    {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
    {leaveTarget && !leaving ? <section aria-label="Unsaved correction" className="space-y-4 border-y py-5"><h2 className="font-semibold">Keep your unsaved correction?</h2><p className="text-sm">The saved manuscript and archived original are unchanged.</p><div className="flex flex-wrap gap-3"><Button ref={keep} onClick={() => setLeaveTarget('')}>Keep editing</Button><Button variant="outline" onClick={() => setLeaving(true)}>Discard correction and leave</Button></div></section> : view && <>
      <section className="space-y-3 border-y py-4"><h2 className="break-words font-semibold">{sectionLabel}</h2><p className="text-sm text-muted-foreground">Saved {date(view.source.savedUpdatedAt)} / input {view.source.reference.inputId.slice(0, 10)}</p><WorkspaceStatusNote tone={sourceVerified && view.source.status === 'current' && !savedAt && !error ? 'info' : 'warning'} title={savedAt ? 'Correction saved; this review belongs to the earlier text' : loading || !sourceVerified || error ? 'Saved status not verified' : view.source.status === 'current' ? 'Matches the current saved version' : 'Earlier saved version: read-only'} description={savedAt ? 'The original is preserved. Check the corrected saved version again before treating it as reviewed.' : view.restriction || 'The original remains read-only. Only an explicitly confirmed correction can replace this section.'}/><Button variant="outline" className="max-w-full whitespace-normal" disabled={busy} onClick={() => leave(`/projects/${projectId}/edit?${new URLSearchParams({ section: view.source.reference.sectionId, component: view.source.reference.componentId, reviewInput: view.source.reference.inputId })}`)}><PenLine size={16}/>Open current section editor</Button></section>
      <h2 ref={heading} tabIndex={-1} className="font-semibold outline-none">{savedAt ? 'Saved correction' : proposal ? 'Compare before saving' : 'Original and working correction'}</h2>
      {savedAt ? <WorkspaceTextField id="saved-writing-result" label="Saved correction text" value={proposal?.correction.afterText || working} readOnly style={{ minHeight: '16rem' }}/> : proposal ? <>
        <p className="text-sm text-muted-foreground">Only this section is replaced with plain paragraphs. Its earlier formatting stays in the archived original. Its manual section-review checkbox will be cleared.</p><div className="grid min-w-0 gap-5 lg:grid-cols-2"><WorkspaceTextField id="saved-writing-before" label="Before correction" value={proposal.correction.beforeText} readOnly style={{ minHeight: '18rem' }}/><WorkspaceTextField id="saved-writing-after" label="After correction" value={proposal.correction.afterText} readOnly style={{ minHeight: '18rem' }}/></div>
        <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 shrink-0" disabled={!editable} checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/>I checked the correction and want to replace only this saved section.</label><div className="flex flex-wrap gap-3"><Button disabled={!editable || !confirmed} onClick={save}><Check size={16}/>Confirm and save section</Button><Button variant="outline" disabled={busy} onClick={() => { setProposal(null); setConfirmed(false); setError(''); }}><ArrowLeft size={16}/>Back to editing</Button></div>
      </> : <>
        <div className="grid min-w-0 gap-5 lg:grid-cols-2"><WorkspaceTextField id="saved-writing-original" label="Original saved section" value={view.source.text} readOnly style={{ minHeight: '20rem' }}/><WorkspaceTextField id="saved-writing-working" label="Working correction" value={working} readOnly={view.source.status !== 'current' || !!view.restriction} disabled={busy} onChange={event => { setWorking(event.target.value); setError(''); setConfirmed(false); }} style={{ minHeight: '20rem' }}/></div><div className="flex flex-wrap gap-3"><Button disabled={!editable || !dirty || !working.trim()} onClick={preview}><Check size={16}/>Preview correction</Button><Button variant="outline" disabled={!editable} onClick={suggest}><WandSparkles size={16}/>{tool === 'humanizer' ? 'Suggest wording polish' : 'Suggest clearer wording'}</Button></div>
      </>}
      <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy} onClick={() => leave(savedSourceUseHref(view.source.reference))}><PenLine size={16}/>Check this saved input's source use</Button>
      <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Protected wording and limitations</summary><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{view.checks.warnings.map(warning => <li key={warning}>{warning}</li>)}<li>Pattern checks cannot identify every factual or meaning change. Existing incorrect claims are not certified or corrected.</li></ul></details>
      <div className="flex flex-wrap gap-3 border-t pt-4"><Button variant="outline" disabled={!working || busy} onClick={() => void copy()}><Copy size={16}/>Copy text</Button><Button variant="outline" disabled={!working || busy} onClick={download}><Download size={16}/>Download text</Button><Button variant="outline" disabled={busy} onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/>Check saved status</Button><Button variant="outline" className="max-w-full whitespace-normal" disabled={busy} onClick={() => leave(savedWritingToolHref(tool === 'humanizer' ? 'content-improvement' : 'humanizer', view.source.reference))}><PenLine size={16}/>{tool === 'humanizer' ? 'Open content improvement' : 'Open wording polish'}</Button></div>
    </>}
    {!view && !busy && <Button variant="outline" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/>Retry saved section</Button>}
  </WorkspacePage></DashboardLayout>;
}
