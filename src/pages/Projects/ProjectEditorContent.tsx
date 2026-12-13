import { observeCssHeight } from '@/lib/measuredCssHeight';
import { appendManualCitation, validCitationYear } from '@/lib/manualCitation';
import React from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Check, Pencil, Quote, Save, Wand, X } from "lucide-react";
import parse from "html-react-parser";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { focusMissingStudyField } from '@/lib/studyPreparation';

interface ProjectEditorContentProps {
  isEditing: boolean;
  startEditing: () => void;
  cancelEditing: () => void;
  saveContent: () => void | Promise<void>;
  onSaveProject?: () => void | Promise<void>;
  canSaveProject?: boolean;
  saving?: boolean;
  saveStatus?: string;
  temporaryContent: string;
  setTemporaryContent: (val: string) => void;
  improveWithAI: (action?: string) => void;
  label: string;
  description: string;
  currentValue: string;
  allowAI?: boolean;
  guidance?: React.ReactNode;
  supportingMaterial?: React.ReactNode;
  savedReview?: React.ReactNode;
  canPrevious?: boolean;
  canNext?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  onSaveAndNext?: () => void | Promise<void>;
  isAutoFilled?: boolean;
  isDeferredFinalPage?: boolean;
  allowCitation?: boolean;
  aiActions?: Array<{ id: string; label: string }>;
  busy?: boolean;
  toolsOpen?: boolean;
  generationBlocked?: boolean;
  generationRequirements?: string[];
  onResolveRequirements?: () => void;
  fixedSection?: boolean;
  reviewed?: boolean;
  onReview?: (reviewed: boolean) => void;
  preparation?: React.ReactNode;
  nextLabel?: string;
  sectionKey?: string;
  pageMeta?: {
    pageNumber?: string;
    pageNumberKind: 'none' | 'roman' | 'arabic';
    chapterTitle?: string;
    sectionTitle?: string;
    parentTitle?: string;
    isTitlePage?: boolean;
    isPreliminary?: boolean;
    continuesFromPrevious?: boolean;
  };
}

