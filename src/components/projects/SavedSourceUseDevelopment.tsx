import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Download, History, Loader2, PenLine, RefreshCw, ScanText } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { createSectionReviewStore } from '@/lib/researchWorkspace/sectionReview';
import { localOverviewHistoryReader } from '@/lib/researchWorkspace/projectOverviewHistory';
import { checkSavedSourceUse, createSavedSourceUseStore, openSavedSourceUse, savedSourceUseReference, savedSourceUseText, type SavedSourceUseView } from '@/lib/researchWorkspace/savedSourceUse';
import { savedWritingToolHref } from '@/lib/researchWorkspace/savedWritingTool';
import { withProjectReviewInput } from '@/lib/projectWorkspaceNavigation';
import { sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import { WorkspaceEmptyState, WorkspaceSectionHeader, WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ProjectWorkspaceNav } from './ProjectWorkspaceNav';

const archive = createProjectRevisionArchive(), reviews = createSectionReviewStore(), sourceUse = createSavedSourceUseStore();
const date = (value: string) => new Date(value).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' });
const labels = { common: 'Common wording: neutral', 'citation-cue': 'Citation-like cue', review: 'Review source use', 'no-cue': 'No configured cue' };
const tones = { common: 'border-l-slate-400 bg-slate-50', 'citation-cue': 'border-l-blue-500 bg-blue-50', review: 'border-l-amber-500 bg-amber-50', 'no-cue': 'border-l-slate-200 bg-white' };
export default function SavedSourceUseDevelopment() {
  const { user } = useAuth(), location = useLocation(), navigate = useNavigate(), ownerId = user?.id || '', projectId = new URLSearchParams(location.search).get('projectId') || '';
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, projectId, { getItem: key => window.localStorage.getItem(key) }), [ownerId, projectId]);
  const host = useMemo(() => ({ ownerId, projectId, archive, reviews, sourceUse, readSaved }), [ownerId, projectId, readSaved]);
  const [view, setView] = useState<SavedSourceUseView | null>(null), [loading, setLoading] = useState(true), [operation, setOperation] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState(''), [refresh, setRefresh] = useState(0), [filter, setFilter] = useState('all');
  const generation = useRef(0), actions = useRef(0), running = useRef(false), errorFocus = useRef<HTMLDivElement | null>(null);
  const busy = loading || !!operation, verified = !!view && !busy && !error;
  useEffect(() => { const sequence = actions; return () => { sequence.current++; }; }, []);
  useEffect(() => {
    const focus = () => setRefresh(v => v + 1), storage = (event: StorageEvent) => { if (event.key === null || event.key === `projects_${ownerId}`) setRefresh(v => v + 1); };
    window.addEventListener('focus', focus); window.addEventListener('storage', storage);
    return () => { window.removeEventListener('focus', focus); window.removeEventListener('storage', storage); };
  }, [ownerId]);
  useEffect(() => {
    let active = true; const sequence = generation, current = ++sequence.current; setLoading(true); setError('');
    void Promise.resolve().then(() => openSavedSourceUse(savedSourceUseReference(location.search), host)).then(opened => { if (active && current === sequence.current) setView(opened); }).catch(failure => { if (active && current === sequence.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'The saved source-use link or result could not be verified. No other document was substituted.'); }).finally(() => { if (active && current === sequence.current) setLoading(false); });
    return () => { active = false; sequence.current++; };
  }, [host, location.search, refresh]);
  useEffect(() => { if (error) errorFocus.current?.focus(); }, [error]);
  const run = async (label: string, action: () => Promise<void>) => {
    if (running.current || busy) return; running.current = true; const current = ++actions.current; setOperation(label); setError(''); setNotice('');
    try { await action(); } catch (failure) { if (current === actions.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'This saved-source action could not be verified. Nothing was replaced.'); }
    finally { running.current = false; if (current === actions.current) setOperation(''); }
  };
  const check = () => void run('Checking saved source use', async () => { const current = actions.current, opened = await checkSavedSourceUse(savedSourceUseReference(location.search), host); if (current === actions.current) { setView(opened); setNotice('Local source-use check saved for this input. No manuscript changes or originality score.'); } });
  const download = () => void run('Preparing text report', async () => {
    if (!view) return; const current = actions.current, opened = await openSavedSourceUse(view.source.reference, host); if (current !== actions.current) return; setView(opened);
    const text = savedSourceUseText(opened), url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })); triggerBrowserDownload(url, `${sanitizeFileName(opened.project.title)}-saved-source-use.txt`); window.setTimeout(() => URL.revokeObjectURL(url), 4000); setNotice('Source-use text report download started.');
  });
  const improve = (tool: 'content-improvement' | 'humanizer') => void run('Verifying correction input', async () => {
    if (!view) return; const current = actions.current, opened = await openSavedSourceUse(view.source.reference, host); if (current !== actions.current) return; setView(opened);
    if (opened.source.status !== 'current' || !opened.wordingReviewAvailable) throw new Error('Open and review the current section in project history before using its writing tools. Earlier results remain read-only.');
    navigate(savedWritingToolHref(tool, { ...opened.source.reference, purpose: 'improve' }));
  });
  const reference = view?.source.reference, history = /^[A-Za-z0-9_-]+$/.test(projectId) ? `${withProjectReviewInput(`/projects/${projectId}`, reference?.inputId || null)}#project-review-history` : '/projects';
  const sectionTitle = view && reference ? (view.project.type === 'report' ? reportStructure : proposalStructure)[reference.sectionId]?.sections?.[reference.componentId]?.title || view.source.sectionTitle : '';
  const receipt = view?.receipt, passages = receipt?.passages.filter(p => filter === 'all' || p.category === filter) || [];
  return <DashboardLayout><WorkspacePage width="wide" className="space-y-6" data-preview="development-saved-source-use">
    {view && <ProjectWorkspaceNav project={view.project} active="review" showTitle busy={busy} reviewInputId={reference?.inputId}/>}
    <WorkspacePageHeader eyebrow="Saved-version source use" title="Check saved source use" description="Local wording sample and author-year reference-key alignment. No source databases are searched; this is not a plagiarism or originality score." actions={<><Button className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy || !view || view.source.status !== 'current'} onClick={check}><ScanText size={16}/>Run local source-use check</Button><Button variant="outline" disabled={busy} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={16}/>Reload saved check</Button></>}/>
    {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="animate-spin" aria-hidden="true"/>{operation || 'Verifying saved input and result'}...</p>}
    {error && <div ref={errorFocus} tabIndex={-1} className="outline-none"><WorkspaceStatusNote tone="danger" title="Source-use check not verified" description={error}/></div>}
    {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
    {view && <>
      <section className="space-y-3 border-y py-4"><h2 className="break-words font-semibold">{sectionTitle}</h2><p className="text-sm text-muted-foreground">Saved {date(view.source.savedUpdatedAt)} / input {view.source.reference.inputId.slice(0, 10)}</p><WorkspaceStatusNote tone={verified && view.source.status === 'current' ? 'info' : 'warning'} title={!verified ? 'Saved input not verified yet' : view.source.status !== 'current' ? 'Earlier saved version: read-only result' : receipt ? 'Check of the current saved version' : 'Current saved input; no check recorded here'} description={receipt ? `Checked ${date(receipt.checkedAt)}. This result stays attached to its original text and reference context.` : 'Starting a check is explicit. No manuscript or review checklist will be changed.'}/></section>
      {view.checkerChanged && <WorkspaceStatusNote tone="warning" title="Earlier checker result not reused" description="The earlier checker is retained in history. Run a local check of the current saved input with the current checker."/>}
      {!receipt && !busy && <WorkspaceEmptyState title="No current-checker result for this input" description="The local wording sample covers at most the first 14 qualifying passages. Author-year key alignment uses the saved section and its saved reference list."/>}
      {receipt && <>
        <p className="text-sm text-muted-foreground">{receipt.scope}</p><dl className="flex flex-wrap gap-6 border-y py-4 text-sm"><div><dt>Sampled passages</dt><dd className="mt-1 text-xl font-semibold">{receipt.counts.passages}</dd></div><div><dt>Sampled wording cues</dt><dd className="mt-1 text-xl font-semibold">{receipt.counts.cues}</dd></div><div><dt>Author-year keys without listed references</dt><dd className="mt-1 text-xl font-semibold">{receipt.counts.unmatched}</dd></div></dl>
        <section aria-label="Sampled source-use passages"><WorkspaceSectionHeader title="Sampled passages"/><div className="my-4 grid min-w-0 gap-2"><Label htmlFor="saved-source-use-filter">Show samples</Label><select id="saved-source-use-filter" className="h-11 w-full min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All samples</option><option value="review">Wording cues needing judgment</option><option value="citation-cue">Citation-like cues</option><option value="common">Common wording</option><option value="no-cue">No configured cue</option></select></div>{!passages.length && <p className="text-sm">No samples in this view. This is not originality clearance; shorter or later passages may not be sampled.</p>}<ol className="space-y-3">{passages.map(p => <li key={p.number} className={`min-w-0 space-y-2 border-l-4 p-4 ${tones[p.category]}`}><h3 className="break-words text-sm font-semibold">Sample {p.number}: {labels[p.category]}</h3><blockquote className="whitespace-pre-wrap break-words text-sm leading-6">{p.text}</blockquote><p className="break-words text-sm text-muted-foreground">{p.detail}</p></li>)}</ol></section>
        <section aria-label="Saved reference-key alignment"><WorkspaceSectionHeader title="Author-year key alignment"/><p className="my-3 text-sm text-muted-foreground">Detected keys across this saved section, not verified publications or claim support. Numeric citations and other styles are not assessed.</p>{!receipt.citations.length && <p className="text-sm">No author-year keys detected. This is not proof that citations are unnecessary or complete.</p>}<ul className="divide-y">{receipt.citations.map(c => <li key={c.key} className="py-3"><p className="break-words text-sm font-medium">{c.text}</p><p className={`mt-1 text-sm ${c.listed ? 'text-muted-foreground' : 'text-amber-800'}`}>{c.listed ? 'A matching key is listed; source existence and support remain unverified.' : 'No matching key detected in this version\'s reference list.'}</p></li>)}</ul></section>
      </>}
      <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Saved section text</summary><WorkspaceTextField id="source-use-original" label="Read-only saved source text" value={view.source.text} readOnly style={{ minHeight: '18rem' }}/></details>
      {!view.wordingReviewAvailable && <p className="text-sm text-muted-foreground">A saved section wording review is required before opening the correction tools. Open the saved input in project history to review it.</p>}
      <div className="flex flex-wrap gap-3 border-t pt-4"><Button variant="outline" disabled={!verified || !receipt} onClick={download}><Download size={16}/>Download text report</Button><Button variant="outline" disabled={!verified || view.source.status !== 'current' || !view.wordingReviewAvailable} onClick={() => improve('content-improvement')}><PenLine size={16}/>Improve saved section</Button><Button variant="outline" disabled={!verified || view.source.status !== 'current' || !view.wordingReviewAvailable} onClick={() => improve('humanizer')}><PenLine size={16}/>Polish saved wording</Button></div>
    </>}
    <div className="flex flex-wrap gap-3"><Button variant="outline" asChild><Link to={history}><History size={16}/>Project review history</Link></Button><Button variant="outline" asChild><Link to="/plagiarism-checker"><PenLine size={16}/>Paste or upload instead</Link></Button></div>
  </WorkspacePage></DashboardLayout>;
}
