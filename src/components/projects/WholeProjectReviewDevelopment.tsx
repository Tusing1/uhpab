import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FileSearch, History, Loader2, PenLine, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/contexts/ProjectContext';
import type { Project } from '@/types';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { localOverviewHistoryReader } from '@/lib/researchWorkspace/projectOverviewHistory';
import { createWholeProjectReviewStore, openWholeProjectReview, reviewCurrentSavedProject, wholeReviewHref, wholeReviewReferenceFromSearch, wholeReviewProjectId, type WholeProjectCheck, type WholeProjectReviewView } from '@/lib/researchWorkspace/wholeProjectReview';
import { withProjectReviewInput } from '@/lib/projectWorkspaceNavigation';
import { runtimeConfig } from '@/lib/runtimeConfig';
import type { ReportWordingComponent } from '@/lib/researchWorkspace/reportWording';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { ProjectWorkspaceNav } from './ProjectWorkspaceNav';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import { WorkspaceEmptyState, WorkspaceSectionHeader, WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const archive = createProjectRevisionArchive(), store = createWholeProjectReviewStore();
const ObjectiveFindingsDevelopment = React.lazy(() => import('./ObjectiveFindingsDevelopment'));
const ReportWordingDevelopment = React.lazy(() => import('./ReportWordingDevelopment'));
const date = (value: string) => new Date(value).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' });
const statusLabels: Record<WholeProjectCheck['status'], string> = { 'text-present': 'Text present', 'text-missing': 'No saved text', recorded: 'Recorded', 'needs-attention': 'Needs attention', 'not-verified': 'Not verified' };
const actionLabel = (check: WholeProjectCheck) => check.action === 'findings' ? 'Reconcile findings' : check.action === 'report-wording' ? 'Review wording' : check.action === 'overview' ? 'Open project' : 'Open section';
type Modal = { kind: 'findings'; project: Project } | { kind: 'wording'; project: Project; component: ReportWordingComponent };

export default function WholeProjectReviewDevelopment() {
  const { user } = useAuth(), { projects, isLoading } = useProjects(), location = useLocation(), navigate = useNavigate();
  const ownerId = user?.id || '', projectId = wholeReviewProjectId(location.search) || '';
  const displayed = projects.find(project => project.id === projectId && project.userId === ownerId);
  const [view, setView] = useState<WholeProjectReviewView | null>(null), [latest, setLatest] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true), [operation, setOperation] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0), [filter, setFilter] = useState('attention'), [modal, setModal] = useState<Modal | null>(null);
  const sequence = useRef(0), loadSequence = useRef(0), running = useRef(false), opener = useRef<HTMLElement | null>(null), returnFocus = useRef(false), heading = useRef<HTMLElement | null>(null), errorFocus = useRef<HTMLDivElement | null>(null);
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, projectId, { getItem: key => window.localStorage.getItem(key) }), [ownerId, projectId]);
  const host = useMemo(() => ({ ownerId, projectId, archive, store, readSaved }), [ownerId, projectId, readSaved]);
  const busy = loading || !!operation, verified = !!view && !busy && !error;
  useEffect(() => { const generation = sequence; return () => { generation.current++; }; }, []);
  useEffect(() => {
    const focus = () => setRefresh(value => value + 1), storage = (event: StorageEvent) => { if (event.key === null || event.key === `projects_${ownerId}`) setRefresh(value => value + 1); };
    window.addEventListener('focus', focus); window.addEventListener('storage', storage);
    return () => { window.removeEventListener('focus', focus); window.removeEventListener('storage', storage); };
  }, [ownerId]);
  useEffect(() => {
    if (isLoading) return;
    let active = true; const generation = loadSequence, current = ++generation.current;
    setLoading(true); setError(''); setNotice('');
    void (async () => {
      if (!ownerId || !projectId || !displayed) throw new Error('This saved project is unavailable in the current account.');
      if (new URLSearchParams(location.search).has('reviewInput')) {
        const opened = await openWholeProjectReview(wholeReviewReferenceFromSearch(location.search), host);
        if (active && current === generation.current) { setView(opened); setLatest(opened.latestProject); }
      } else {
        const saved = await readSaved({ ownerId, projectId });
        if (!saved || saved.userId !== ownerId || saved.id !== projectId) throw new Error('This saved project is unavailable in the current account.');
        if (active && current === generation.current) { setLatest(saved); setView(null); }
      }
    })().catch(failure => { if (active && current === generation.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'This saved-version link or result could not be verified. No current draft was substituted.'); }).finally(() => { if (active && current === generation.current) setLoading(false); });
    return () => { active = false; generation.current++; };
  }, [ownerId, projectId, displayed, isLoading, location.search, host, readSaved, refresh]);
  useEffect(() => { if (error) errorFocus.current?.focus(); }, [error]);
  useEffect(() => { if (!modal && !loading && !operation && returnFocus.current) { returnFocus.current = false; if (error) errorFocus.current?.focus(); else if (opener.current?.isConnected && !opener.current.matches(':disabled')) opener.current.focus(); else heading.current?.focus(); } }, [modal, loading, operation, error]);
  const run = async (label: string, action: (current: number) => Promise<void>) => {
    if (running.current || busy) return;
    running.current = true; const current = ++sequence.current; setOperation(label); setError('');
    try { await action(current); }
    catch (failure) { if (current === sequence.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'The saved-version action could not be confirmed. Your manuscript is unchanged.'); }
    finally { running.current = false; if (current === sequence.current) setOperation(''); }
  };
  const review = () => void run('Checking the current saved version', async current => {
    const opened = await reviewCurrentSavedProject(host);
    if (current === sequence.current) { setView(opened); setLatest(opened.latestProject); setNotice('Local check saved for this exact version. No academic marks or factual approval were awarded.'); toast.success('Saved-version check complete', { description: 'Local structure checks only. Your manuscript is unchanged.' }); navigate(wholeReviewHref(opened.reference), { replace: true }); }
  });
  const act = (check: WholeProjectCheck) => void run('Checking the correction source', async current => {
    if (!view) return;
    const opened = await openWholeProjectReview(view.reference, host);
    if (current !== sequence.current) return;
    setView(opened); setLatest(opened.latestProject);
    if (opened.status !== 'current' || !opened.receipt) throw new Error('These findings belong to an earlier saved version. Review the current saved version before correcting from it.');
    const selected = opened.receipt.checks.find(item => item.id === check.id);
    if (!selected) throw new Error('This correction target is not part of the saved check.');
    const input = opened.reference.inputId;
    if (selected.action === 'findings') setModal({ kind: 'findings', project: opened.latestProject });
    else if (selected.action === 'report-wording' && ['discussionOfFindings', 'conclusions'].includes(selected.componentId)) setModal({ kind: 'wording', project: opened.latestProject, component: selected.componentId as ReportWordingComponent });
    else if (selected.action === 'overview') navigate(withProjectReviewInput(`/projects/${projectId}`, input));
    else navigate(`/projects/${projectId}/edit?${new URLSearchParams({ section: selected.sectionId, component: selected.componentId, reviewInput: input })}`);
  });
  const closeModal = () => { returnFocus.current = true; setLoading(true); setModal(null); setRefresh(value => value + 1); };
  const history = (view?.history || []).filter((header, index, all) => all.findIndex(item => item.inputId === header.inputId) === index);
  const checks = view?.receipt?.checks.filter(check => filter === 'all' || filter === 'attention' && ['text-missing', 'needs-attention'].includes(check.status) || filter === 'provided' && ['text-present', 'recorded'].includes(check.status) || filter === 'notices' && check.status === 'not-verified') || [];
  const project = latest || displayed;
  return <DashboardLayout><WorkspacePage width="wide" className="space-y-6" data-preview="development-whole-project-review">
    {project && <ProjectWorkspaceNav project={project} active="review" showTitle busy={busy || !!modal}/>}
    <WorkspacePageHeader ref={heading} tabIndex={-1} className="outline-none" eyebrow="Saved-version review" title="Check saved research" description="Local structure and saved-evidence checks. Not marking-guide grades, verified originality, factual verification or school approval." actions={<><Button disabled={busy || !displayed || !!modal} onClick={review}><FileSearch size={16}/>{operation ? 'Reviewing saved version...' : 'Review current saved version'}</Button><Button variant="outline" disabled={busy || !!modal} onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16}/>Reload saved check</Button></>}/>
    {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" aria-hidden="true"/>{operation || 'Verifying the saved input and result'}...</p>}
    {error && <div ref={errorFocus} tabIndex={-1} className="outline-none"><WorkspaceStatusNote tone="danger" title="Saved review not verified" description={error}/></div>}
    {notice && !busy && <p role="status" className="text-sm font-medium">{notice}</p>}
    {!view && !busy && !error && <WorkspaceEmptyState icon={<FileSearch size={20}/>} title="No saved version selected" description="The check includes saved manuscript text only. Unsaved writing, prefilled pages, image contents, layout and page numbering are not included."/>}
    {view && <>
      <WorkspaceStatusNote tone={verified && view.status === 'current' ? 'info' : 'warning'} title={!verified ? 'Saved input is not verified yet' : view.status === 'current' ? view.receipt ? 'This check belongs to the current saved version' : 'This saved input matches the current version' : view.status === 'guide-changed' ? 'This saved input uses an earlier guide' : 'This check belongs to an earlier saved version'} description={`Project saved ${date(view.savedAt)}${view.receipt ? `. Check recorded ${date(view.receipt.checkedAt)}` : '. No result from the current local checker is recorded for this input.'}${view.status !== 'current' ? ' The original remains read-only; review the current saved version before acting on findings.' : ''}`}/>
      {!!history.length && <div className="grid min-w-0 gap-2"><Label htmlFor="whole-review-version">Saved review version</Label><select id="whole-review-version" className="h-11 min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm" value={view.reference.inputId} disabled={busy || !!modal} onChange={event => navigate(wholeReviewHref({ projectId, inputId: event.target.value }))}>{!history.some(header => header.inputId === view.reference.inputId) && <option value={view.reference.inputId}>Selected archived input, no current check</option>}{history.map(header => <option key={header.inputId} value={header.inputId}>Checked {date(header.checkedAt)} / {header.inputId.slice(0, 8)}</option>)}</select></div>}
      {view.checkerChanged && <WorkspaceStatusNote tone="warning" title="An earlier checker was used" description="The earlier checker result is not reused as a current check. Review the current saved version with the current checker."/>}
      {view.receipt && <>
        <dl className="flex flex-wrap gap-6 border-y py-4 text-sm"><div><dt className="text-muted-foreground">Sections with saved text</dt><dd className="mt-1 text-xl font-semibold">{view.receipt.counts.textPresent}</dd></div><div><dt className="text-muted-foreground">Sections without saved text</dt><dd className="mt-1 text-xl font-semibold">{view.receipt.counts.textMissing}</dd></div><div><dt className="text-muted-foreground">Context and limits</dt><dd className="mt-1 text-xl font-semibold">{view.receipt.counts.notices}</dd></div></dl>
        <section aria-labelledby="whole-review-findings"><WorkspaceSectionHeader id="whole-review-findings" title="Saved-version findings"/><div className="my-4 grid min-w-0 gap-2"><Label htmlFor="whole-review-filter">Show</Label><select id="whole-review-filter" value={filter} onChange={event => setFilter(event.target.value)} className="h-11 min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm"><option value="attention">Missing text and items needing attention</option><option value="all">All checks</option><option value="provided">Saved text and recorded context</option><option value="notices">Unverified items and limits</option></select></div>
          {!checks.length && <p className="text-sm">No items in this view. This is not academic or originality clearance.</p>}
          <ul className="divide-y">{checks.map(check => <li key={check.id} className="space-y-2 py-4"><div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-semibold">{check.label}</h3><p className="mt-1 text-sm font-medium text-muted-foreground">{statusLabels[check.status]}</p></div><Button variant="outline" aria-label={`${actionLabel(check)}: ${check.label}`} className="max-w-full whitespace-normal" disabled={!verified || view.status !== 'current' || !!modal} onClick={event => { opener.current = event.currentTarget; act(check); }}><PenLine size={16}/>{actionLabel(check)}</Button></div><p className="break-words text-sm text-muted-foreground">{check.detail}</p>{check.quote && <blockquote className="break-words border-l-2 pl-3 text-sm">{check.quote}</blockquote>}</li>)}</ul>
        </section>
      </>}
      {view.text && <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Saved manuscript text</summary><WorkspaceTextField id="whole-review-manuscript" label="Read-only manuscript from this saved version" value={view.text} readOnly className="mt-3" style={{ minHeight: '18rem' }}/></details>}
    </>}
    {projectId && <div className="flex flex-wrap gap-3"><Button variant="outline" asChild><Link to={withProjectReviewInput(`/projects/${projectId}`, view?.reference.inputId || null)}>Back to project</Link></Button>{runtimeConfig.projectReviewHistory && <Button variant="outline" disabled={busy || !!modal} onClick={() => navigate(`${withProjectReviewInput(`/projects/${projectId}`, view?.reference.inputId || null)}#project-review-history`)}><History size={16}/>Project review history</Button>}</div>}
    {modal?.kind === 'findings' && <React.Suspense fallback={<p role="status">Opening findings...</p>}><ObjectiveFindingsDevelopment project={modal.project} ownerId={ownerId} onClose={closeModal}/></React.Suspense>}
    {modal?.kind === 'wording' && <React.Suspense fallback={<p role="status">Opening wording correction...</p>}><ReportWordingDevelopment key={`${modal.project.id}:${modal.component}`} project={modal.project} ownerId={ownerId} initialComponent={modal.component} onClose={closeModal} onFindings={() => setModal({ kind: 'findings', project: modal.project })}/></React.Suspense>}
  </WorkspacePage></DashboardLayout>;
}
