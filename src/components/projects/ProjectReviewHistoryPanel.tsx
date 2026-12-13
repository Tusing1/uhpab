import React, { useEffect, useState } from 'react';
import { FileSearch, History, PenLine, RefreshCw, ScanText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { WorkspaceSectionHeader, WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import { createProjectRevisionArchive, type SavedProjectReader } from '@/lib/researchWorkspace/revisionArchive';
import { createSectionReviewStore } from '@/lib/researchWorkspace/sectionReview';
import { loadProjectReviewHistory, type HistoryReviewStatus, type ProjectReviewHistory } from '@/lib/researchWorkspace/projectReviewHistory';
import type { SavedSectionReference } from '@/lib/researchWorkspace/sectionHandoff';
import { createWholeProjectReviewStore, wholeReviewHref } from '@/lib/researchWorkspace/wholeProjectReview';
import { createSavedSourceUseStore, savedSourceUseHref } from '@/lib/researchWorkspace/savedSourceUse';
import { regionalDiplomaPack } from '@/lib/researchWorkspace/curriculumPacks';
import { Label } from '@/components/ui/label';

const archive = createProjectRevisionArchive(), reviews = createSectionReviewStore(), wholeReviews = createWholeProjectReviewStore(), sourceReviews = createSavedSourceUseStore();
const date = (value: string) => new Date(value).toLocaleString('en-UG', { timeZone: 'Africa/Kampala' });
const componentLabel = (value: string) => { const words = value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([a-zA-Z])(\d)/g, '$1 $2'); return words.charAt(0).toUpperCase() + words.slice(1); };
const reviewLabels: Record<HistoryReviewStatus, string> = { current: 'Review of current draft', 'earlier-draft': 'Review of earlier draft', 'guide-changed': 'Guide changed', 'checker-changed': 'Checker changed', 'original-unavailable': 'Original unavailable' };
const unchangedSelection = () => {};
export type HistorySelectionStatus = 'current' | 'earlier-draft' | 'guide-changed' | 'unavailable' | 'checking';

export default function ProjectReviewHistoryPanel({ ownerId, projectId, projectUpdatedAt, refreshVersion = 0, disabled = false, selectedInputId, wholeReviewEnabled = false, readSaved, onOpenInput, onOpenReview, onSelectedStatus = unchangedSelection }: {
  ownerId: string; projectId: string; projectUpdatedAt: string; refreshVersion?: number; disabled?: boolean;
  selectedInputId?: string; wholeReviewEnabled?: boolean; readSaved: SavedProjectReader; onOpenInput: (inputId: string) => void;
  onOpenReview: (reference: SavedSectionReference) => void;
  onSelectedStatus?: (status: HistorySelectionStatus) => void;
}) {
  const [history, setHistory] = useState<ProjectReviewHistory | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [retry, setRetry] = useState(0), [filter, setFilter] = useState('checked');
  useEffect(() => {
    let active = true, request = 0;
    const refresh = async () => {
      const current = ++request;
      setLoading(true); setError(''); onSelectedStatus('checking');
      try {
        const result = await loadProjectReviewHistory({ ownerId, projectId }, archive, reviews, readSaved, regionalDiplomaPack, wholeReviews, sourceReviews);
        if (active && current === request) { setHistory(result); onSelectedStatus(result.versions.find(version => version.inputId === selectedInputId)?.status || 'unavailable'); }
      } catch (failure) {
        if (active && current === request) { setHistory(null); onSelectedStatus('unavailable'); setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'Project history could not be verified. Your writing and earlier receipts are unchanged.'); }
      } finally { if (active && current === request) setLoading(false); }
    };
    const focus = () => { void refresh(); };
    const storage = (event: StorageEvent) => { if (event.key === null || event.key === `projects_${ownerId}`) void refresh(); };
    window.addEventListener('focus', focus); window.addEventListener('storage', storage);
    void refresh();
    return () => { active = false; request++; window.removeEventListener('focus', focus); window.removeEventListener('storage', storage); };
  }, [ownerId, projectId, projectUpdatedAt, refreshVersion, retry, readSaved, selectedInputId, onSelectedStatus]);
  const versions = history?.versions.filter(version => filter === 'all' || filter === 'current' && version.status === 'current' || filter === 'earlier' && version.status !== 'current' || filter === 'checked' && (version.status === 'current' || version.reviews.length || version.wholeReviews.length || version.sourceReviews.length)) || [];
  return <section id="project-review-history" aria-label="Project review history" aria-busy={loading}>
    <WorkspaceSectionHeader id="project-history-heading" title="Project review history" icon={<History size={18}/>} actions={
      <Button variant="outline" disabled={loading || disabled} onClick={() => setRetry(value => value + 1)} className="gap-2"><RefreshCw size={16}/>Reload history</Button>}/>
    <p className="text-sm text-muted-foreground">Structure, section wording and local source-use checks. Not academic marks, verified originality or supervisor approval.</p>
    {loading && <p role="status" className="mt-3 text-sm">Checking saved versions and reviews...</p>}
    {error && <div className="mt-4"><WorkspaceStatusNote tone="danger" title="History not verified" description={error}/></div>}
    {history && <>
      <dl className="my-4 flex flex-wrap gap-6 text-sm">
        <div><dt className="text-muted-foreground">Current-version checks</dt><dd className="mt-1 text-xl font-semibold">{loading ? '...' : history.counts.current}</dd></div>
        <div><dt className="text-muted-foreground">Earlier or changed checks</dt><dd className="mt-1 text-xl font-semibold">{loading ? '...' : history.counts.earlierOrChanged}</dd></div>
        {!!history.counts.unavailable && <div><dt className="text-muted-foreground">Originals unavailable</dt><dd className="mt-1 text-xl font-semibold">{loading ? '...' : history.counts.unavailable}</dd></div>}
      </dl>
      {!loading && history.currentUpdatedAt !== projectUpdatedAt && <WorkspaceStatusNote tone="warning" title="Saved draft changed elsewhere" description="History reflects the saved project. Your open text has not been replaced. Reload saved copies when you are ready."/>}
      {!loading && !history.currentInputPinned && <p className="my-3 text-sm font-medium">The current saved draft has no pinned input. Earlier reviews do not cover it.</p>}
      {!history.versions.length && !loading && <p className="my-4 text-sm text-muted-foreground">No saved inputs in this project's private history yet.</p>}
      {!!history.versions.length && <div className="my-4 grid min-w-0 gap-2"><Label htmlFor="project-history-filter">Show saved versions</Label><select id="project-history-filter" value={filter} onChange={event => setFilter(event.target.value)} className="h-11 w-full min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm"><option value="checked">Checks and the current version</option><option value="all">All saved versions</option><option value="current">Current version only</option><option value="earlier">Earlier or changed versions</option></select></div>}
      {!!history.versions.length && !versions.length && !loading && <p className="my-4 text-sm">No saved versions match this view.</p>}
      <ol className="divide-y">{versions.map(version => <li key={version.inputId} className="py-5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="min-w-0"><p className="break-words text-sm font-semibold">Saved input {version.inputId.slice(0, 10)}</p><p className="mt-1 text-sm text-muted-foreground">Saved {date(version.savedAt)}</p></div>
          <div className="flex flex-wrap items-center gap-3"><span className={`text-sm font-medium ${version.status === 'current' ? 'text-primary' : 'text-muted-foreground'}`}>
            {loading ? 'Checking version...' : version.status === 'current' ? 'Current saved version' : version.status === 'guide-changed' ? 'Guide changed' : 'Earlier saved version'}</span>
            <Button variant={selectedInputId === version.inputId ? 'secondary' : 'outline'} disabled={disabled || loading} onClick={() => onOpenInput(version.inputId)} aria-label={`Open saved input ${version.inputId.slice(0, 10)}`}>Open saved input</Button></div>
        </div>
        {!version.reviews.length && !version.wholeReviews.length && !version.sourceReviews.length && <p className="mt-3 text-sm text-muted-foreground">No checks saved here.</p>}
        {!!(version.reviews.length + version.wholeReviews.length + version.sourceReviews.length) && <ul className="mt-3 space-y-4">
          {version.sourceReviews.map(review => <li key={`source:${review.reference.sectionId}:${review.reference.componentId}:${review.engineVersion}`} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-l-2 pl-3"><div className="min-w-0 flex-1 basis-56"><p className="flex items-start gap-2 text-sm font-semibold"><ScanText size={16} className="mt-0.5 shrink-0" aria-hidden="true"/><span>Local source use: {componentLabel(review.reference.componentId)} / {componentLabel(review.reference.sectionId)}</span></p><p className="mt-1 text-sm">{loading ? 'Checking review...' : reviewLabels[review.status]}</p><p className="mt-1 text-sm text-muted-foreground">{date(review.createdAt)}</p><p className="mt-1 text-sm text-muted-foreground">{review.counts ? `${review.counts.passages} samples / ${review.counts.cues} wording cues / ${review.counts.unmatched} unlisted author-year ${review.counts.unmatched === 1 ? 'key' : 'keys'}. No source database search.` : 'Result needs its matching guide/checker before verification.'}</p></div>{(review.status === 'current' || review.status === 'earlier-draft') && (disabled || loading ? <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled><ScanText size={16}/>Open source-use check</Button> : <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" asChild><Link to={savedSourceUseHref(review.reference)} aria-label={`Open source-use check ${version.inputId.slice(0, 10)} ${review.reference.sectionId} ${review.reference.componentId}`}><ScanText size={16} className="shrink-0"/>Open source-use check</Link></Button>)}</li>)}
          {version.wholeReviews.map(review => <li key={`whole:${review.engineVersion}`} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-l-2 pl-3">
            <div className="min-w-0 flex-1 basis-56"><p className="flex items-start gap-2 text-sm font-semibold"><FileSearch size={16} className="mt-0.5 shrink-0" aria-hidden="true"/><span>Whole {review.documentType}: structure and saved context</span></p><p className="mt-1 text-sm">{loading ? 'Checking review...' : reviewLabels[review.status]}</p><p className="mt-1 text-sm text-muted-foreground">{date(review.createdAt)}</p><p className="mt-1 text-sm text-muted-foreground">{review.counts ? `${review.counts.textPresent} sections with text / ${review.counts.textMissing} without text / ${review.counts.notices} context items and limits` : 'Result needs its matching guide/checker before verification.'}</p></div>
            {(review.status === 'current' || review.status === 'earlier-draft') && (disabled || loading || !wholeReviewEnabled ? <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal text-left" disabled><FileSearch size={16} className="shrink-0"/>Open whole-document check</Button> : <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal text-left" asChild><Link to={wholeReviewHref(review.reference)} aria-label={`Open whole-${review.documentType} check ${version.inputId.slice(0, 10)}`}><FileSearch size={16} className="shrink-0"/>Open whole-document check</Link></Button>)}
          </li>)}
          {version.reviews.map(review => <li key={`section:${review.reference.sectionId}:${review.reference.componentId}:${review.engineVersion}`} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-l-2 pl-3">
          <div className="min-w-0 flex-1 basis-56"><p className="flex items-start gap-2 text-sm font-semibold"><PenLine size={16} className="mt-0.5 shrink-0" aria-hidden="true"/><span>Section wording: {componentLabel(review.reference.componentId)} / {componentLabel(review.reference.sectionId)}</span></p>
            <p className="mt-1 text-sm">{loading ? 'Checking review...' : reviewLabels[review.status]}</p>
            <p className="mt-1 text-sm text-muted-foreground">{date(review.createdAt)}{review.findingsCount === null ? '. Result needs its matching guide/checker before verification.' : ` / ${review.findingsCount} wording findings`}</p>
          </div>
          {(review.status === 'current' || review.status === 'earlier-draft') && <Button variant="outline" disabled={disabled || loading} onClick={() => onOpenReview({ ...review.reference, purpose: 'review' })} aria-label={`Open review ${version.inputId.slice(0, 10)} ${review.reference.sectionId} ${review.reference.componentId}`}>Open review</Button>}
        </li>)}</ul>}
      </li>)}</ol>
      {!!(history.unavailable.length + history.unavailableWhole.length) && <div className="border-t py-4"><h3 className="font-semibold">Original inputs unavailable</h3><ul className="mt-3 space-y-2">{history.unavailable.map(review => <li key={`${review.reference.inputId}:${review.reference.sectionId}:${review.reference.componentId}:${review.engineVersion}`} className="text-sm text-muted-foreground">Section wording: {componentLabel(review.reference.componentId)}, {date(review.createdAt)}. Its original input cannot be verified; no review result is shown.</li>)}{history.unavailableWhole.map(review => <li key={`whole:${review.reference.inputId}:${review.engineVersion}`} className="text-sm text-muted-foreground">Whole {review.documentType}, {date(review.createdAt)}. Its original input cannot be verified; no review result is shown.</li>)}</ul></div>}
      {!wholeReviewEnabled && history.versions.some(version => version.wholeReviews.length) && <p className="mt-3 text-sm text-muted-foreground">Whole-document review is not enabled in this preview.</p>}
      {!!history.unavailableSource.length && <div className="border-t py-4"><h3 className="font-semibold">Source-use inputs unavailable</h3><ul className="mt-3 space-y-2">{history.unavailableSource.map(review => <li key={`${review.reference.inputId}:${review.reference.sectionId}:${review.reference.componentId}:${review.engineVersion}`} className="text-sm text-muted-foreground">Local source use: {componentLabel(review.reference.componentId)}, {date(review.createdAt)}. The original cannot be verified; no result is shown.</li>)}</ul></div>}
    </>}
  </section>;
}
