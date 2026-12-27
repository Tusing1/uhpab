import OpeningLength from '@/components/research/OpeningLength';
import { manuscriptProseMetrics } from '@/lib/manuscriptContent';
import { sectionDraftBudget } from '@/lib/sectionDraftBudgets';
import { citationAudit, citationLabel } from '@/lib/studentPlan';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { observeCssHeight } from '@/lib/measuredCssHeight';
import { appendManualCitation, validCitationYear } from '@/lib/manualCitation';
import React from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, CircleHelp, FileText, Lightbulb, Maximize2, Minimize2, Pencil, Quote, Save, Wand, X } from "lucide-react";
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
  sectionTools?: React.ReactNode;
  correction?: React.ReactNode;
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
  checkPrompt?: string;
  lengthHint?: string;
  referenceText?: string;
  evidenceExpected?: boolean;
  onReferences?: () => void;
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
  guidance, sectionTools, correction, supportingMaterial, savedReview,
  canPrevious = false,
  canNext = false,
  onPrevious,
  onNext,
  onSaveAndNext,
  isAutoFilled = false,
  isDeferredFinalPage = false,
  allowCitation, checkPrompt, lengthHint, referenceText = "", evidenceExpected, onReferences,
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
  const draftHeaderRef = React.useRef<HTMLDivElement>(null);
  const writingStartRef = React.useRef<HTMLDivElement>(null);
  const preparationRef = React.useRef<HTMLDivElement>(null);

  const [guideOpen, setGuideOpen] = React.useState(false);
  const [pageView, setPageView] = React.useState(false);
  const guideId = React.useId();
  const revisionId = React.useId();
  const [revising, setRevising] = React.useState(false);
  React.useEffect(() => { setRevising(false); }, [sectionKey, isEditing]);
  const guideButton = React.useRef<HTMLButtonElement>(null);
  const [focusKey,setFocusKey] = React.useState<string | null>(null);
  const focused = isEditing && !toolsOpen && focusKey === (sectionKey || label);
  const wasFocused = React.useRef(false);
  React.useEffect(() => {
    const leavingFocus = wasFocused.current && !focused;
    wasFocused.current = focused;
    if (!focused) {
      setFocusKey(null);
      if (!isEditing || !leavingFocus || toolsOpen) return;
    }
    const exit = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setFocusKey(null);
    };
    const frame = requestAnimationFrame(() => {
      const body = draftHeaderRef.current?.closest('fieldset')?.querySelector<HTMLElement>('.draft-body [contenteditable=true]');
      body?.focus({preventScroll:true});
      // Restoring the project header changes the height of the sticky toolbar.
      const caret = window.getSelection();
      const bounds = caret?.rangeCount && body?.contains(caret.anchorNode) ? caret.getRangeAt(0).getBoundingClientRect() : null;
      if (bounds?.height && body && body.getBoundingClientRect().top < -20) {
        const bar = actionBarRef.current?.getBoundingClientRect().top || window.innerHeight;
        const edge = (body.previousElementSibling?.getBoundingClientRect().bottom || 0) + 12;
        if (bounds.top < edge || bounds.bottom > bar - 12) window.scrollBy(0, bounds.top - (edge + bar) / 2);
      } else {
        writingStartRef.current?.scrollIntoView({block:'start'});
      }
    });
    if (focused) window.addEventListener('keydown', exit);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', exit); };
  }, [focused, isEditing, toolsOpen]);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const wasEditing = React.useRef(false);
  const headingId = React.useId();
  const [requirementsRequested, setRequirementsRequested] = React.useState(false);
  const previousSection = React.useRef(sectionKey);
  React.useEffect(() => {
    if (previousSection.current !== sectionKey) {
      previousSection.current = sectionKey;
      setGuideOpen(false);
      setPageView(false);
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
    if (isEditing) {
      setGuideOpen(false);
      setPageView(false);
    }
    wasEditing.current = isEditing;
    if (!isEditing && !finishedEditing) return;
    const frame = requestAnimationFrame(() => {
      const target = finishedEditing ? draftHeaderRef.current : writingStartRef.current;
      if (finishedEditing) headingRef.current?.focus({ preventScroll: true });
      target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [isEditing]);

  const numbered = label.match(/^(\d+(?:\.\d+)*\.?)\s+(.+)$/);
  const isAbstract = /\babstract\b/i.test(label);
  const plainText = (isEditing ? temporaryContent : currentValue)?.replace(/<[^>]*>/g, tag =>
    /^<\/?(?:p|br|li|td|th|div|h[1-6]|tr)\b/i.test(tag) ? ' ' : ''
  ).replace(/&(?:nbsp|#160|#xa0);/gi, ' ').trim() || '';
  const citationText = React.useDeferredValue(isEditing ? temporaryContent : currentValue);
  const audit = React.useMemo(() => allowCitation || evidenceExpected
    ? citationAudit(stripHtmlWithBreaks(citationText || ''), stripHtmlWithBreaks(referenceText)) : null,
    [allowCitation, evidenceExpected, citationText, referenceText]);
  const activeHasContent = Boolean(plainText);
  const hasContent = isEditing ? Boolean(currentValue?.trim()) : activeHasContent;
  const [chapter,component]=(sectionKey||'').split('.');
  const incompleteCover = component === 'titlePage' && plainText.includes('[[');
  const budget=sectionDraftBudget(chapter,component);
  const counts=React.useMemo(()=>manuscriptProseMetrics(citationText||''),[citationText]);
  const over=budget && (counts.words>budget.maxWords || counts.characters>budget.maxCharacters);
  const words = plainText ? plainText.split(/\s+/).length : 0;
  const showDraftAction = allowAI && !isAutoFilled && !isDeferredFinalPage;
  const showPolishActions = allowAI && hasContent && !isAutoFilled && !isDeferredFinalPage && !fixedSection;
  const polishActions = aiActions.filter((action) => !['draft', 'draftWithBackground'].includes(action.id));
  const paper = !isEditing && hasContent && (pageView || !!pageMeta?.isTitlePage);
  const stage = isEditing ? 1 : activeHasContent ? 2 : 0;
  const prompt = !isEditing && checkPrompt ? checkPrompt : description;
  const pageFooterLabel = pageMeta?.pageNumberKind === 'roman'
    ? `Preliminary page ${pageMeta.pageNumber}`
    : pageMeta?.pageNumberKind === 'arabic'
      ? `Estimated page ${pageMeta.pageNumber}`
      : pageMeta?.pageNumber;

  return (
    <fieldset disabled={busy} data-writing-focus={focused || undefined} aria-labelledby={headingId} className="min-w-0 w-full space-y-3 border-0 p-0 pb-[calc(var(--section-actions-height,10rem)+1rem)] sm:pb-0">
      <div hidden={focused} className="section-specific-tools empty:hidden">{sectionTools}</div>
      <div className="writing-desk">
        <div className="draft-header project-editor-scroll-target" ref={draftHeaderRef}>
          <div className="draft-status">
            {numbered && <span aria-hidden="true" className="draft-number">Section {numbered[1]}</span>}
            <span className="inline-flex items-center gap-1.5" data-checked={reviewed && activeHasContent}>
              {reviewed && activeHasContent && !isEditing ? <CheckCircle2 size={15} aria-hidden="true" /> : <span className="draft-dot" aria-hidden="true" />}
              {isEditing ? 'Editing' : incompleteCover ? 'Add cover details' : reviewed && activeHasContent ? 'Reviewed' : activeHasContent ? 'Ready to review' : isDeferredFinalPage ? 'Finish later' : 'Not started'}
            </span>
          </div>
          <h3 id={headingId} ref={headingRef} tabIndex={-1} data-section-heading className="project-editor-scroll-target focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {numbered && <span className="sr-only">{numbered[1]} </span>}{numbered?.[2] || label}
          </h3>
          <div hidden={focused} ref={preparationRef} className="[&:has(>div:empty)]:hidden empty:hidden">{preparation}</div>

          {!focused && generationBlocked && !requirementsRequested && <p className="text-sm text-muted-foreground">Still needed before generation: {generationRequirements.length || 1} study {generationRequirements.length > 1 ? 'details' : 'detail'}. You can write your own text now.</p>}
          {!focused && generationBlocked && requirementsRequested && <div role={requirementsRequested ? 'alert' : 'status'} className="border-l-2 border-primary pl-4 text-sm">
            <p className="font-medium">Still needed before generation</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">{(generationRequirements.length ? generationRequirements : ['Required study details']).map(need => <li key={need}>{need}</li>)}</ul>
          </div>}
          <div ref={writingStartRef} className="draft-actions project-editor-scroll-target">
            {!isEditing ? (
              <>
                <Button onClick={startEditing} className="min-h-11 gap-2">
                  <Pencil className="h-4 w-4" />{hasContent ? 'Edit section' : 'Write myself'}
                </Button>
                {correction && <Button type="button" variant="outline" aria-expanded={revising}
                  aria-controls={revisionId} onClick={() => setRevising(!revising)}>
                  <Quote size={16} aria-hidden="true"/>Revise passage
                </Button>}
                {showDraftAction && !hasContent && (
                  <Button variant="outline" onClick={() => requestDraft()} className="min-h-11 gap-2">
                    <Wand className="h-4 w-4" />
                    Generate draft
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button onClick={cancelEditing} variant="outline" className="min-h-11 gap-2">
                  <X className="h-4 w-4" /><span className="action-full">Cancel editing</span><span className="action-short">Cancel</span>
                </Button>
                {allowCitation && !fixedSection && <InlineCitation key={sectionKey} onInsert={(author, year) => setTemporaryContent(appendManualCitation(temporaryContent, author, year))} />}
              </>
            )}
            {!isEditing && hasContent && !pageMeta?.isTitlePage && (
              <Button type="button" variant="outline" className="page-toggle" aria-pressed={pageView}
                aria-label={pageView ? 'Reading view' : 'Page view'} title={pageView ? 'Reading view' : 'Page view'}
                onClick={() => setPageView(!pageView)}>
                {pageView ? <BookOpen size={16} aria-hidden="true"/> : <FileText size={16} aria-hidden="true"/>}
                <span>{pageView ? 'Reading view' : 'Page view'}</span>
              </Button>
            )}
            {!focused && <Button ref={guideButton} type="button" variant="outline" className="guide-toggle"
              aria-controls={guideId} aria-expanded={guideOpen} onClick={() => {
                setGuideOpen(!guideOpen);
                writingStartRef.current?.scrollIntoView({block: 'start'});
              }}>
              <CircleHelp size={16} aria-hidden="true" />Guide
            </Button>}
          </div>
          {correction && <div id={revisionId} hidden={!revising} className="min-w-0 text-sm">{revising && correction}</div>}
        </div>
        <aside id={guideId} className="section-guide" data-open={guideOpen} hidden={focused} aria-label="Section guide">
          <div className="guide-heading">
            <Lightbulb size={19} aria-hidden="true" /><h4>Section guide</h4>
            <Button type="button" variant="ghost" size="icon" className="guide-close" aria-label="Close guide"
              onClick={() => {
                setGuideOpen(false);
                guideButton.current?.focus({preventScroll:true});
                draftHeaderRef.current?.scrollIntoView({block:'start'});
              }}><X size={18} aria-hidden="true" /></Button>
          </div>
          {!isAutoFilled && <ol aria-label="Writing steps" className="guide-steps">
            {['Plan', 'Write', 'Check'].map((name, i) =>
              <li key={name} aria-current={stage === i ? 'step' : undefined} data-complete={stage > i || (reviewed && activeHasContent && !isEditing)}>
                {i+1}. {name}
              </li>
            )}
          </ol>}
          {prompt && (activeHasContent || isEditing || prompt !== description) && <p className="guide-prompt">{prompt}</p>}
          {lengthHint && (activeHasContent || isEditing) && <p className="guide-length"><FileText size={15} aria-hidden="true" />{lengthHint}</p>}
          <div className="guide-tools">
            {guidance}
            {supportingMaterial}
            {!isEditing && (showPolishActions || savedReview) && (
              <details key={sectionKey} className="group">
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary">Improve the full section</summary>
                {showPolishActions && <p className="mb-2 text-sm">Choose one change at a time. Check the suggested wording and sources before saving.</p>}
                {showPolishActions && <WritingAction key={sectionKey} actions={polishActions} run={requestDraft} blocked={generationBlocked}/>}
                {savedReview}
              </details>
            )}
          </div>
        </aside>

        <div className="draft-body" data-page-view={paper}>
          <div className={paper ? 'page-canvas' : 'reading-canvas'}>
            <div className={paper ? 'page-sheet' : 'reading-sheet'}>
              {paper && !pageMeta?.isTitlePage && <div className="min-h-[64px]">
                {pageMeta?.chapterTitle && (
                  <p className="mb-3 text-center text-[12pt] font-bold uppercase tracking-normal">
                    {pageMeta.chapterTitle}
                  </p>
                )}
                {pageMeta?.parentTitle && <p className="mb-3 text-[12pt] font-bold">{pageMeta.parentTitle}</p>}
                {pageMeta?.sectionTitle && (
                  <p className={pageMeta.isPreliminary ? "mb-6 text-center text-[12pt] font-bold uppercase" : "mb-4 text-[12pt] font-bold"}>
                    {pageMeta.sectionTitle}
                  </p>
                )}
              </div>}

              <div className="min-w-0 flex-1">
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
                    style={paper ? { fontFamily: '"Times New Roman", Times, serif', lineHeight: isAbstract ? 1 : 2 } : undefined}
                  >
                    {hasContent ? (
                      parse(currentValue)
                    ) : (
                      <div className="writing-invitation" aria-label="Empty section">
                        <Pencil size={20} aria-hidden="true"/>
                        <div>
                          <p className="font-semibold">{isDeferredFinalPage ? 'Return to this section later' : 'Start with your own words'}</p>
                          <p>{description || 'Choose Write myself to start a draft.'}</p>
                          {lengthHint && <p className="text-sm text-muted-foreground">{lengthHint}</p>}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {paper && pageMeta?.pageNumberKind !== 'none' && pageMeta?.pageNumber && (
                <div className="border-t border-slate-100 pt-4 text-center text-[10pt] text-slate-500">
                  {pageFooterLabel}
                </div>
              )}
            </div>
          </div>

          {activeHasContent && audit && (evidenceExpected || audit.citations.length > 0) && (
            <div className="citation-check space-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-sm [overflow-wrap:anywhere]">
              <p className="font-medium">{!audit.citations.length ? 'Check your evidence' : audit.missing.length
                ? 'Check these references' : 'Author and year matched for ' + audit.citations.length + (audit.citations.length === 1 ? ' citation' : ' citations')}</p>
              {audit.missing.length > 0 && <p>{audit.missing.map(citationLabel).join(' · ')}</p>}
              <p className="text-muted-foreground">{!audit.citations.length
                ? 'No author–year citation detected. Cite sources you used for factual claims.'
                : audit.missing.length ? 'Check the spelling and year or add the full reference from the original source.'
                : 'Read each source to confirm it supports the claim.'}</p>
              {onReferences && (audit.missing.length > 0 || !audit.citations.length) &&
                <button type="button" className="min-h-11 font-medium text-primary underline" onClick={onReferences}>Open reference manager</button>}
            </div>
          )}
          {chapter==='chapter2' && component==='introduction' && <OpeningLength html={(isEditing ? temporaryContent : currentValue) || ''} />}
          {isEditing && activeHasContent && checkPrompt && <p className="mt-4 text-sm font-medium">{checkPrompt}</p>}
          {incompleteCover && <p className="mt-3 text-sm font-medium text-amber-800 dark:text-amber-300">Replace the bracketed cover details before marking this page reviewed.</p>}
          {onReview && activeHasContent && !incompleteCover && <label className="review-confirmation flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={reviewed} onChange={event => onReview(event.target.checked)} />I have checked this section's wording, facts and sources.</label>}
        </div>
      </div>
      <div ref={actionBarRef} data-workspace-action-bar data-editing={isEditing} aria-label="Section save and navigation" hidden={toolsOpen} className="fixed inset-x-0 bottom-0 z-40 space-y-1 border-t bg-background px-2 pt-2 [padding-bottom:max(0.5rem,env(safe-area-inset-bottom))] sm:space-y-2 sm:py-3 sm:sticky sm:inset-x-auto sm:z-20 sm:px-0">
        <div className="draft-save-info flex flex-wrap items-center justify-between gap-1">
          {saveStatus && <p role="status" className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            {!saving && !canSaveProject && !isEditing && <Check size={15} className="shrink-0 text-primary" aria-hidden="true" />}{saveStatus}
          </p>}
          {activeHasContent && (isEditing && budget ? <span className={'text-xs tabular-nums '+(over?'text-amber-800':'text-muted-foreground')}>
            {over?'Above draft target: ':'Prose: '}{counts.words}/{budget.maxWords} words · {counts.characters}/{budget.maxCharacters} characters
          </span> : <span className="text-xs tabular-nums text-muted-foreground">{words} {words === 1 ? 'word' : 'words'}</span>)}
        </div>
        <div className="draft-nav flex min-w-0 items-center justify-between gap-1 sm:flex-wrap sm:gap-2">
          <Button onClick={onPrevious} variant="ghost" aria-label="Previous section" title="Previous section" className="min-h-11 w-11 shrink-0 gap-2 px-0 sm:w-auto sm:px-4" disabled={!canPrevious}>
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Previous</span>
          </Button>
          <div className="flex min-w-0 flex-wrap gap-1 sm:gap-2">
          {isEditing && <Button type="button" variant="ghost" className="focus-toggle min-h-11 gap-2 px-2" title={focused?'Exit focus':'Focus'} aria-pressed={focused} aria-label={focused?'Exit focus':'Focus'} onClick={() => setFocusKey(focused ? null : sectionKey || label)}>
            {focused ? <Minimize2 size={17} aria-hidden="true"/> : <Maximize2 size={17} aria-hidden="true"/>}
            <span className="hidden sm:inline">{focused ? 'Exit focus' : 'Focus'}</span>
          </Button>}
          {canNext && onSaveProject && (isEditing || canSaveProject || saving) && <Button onClick={onSaveProject} disabled={busy || !canSaveProject} aria-label={saving ? 'Saving project' : 'Save project'} title="Save project without moving" variant="outline" className="min-h-11 gap-1 px-2 sm:gap-2 sm:px-4"><Save className="h-4 w-4" />{saving ? 'Saving...' : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save project</span></>}</Button>}
          <Button onClick={canNext ? (isEditing ? onSaveAndNext : onNext) : (onSaveProject || saveContent)} disabled={!canNext && !!onSaveProject && !canSaveProject} variant={activeHasContent ? 'default' : 'outline'} className="min-h-11 gap-1 px-2 sm:gap-2 sm:px-4">
            {saving ? 'Saving...' : !canNext && onSaveProject ? 'Save project' : activeHasContent ? (canNext ? <><span className="sm:hidden">Save &amp; next</span><span className="hidden sm:inline">Save and Next</span></> : 'Save section') : 'Finish later'}
            {canNext ? <ArrowRight className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          </Button>
          </div>
        </div>
        {canNext && nextLabel && <p title={nextLabel} className="draft-next line-clamp-2 break-words text-right text-xs text-muted-foreground">Next: {nextLabel}</p>}
      </div>
    </fieldset>
  );
};

function WritingAction({actions,run,blocked}:{actions:{id:string;label:string}[];run:(action:string)=>void;blocked:boolean}) {
  const options=[...actions.filter(a=>a.id!=='humanize'),{id:'draft',label:'Regenerate draft'}];
  const [choice,choose]=React.useState(options[0].id);
  const selected=options.find(a=>a.id===choice) || options[0];
  return <div className="mb-3 flex min-w-0 flex-wrap items-end gap-2">
    <label className="min-w-0 flex-[1_1_14rem] text-sm font-medium">Writing assistance
      <select value={selected.id} onChange={e=>choose(e.target.value)}
        className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3 text-base">
        {options.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
    <Button type="button" className="min-h-11 gap-2" onClick={()=>run(selected.id)}>
      <Wand size={16} aria-hidden="true"/>{blocked?'Review requirements':'Get suggestion'}
    </Button>
  </div>;
}

function InlineCitation({ onInsert }: { onInsert: (author: string, year: string) => void }) {
  const panel = React.useRef<HTMLDetailsElement>(null);
  const [author, setAuthor] = React.useState('');
  const [year, setYear] = React.useState('');
  return (
    <details ref={panel} className="min-w-0 open:w-full [&_input]:scroll-my-40">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-1 rounded-md border px-2 sm:gap-2 sm:px-4 text-sm font-medium">
        <Quote className="h-4 w-4" aria-hidden="true" /><span className="action-full">Insert citation</span><span className="action-short">Cite</span>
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