export const ProjectEditorContent: React.FC<ProjectEditorContentProps> = ({
  isEditing,
  startEditing,
  cancelEditing,
  saveContent,
  onSaveProject, canSaveProject = true, saving = false, saveStatus,
  temporaryContent,
  setTemporaryContent,
  improveWithAI,
  label,
  description,
  currentValue,
  allowAI = true,
  guidance, supportingMaterial, savedReview,
  canPrevious = false,
  canNext = false,
  onPrevious,
  onNext,
  onSaveAndNext,
  isAutoFilled = false,
  isDeferredFinalPage = false,
  allowCitation,
  aiActions = [
    { id: 'draft', label: 'Draft starter' },
    { id: 'improve', label: 'Improve' },
    { id: 'academic', label: 'Make academic' },
    { id: 'shorten', label: 'Shorten' },
    { id: 'uhpab', label: 'Check UHPAB' }
  ],
  pageMeta,
  preparation, nextLabel, sectionKey, toolsOpen = false,
  busy = false, generationBlocked = false, generationRequirements = [], onResolveRequirements, fixedSection = false, reviewed = false, onReview,
}) => {
  const actionBarRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const bar = actionBarRef.current;
    if (bar?.parentElement) return observeCssHeight(bar, bar.parentElement, '--section-actions-height');
  }, []);
  const writingStartRef = React.useRef<HTMLDivElement>(null);
  const preparationRef = React.useRef<HTMLDivElement>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const wasEditing = React.useRef(false);
  const headingId = React.useId();
  const [requirementsRequested, setRequirementsRequested] = React.useState(false);
  const previousSection = React.useRef(sectionKey);
  React.useEffect(() => {
    if (previousSection.current !== sectionKey) {
      previousSection.current = sectionKey;
      setRequirementsRequested(false);
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [sectionKey]);
  const requestDraft = (action = 'draft') => {
    if (generationBlocked) {
      setRequirementsRequested(true);
      onResolveRequirements?.();
      requestAnimationFrame(() => focusMissingStudyField(preparationRef.current));
      return;
    }
    setRequirementsRequested(false);
    improveWithAI(action);
  };
  React.useEffect(() => {
    const finishedEditing = wasEditing.current && !isEditing;
    wasEditing.current = isEditing;
    if (!isEditing && !finishedEditing) return;
    const frame = requestAnimationFrame(() => {
      const target = finishedEditing ? headingRef.current : writingStartRef.current;
      if (finishedEditing) target?.focus({ preventScroll: true });
      target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [isEditing]);

  const isAbstract = /\babstract\b/i.test(label);
  const plainText = (isEditing ? temporaryContent : currentValue)?.replace(/<[^>]*>/g, tag =>
    /^<\/?(?:p|br|li|td|th|div|h[1-6]|tr)\b/i.test(tag) ? ' ' : ''
  ).replace(/&(?:nbsp|#160|#xa0);/gi, ' ').trim() || '';
  const activeHasContent = Boolean(plainText);
  const hasContent = isEditing ? Boolean(currentValue?.trim()) : activeHasContent;
  const words = plainText ? plainText.split(/\s+/).length : 0;
  const showDraftAction = allowAI && !isAutoFilled && !isDeferredFinalPage;
  const showPolishActions = allowAI && hasContent && !isAutoFilled && !isDeferredFinalPage && !fixedSection;
  const polishActions = aiActions.filter((action) => !['draft', 'draftWithBackground'].includes(action.id));
  const pageFooterLabel = pageMeta?.pageNumberKind === 'roman'
    ? `Preliminary page ${pageMeta.pageNumber}`
    : pageMeta?.pageNumberKind === 'arabic'
      ? `Estimated page ${pageMeta.pageNumber}`
      : pageMeta?.pageNumber;

  return (
    <fieldset disabled={busy} aria-labelledby={headingId} className="min-w-0 w-full space-y-3 border-0 p-0 pb-[calc(var(--section-actions-height,10rem)+1rem)] sm:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id={headingId} ref={headingRef} tabIndex={-1} data-section-heading className="project-editor-scroll-target min-w-0 break-words text-xl font-semibold tracking-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{label}</h3>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
          {isEditing ? 'Editing' : reviewed && activeHasContent ? <><Check className="h-4 w-4 text-teal-700" aria-hidden="true" />Reviewed</> : activeHasContent ? 'Ready to review' : isDeferredFinalPage ? 'Finish later' : 'Not started'}
        </span>
      </div>
      {description && <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>}
      {(guidance || supportingMaterial) && (
        <div className="flex flex-wrap items-start gap-x-6 border-y [&>details]:mb-0 [&>details]:min-w-0 [&>details]:border-0 [&>details]:py-0 [&>details[open]]:w-full [&>details[open]]:pb-3 [&_summary]:min-h-11 [&_summary]:py-3">
          {guidance}
          {supportingMaterial}
        </div>
      )}

      <div ref={preparationRef} className="[&:has(>div:empty)]:hidden empty:hidden">{preparation}</div>

      {generationBlocked && <div role={requirementsRequested ? 'alert' : 'status'} className="border-l-2 border-primary pl-4 text-sm">
        <p className="font-medium">Still needed before generation</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">{(generationRequirements.length ? generationRequirements : ['Required study details']).map(need => <li key={need}>{need}</li>)}</ul>
      </div>}

        <div ref={writingStartRef} className="project-editor-scroll-target flex flex-wrap items-center gap-2 [&>button]:px-2 sm:[&>button]:px-4">
          {!isEditing ? (
            <>
              {showDraftAction && !hasContent && (
                <Button onClick={() => requestDraft()} className="min-h-11 gap-2">
                  <Wand className="h-4 w-4" />
                  Generate draft
                </Button>
              )}
              <Button onClick={startEditing} variant={hasContent || !showDraftAction ? "default" : "outline"} className="min-h-11 gap-2">
                <Pencil className="h-4 w-4" />{hasContent ? 'Edit section' : 'Write myself'}
              </Button>
            </>
          ) : (
            <>
              <Button onClick={cancelEditing} variant="outline" className="min-h-11 gap-2">
                <X className="h-4 w-4" />Cancel editing
              </Button>
              {allowCitation && !fixedSection && <InlineCitation key={sectionKey} onInsert={(author, year) => setTemporaryContent(appendManualCitation(temporaryContent, author, year))} />}
            </>
          )}
        </div>

      {(isEditing || showPolishActions || savedReview) && (
        <details key={sectionKey} className="group">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary">More tools</summary>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 flex-wrap gap-1 sm:gap-2">
              {isEditing && <Button variant="outline" size="sm" onClick={saveContent}><Save className="mr-2 h-4 w-4" />Save without moving</Button>}
              {!isEditing && savedReview}
              {!isEditing && showPolishActions && <Button variant="outline" size="sm" onClick={() => requestDraft()}>Regenerate draft</Button>}
              {!isEditing && showPolishActions && polishActions.filter(action => action.id !== 'humanize').map((action) => (
                <Button key={action.id} onClick={() => requestDraft(action.id)} variant="outline" size="sm" className="gap-2 bg-card">
                  <Wand className="h-3.5 w-3.5" />
                  {action.label}
                </Button>
              ))}
            </div>
          </div>
        </details>
      )}

      <div className="rounded-lg bg-slate-100/80 ring-1 ring-border/70 sm:p-4 dark:bg-slate-950/30">
        <div
          className="mx-auto flex min-h-[360px] min-w-0 max-w-[794px] flex-col bg-white px-2 py-3 text-[12pt] leading-[2] text-slate-950 shadow-sm ring-1 ring-slate-200 sm:min-h-[980px] sm:px-12 sm:py-14"
          style={{ fontFamily: '"Times New Roman", Times, serif', lineHeight: 2 }}
        >
          <div className={pageMeta?.isTitlePage ? 'hidden' : isEditing ? 'hidden sm:block sm:min-h-[64px]' : 'min-h-[64px]'}>
            {pageMeta?.chapterTitle && !pageMeta.isTitlePage && (
              <p className="mb-3 text-center text-[12pt] font-bold uppercase tracking-normal">
                {pageMeta.chapterTitle}
              </p>
            )}
            {pageMeta?.parentTitle && <p className="mb-3 text-[12pt] font-bold">{pageMeta.parentTitle}</p>}
            {pageMeta?.sectionTitle && !pageMeta.isTitlePage && (
              <p className={pageMeta.isPreliminary ? "mb-6 text-center text-[12pt] font-bold uppercase" : "mb-4 text-[12pt] font-bold"}>
                {pageMeta.sectionTitle}
              </p>
            )}
          </div>

          <div className="flex-1">
          {isEditing ? (
            <div className="space-y-3">
              <RichTextEditor
                autoFocus
                disabled={busy}
                singleSpaced={isAbstract}
                value={temporaryContent}
                onChange={setTemporaryContent}
                placeholder={`Start writing ${label} here...`}
              />
            </div>
          ) : (
            <div
              className="prose prose-sm max-w-none overflow-x-auto break-words text-left sm:text-justify text-[12pt] leading-[2] [overflow-wrap:anywhere] [&_table]:max-w-full"
              style={{ fontFamily: '"Times New Roman", Times, serif', lineHeight: isAbstract ? 1 : 2 }}
            >
              {hasContent ? (
                parse(currentValue)
              ) : (
                <div className="min-h-[240px] border-t border-dashed border-slate-200" aria-label="Empty section" />
              )}
            </div>
          )}
          </div>
          {!isEditing && pageMeta?.pageNumberKind !== 'none' && pageMeta?.pageNumber && (
            <div className="border-t border-slate-100 pt-4 text-center text-[10pt] text-slate-500">
              {pageFooterLabel}
            </div>
          )}
        </div>
      </div>

      {onReview && <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={reviewed} disabled={!activeHasContent} onChange={event => onReview(event.target.checked)} />I have checked this section's wording, facts and sources.</label>}
      <div ref={actionBarRef} data-workspace-action-bar aria-label="Section save and navigation" hidden={toolsOpen} className="fixed inset-x-0 bottom-0 z-40 space-y-1 border-t bg-background px-2 pt-2 [padding-bottom:max(0.5rem,env(safe-area-inset-bottom))] sm:space-y-2 sm:py-3 sm:sticky sm:inset-x-auto sm:z-20 sm:px-0">
        <div className="flex flex-wrap items-center justify-between gap-1">
          {saveStatus && <p role="status" className="text-xs text-muted-foreground">{saveStatus}</p>}
          {isEditing && <span className="text-xs tabular-nums text-muted-foreground">{words} {words === 1 ? 'word' : 'words'}</span>}
        </div>
        <div className="flex items-center justify-between gap-1 sm:flex-wrap sm:gap-2">
          <Button onClick={onPrevious} variant="ghost" aria-label="Previous section" title="Previous section" className="min-h-11 w-11 shrink-0 gap-2 px-0 sm:w-auto sm:px-4" disabled={!canPrevious}>
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Previous</span>
          </Button>
          <div className="flex min-w-0 flex-wrap gap-1 sm:gap-2">
          {onSaveProject && <Button onClick={onSaveProject} disabled={busy || !canSaveProject} aria-label={saving ? 'Saving project' : 'Save project'} title="Save project without moving" variant="outline" className="min-h-11 gap-1 px-2 sm:gap-2 sm:px-4"><Save className="h-4 w-4" />{saving ? 'Saving...' : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save project</span></>}</Button>}
          <Button onClick={canNext ? (isEditing ? onSaveAndNext : onNext) : saveContent} variant={activeHasContent ? 'default' : 'outline'} className="min-h-11 gap-1 px-2 sm:gap-2 sm:px-4">
            {saving ? 'Saving...' : activeHasContent ? (canNext ? 'Save and Next' : 'Save section') : 'Finish later'}
            {canNext ? <ArrowRight className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          </Button>
          </div>
        </div>
        {canNext && nextLabel && <p className="break-words text-right text-xs text-muted-foreground">Next: {nextLabel}</p>}
      </div>
    </fieldset>
  );
};

function InlineCitation({ onInsert }: { onInsert: (author: string, year: string) => void }) {
  const panel = React.useRef<HTMLDetailsElement>(null);
  const [author, setAuthor] = React.useState('');
  const [year, setYear] = React.useState('');
  return (
    <details ref={panel} className="min-w-0 open:w-full [&_input]:scroll-my-40">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1 rounded-md border px-2 sm:gap-2 sm:px-4 text-sm font-medium">
        <Quote className="h-4 w-4" aria-hidden="true" />Insert citation
      </summary>
      <div className="mt-2 grid gap-3 rounded-md border p-3 text-sm sm:grid-cols-2">
        <p className="sm:col-span-2">This adds a citation at the end of your section. Add the full reference in Sources.</p>
        <label>Author or organisation
          <input className="mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base sm:text-sm" value={author} onChange={event => setAuthor(event.target.value)} />
        </label>
        <label>Year (e.g. 2021 or n.d.)
          <input className="mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base sm:text-sm" value={year} onChange={event => setYear(event.target.value)} />
        </label>
        <Button type="button" className="min-h-11" disabled={!author.trim() || !validCitationYear(year)} onClick={() => {
          onInsert(author, year);
          setAuthor('');
          setYear('');
          if (panel.current) {
            panel.current.open = false;
            panel.current.querySelector('summary')?.focus();
          }
        }}>Add citation</Button>
      </div>
    </details>
  );
}
