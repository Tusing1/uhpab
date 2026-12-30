import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, Plus, Sparkles } from 'lucide-react';
import InstrumentQuestionEditor from './InstrumentQuestionEditor';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { confirmStudyProfile, consistencyChecks, fieldConfirmed, profileImpact, readinessChecks, studyFields, studyProfile, studySection, updateStudyProfile, type StudyCheck } from '@/lib/researchStudyTools';
import { buildInstrumentDocx, instrumentChecks, instrumentFromProject, instrumentHtml, instrumentPrompt, instrumentSignature, parseInstrument, type ResearchInstrument } from '@/lib/researchInstrument';
import { triggerBrowserDownload } from '@/lib/download';
import { generateWriting } from '@/lib/personalWritingProvider';
import { writingFailure } from '@/lib/writingFailure';
import { readResearchList } from '@/lib/researchFormulation';
import { pairedObjectiveGuide } from '@/lib/researchStudyTools';
import type { WritingForm } from '@/lib/projectWritingFlow';
import DraftComparison from './DraftComparison';
const labels = { 'needs-attention': 'Needs attention', manual: 'Check manually', passed: 'Passed' };
export function CheckList({ items, onNavigate, disabled, onOpenTool, navigable=true, pageSize }: {
    items: StudyCheck[];
    onNavigate: (section: string, id: string) => void;
    disabled: boolean;
    onOpenTool?:()=>void;
    navigable?:boolean;
    pageSize?:number;
}) {
    const [filter, setFilter] = useState('all');
    const compact=items.length>0 && items.every(item=>item.id.startsWith('instrument-')) && !onOpenTool;
    const [limit, setLimit] = useState(pageSize ?? Infinity);
    const list = useRef<HTMLUListElement>(null);
    const firstNew = useRef<number | null>(null);
    useEffect(() => {
      if (firstNew.current === null) return;
      const item = list.current?.children.item(firstNew.current) as HTMLElement | null;
      firstNew.current = null;
      item?.focus();
    }, [limit]);
    const rank = (item: StudyCheck) => {
      if (item.status === 'passed') return 4;
      if (item.status === 'manual') return 3;
      if (item.id.startsWith('report-trace-') || item.id === 'questions' || item.id.startsWith('reference-match-')) return 0;
      return item.id.startsWith('section-') ? 2 : 1;
    };
    const visible = items.filter(item => filter === 'all' || item.status === filter)
      .sort((a,b) => rank(a) - rank(b));
    const count = items.filter(item => item.status === 'needs-attention').length;
    const content = <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label>Show<select className="ml-2 min-h-11 rounded-md border bg-background px-2 text-base sm:text-sm" value={filter} onChange={e => { setFilter(e.target.value); setLimit(pageSize ?? Infinity); }}>
          <option value="all">All checks</option>
          <option value="needs-attention">Needs attention</option>
          <option value="manual">Check manually</option>
          <option value="passed">Passed</option>
        </select></label>
        <span role="status">{count === 1 ? '1 item needs attention' : count + ' items need attention'}</span>
      </div>
      {!visible.length && <p className="text-sm text-muted-foreground">No checks in this group.</p>}
      <ul ref={list} className="divide-y">{visible.slice(0, limit).map(item => <li key={item.id} className="space-y-2 py-3" tabIndex={-1} style={{scrollMarginTop:"var(--editor-toolbar-top, 9rem)"}}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">{/^chapter[1-5]$/.test(item.section) && item.id.startsWith('section-') && 'Chapter ' + item.section.slice(-1) + ' · '}{item.title}</span>
          <span className={item.status === 'needs-attention' ? 'text-xs text-red-700 dark:text-red-300' : item.status === 'passed' ? 'text-xs text-teal-700 dark:text-teal-300' : 'text-xs text-muted-foreground'}>{labels[item.status]}</span>
        </div>
        <p className="text-sm text-muted-foreground">{item.detail}</p>
        {!!item.comparison?.rows.length && <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">Compare each objective and question</summary>
          <ol className="space-y-3">{item.comparison.rows.map(row => <li key={row.number} className="space-y-2 border-l-2 border-primary/40 pl-3">
            <p><strong>Objective {row.number}</strong> {row.objective || 'Missing'}</p>
            <p><strong>Question {row.number}</strong> {row.question || 'Missing'}</p>
            {row.advice && <p className="text-amber-900 dark:text-amber-200">{row.advice}</p>}
            {row.objective && <p className="text-muted-foreground">{row.missingMeasure && 'Which tool collects these data? '}{row.missingAnalysis && 'How do you analyse them?'}</p>}
          </li>)}</ol>
        </details>}
        {navigable && !compact && <Button type="button" size="sm" variant="outline" disabled={disabled}
          aria-label={item.section === 'references' ? 'Open references for ' + item.title : (item.id.startsWith('instrument-') && onOpenTool ? 'Open tool for ' : 'Open section for ') + item.title}
          onClick={() => item.id.startsWith('instrument-') && onOpenTool ? onOpenTool() : onNavigate(item.section,item.component)}>
          {item.id.startsWith('instrument-') && onOpenTool ? 'Open tool' : item.section === 'references' ? 'Open references' : 'Open section'}
        </Button>}
      </li>)}</ul>
      {pageSize && visible.length > limit && <Button type="button" variant="outline" className="min-h-11 w-full"
        onClick={() => { firstNew.current=limit; setLimit(value => value + pageSize); }}>Show {Math.min(pageSize, visible.length - limit)} more ({limit} of {visible.length} shown)</Button>}
    </div>;
    return compact?<details className="border-y py-3"><summary className="cursor-pointer text-sm font-medium">Tool checks · {items.filter(item=>item.status==='needs-attention').length} need attention</summary><div className="mt-3">{content}</div></details>:content;
}
export default function ResearchProjectTools({ form, type, disabled, onChange, onNavigate: navigateToSection, onBusy, onOpenChange, expanded, initialTab = 'profile', chapterScope, selectedIds, saveAction }: {
    saveAction?: React.ReactNode;
    expanded?: boolean;
    form: WritingForm;
    type: 'proposal' | 'report';
    disabled: boolean;
    onChange: (form: WritingForm) => void;
    onNavigate: (section: string, id: string) => void;
    onBusy: (busy: boolean) => void;
    onOpenChange?: (open: boolean) => void;
    initialTab?: string;
    chapterScope?: string;
    selectedIds?: string[];
}) {
    const [tab, setTab] = useState(initialTab);
    const [open, setOpen] = useState(false);
    const detailsRef = useRef<HTMLDetailsElement>(null);
    const closeTools = () => { if (detailsRef.current) detailsRef.current.open = false; onOpenChange?.(false); };
    const onNavigate = (section: string, id: string) => { closeTools(); navigateToSection(section, id); };
    const [error, setError] = useState('');
    const [working, setWorking] = useState(false);
    const [impact, setImpact] = useState('');
    const [kind, setKind] = useState<ResearchInstrument['kind']>('questionnaire');
    const [candidate, setCandidate] = useState<ResearchInstrument | null>(null);
    const [insertPreview, setInsertPreview] = useState(false);
    const latest = useRef(form);
    latest.current = form;
    const request = useRef(0);
    useEffect(() => () => { request.current++; }, []);
    const profile = studyProfile(form, type);
    const guide = pairedObjectiveGuide(form.title);
    const instrument = instrumentFromProject(form);
    const checks = instrumentChecks(instrument, form, type);
    const locked = disabled || working;
    const store = (next: ResearchInstrument, remember = false) => onChange({ ...latest.current, chapters: { ...latest.current.chapters, ...(remember ? { _researchInstrumentPrevious: instrumentFromProject(latest.current) } : {}), _researchInstrument: next } });
    const generate = async () => {
        if (locked)
            return;
        setError('');
        const snapshot = latest.current, signature = instrumentSignature(snapshot, type), token = ++request.current;
        try {
            const prompt = instrumentPrompt(snapshot, type, kind);
            setWorking(true);
            onBusy(true);
            const raw = await generateWriting(prompt);
            if (token !== request.current || instrumentSignature(latest.current, type) !== signature)
                return;
            const next = parseInstrument(raw, snapshot, type, kind);
            if (instrument)
                setCandidate(next);
            else
                store(next);
        }
        catch (error) {
            if (token === request.current) {
                const failure = writingFailure(error);
                setError(`${failure.title}: ${failure.message}`);
            }
        }
        finally {
            if (token === request.current) {
                setWorking(false);
                onBusy(false);
            }
        }
    };
    const instrumentChecksWithAppendix = [...checks];
    if (instrument && studySection(form, 'appendices').tools && instrumentHtml(instrument, readResearchList(profile.objectives)).replace(/\s+/g, ' ') !== studySection(form, 'appendices').tools.replace(/\s+/g, ' '))
        instrumentChecksWithAppendix.push({ id: 'appendix-outdated', status: 'manual', title: 'Builder and appendix differ', detail: 'The saved appendix differs from this builder. Review the appendix before replacing it; manual edits may be intentional.', section: 'appendices', component: 'tools' });
    const questionEdit = (id: string, patch: Partial<NonNullable<typeof instrument>['questions'][number]>) => { if (instrument)
        store({ ...instrument, questions: instrument.questions.map(q => q.id === id ? { ...q, ...patch } : q) }); };
    return <details open={expanded} ref={detailsRef} onToggle={e => { setOpen(e.currentTarget.open); onOpenChange?.(e.currentTarget.open); }} className="my-4 border-y py-3"><summary className="cursor-pointer text-sm font-semibold">Study tools</summary><div className="mt-4 min-w-0 space-y-4">
    <Tabs value={tab} onValueChange={setTab}><TabsList className="grid h-auto w-full grid-cols-2 gap-1 [&>button]:min-h-11 [&>button]:whitespace-normal md:grid-cols-4"><TabsTrigger value="profile">Study profile</TabsTrigger><TabsTrigger value="alignment">Consistency</TabsTrigger><TabsTrigger value="instrument">Questionnaire / guide</TabsTrigger><TabsTrigger value="readiness">Readiness</TabsTrigger></TabsList>
      <TabsContent value="profile" className="space-y-4"><p className="break-words text-sm font-medium">{form.title}</p>
        {type==='proposal' && !form.chapters._annualSeries && <details className="border-b pb-3 text-sm">
          <summary className="cursor-pointer font-medium text-primary">Field survey design and sampling</summary>
          <div className="mt-2 space-y-2">
            <p><strong>Cross-sectional study:</strong> Assess each person once during the study period. State what you will measure. Differences between groups do not prove cause.</p>
            <p><strong>Systematic random sampling:</strong> For ordered arrivals, divide expected eligible arrivals by the target to plan the interval. Pick a random start, then invite every kth eligible person.</p>
            <p><strong>Simple random sampling:</strong> With a complete list, number eligible people and draw the required numbers without replacement.</p>
            <p><strong>Stratified random sampling:</strong> Specify the groups and numbers needed from each, then select randomly within each group.</p>
            <a className="inline-block text-primary underline" href="https://nursesrevisionuganda.com/study-population-sampling/" target="_blank" rel="noreferrer">Nurses Revision Uganda sampling notes</a>
          </div>
        </details>}
        {guide.length > 0 && <div className="space-y-2 border-l-2 border-primary pl-3 text-sm">
          <p className="font-medium">Two objectives suggested by your title</p>
          <ol className="list-decimal space-y-1 pl-5">{guide.map(line => <li key={line}>{line}</li>)}</ol>
          {!profile.objectives?.trim() && <Button variant="outline" disabled={locked} onClick={() => {
            onChange(updateStudyProfile(form,type,{objectives:guide.join('\n')},2));
            setError('');
            setImpact('Review the two suggestions, then confirm your study details. Chapter One is unchanged.');
          }}>Use these objectives</Button>}
        </div>}
        <label className="block space-y-2 text-sm">Number of specific objectives<select disabled={locked} className="min-h-11 w-full rounded-md border bg-background px-3" value={form.chapters._objectiveCount===2?'2':'3'} onChange={e=>onChange(updateStudyProfile(form,type,{},Number(e.target.value) as 2|3))}><option value="3">3 objectives</option><option value="2">2 objectives</option></select></label>
        {studyFields.map(field => <label key={field.key} className="block space-y-2 text-sm"><span className="flex flex-wrap items-center gap-2">{field.label}<span className="text-xs text-muted-foreground">{fieldConfirmed(form, type, field.key) ? 'Confirmed by you' : 'Suggested / needs confirmation'}</span></span><Textarea disabled={locked} value={profile[field.key] || ''} placeholder={field.placeholder} onChange={e => { setImpact(`${field.label} changed. Review: ${profileImpact(field.key)}. Existing writing has not been rewritten.`); onChange(updateStudyProfile(form,type,{[field.key]:e.target.value})); }}/></label>)}{impact && <p role="status" className="text-sm text-amber-800 dark:text-amber-300">{impact}</p>}<Button disabled={locked} onClick={() => { try {
        onChange(confirmStudyProfile(form, type));
        setImpact('Completed fields confirmed. Your manuscript has not been rewritten.');
        setError('');
    }
    catch (error) {
        setError((error as Error).message);
    } }}><Check size={16} className="mr-2"/>Confirm these details</Button></TabsContent>
      <TabsContent value="alignment"><CheckList items={[...(open && tab === 'alignment' ? consistencyChecks(form, type) : []), ...instrumentChecksWithAppendix].filter(check => !chapterScope || check.section === chapterScope && (!selectedIds || selectedIds.includes(check.component)))} onNavigate={onNavigate} onOpenTool={()=>setTab('instrument')} disabled={locked}/></TabsContent>
      <TabsContent value="readiness" className="space-y-3"><p className="text-sm text-muted-foreground">{chapterScope ? 'Selected chapter sections only. ' : ''}Start with items that need attention. A matching reference only links an author and year. Read the source to confirm it supports your claim. Review the final layout with your supervisor.</p><CheckList pageSize={5} items={[...(open && tab === 'readiness' ? readinessChecks(form, type) : []), ...instrumentChecksWithAppendix].filter(check => !chapterScope || check.section === chapterScope && (!selectedIds || selectedIds.includes(check.component)))} onNavigate={onNavigate} onOpenTool={()=>setTab('instrument')} disabled={locked}/></TabsContent>
      <TabsContent value="instrument" className="space-y-4"><label className="block space-y-2 text-sm">Data collection tool<select disabled={locked} className="min-h-11 w-full rounded-md border bg-background px-3" value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="questionnaire">Questionnaire</option><option value="interview">Interview guide</option></select></label><p className="text-sm text-muted-foreground">Confirm your objectives and design first. Review the draft with your supervisor and pretest it before collecting responses. Do not collect direct patient identifiers.</p><Button disabled={locked} onClick={generate}><Sparkles size={16} className="mr-2"/>{working ? 'Preparing tool…' : instrument ? 'Generate another version' : 'Generate tool draft'}</Button>
      {instrument && <><label className="block space-y-2 text-sm">Respondent instructions<Textarea disabled={locked} value={instrument.instructions} onChange={e => store({ ...instrument, instructions: e.target.value })}/></label>{[0, ...readResearchList(profile.objectives).map((_, i) => i + 1)].map(objective => <details key={objective} open={objective===1} className="space-y-3 border-t pt-4"><summary className="cursor-pointer break-words text-sm font-semibold">{objective === 0 ? 'Optional respondent characteristics' : `Objective ${objective}: ${readResearchList(profile.objectives)[objective - 1]}`}</summary>{instrument.questions.filter(q => q.objective === objective).map((q, i) => <InstrumentQuestionEditor key={q.id} question={q} index={i} objectiveCount={readResearchList(profile.objectives).length} disabled={locked} interview={instrument.kind==='interview'} onChange={patch=>questionEdit(q.id,patch)} onRemove={()=>store({...instrument,questions:instrument.questions.filter(item=>item.id!==q.id)})}/>)}<Button variant="outline" disabled={locked || instrument.questions.length >= 30} onClick={() => store({ ...instrument, questions: [...instrument.questions, { id: crypto.randomUUID(), objective, text: '', response: 'text', options: [] }] })}><Plus size={16} className="mr-2"/>Add question</Button></details>)}<CheckList items={checks} onNavigate={onNavigate} disabled={locked}/>{instrument.objectiveSignature !== instrumentSignature(form, type) && <Button variant="outline" disabled={locked} onClick={() => { if (window.confirm('Have you checked every question against the changed topic, objectives and design? This does not validate the instrument.'))
        store({ ...instrument, objectiveSignature: instrumentSignature(form, type) }); }}>I checked the changed study details</Button>}<Button disabled={locked || checks.some(c => c.status === 'needs-attention')} onClick={() => setInsertPreview(true)}>Review and add to Appendix 1</Button></>}
      </TabsContent>
    </Tabs>
    {tab === 'instrument' && <Button variant="outline" disabled={locked} onClick={() => { try {
        instrumentPrompt(form, type, kind);
        const next: ResearchInstrument = { version: 1, kind, instructions: 'Participation is voluntary. Do not write your name.', questions: readResearchList(profile.objectives).map((_, i) => ({ id: crypto.randomUUID(), objective: i + 1, text: '', response: 'text', options: [] })), objectiveSignature: instrumentSignature(form, type) };
        if (instrument)
            setCandidate(next);
        else
            store(next);
        setError('');
    }
    catch (error) {
        setError((error as Error).message);
    } }}><Plus size={16} className="mr-2"/>Start a blank tool</Button>}
    {tab === 'instrument' && form.chapters._researchInstrumentPrevious && <Button variant="outline" disabled={locked} onClick={() => { const previous = instrumentFromProject({ ...form, chapters: { ...form.chapters, _researchInstrument: form.chapters._researchInstrumentPrevious } }); if (previous && window.confirm('Restore the previous tool draft? Your current tool will be kept for another undo.'))
        store(previous, true); }}>Undo tool replacement</Button>}
    {tab === 'instrument' && instrument && <Button variant="outline" disabled={locked || checks.some(c => c.status === 'needs-attention')} onClick={async () => { try {
        setWorking(true);
        onBusy(true);
        const blob = await buildInstrumentDocx(instrument, readResearchList(profile.objectives));
        const url = URL.createObjectURL(blob);
        triggerBrowserDownload(url, `${instrument.kind}-draft.docx`);
        window.setTimeout(() => URL.revokeObjectURL(url), 300000);
    }
    catch (error) {
        setError((error as Error).message);
    }
    finally {
        setWorking(false);
        onBusy(false);
    } }}><Download size={16} className="mr-2"/>Download tool DOCX</Button>}
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    {candidate && <DraftComparison open title="Compare data collection tools" current={instrument ? instrumentHtml(instrument, readResearchList(profile.objectives)) : ''} proposed={instrumentHtml(candidate, readResearchList(profile.objectives))} onDismiss={() => setCandidate(null)} onAccept={() => { if (candidate.objectiveSignature !== instrumentSignature(latest.current, type)) {
        setError('Study details changed. Generate another draft.');
        setCandidate(null);
        return;
    } store(candidate, true); setCandidate(null); }}/>}
    {instrument && <DraftComparison open={insertPreview} title="Review Appendix 1" current={studySection(form, 'appendices').tools || ''} proposed={instrumentHtml(instrument, readResearchList(profile.objectives))} onDismiss={() => setInsertPreview(false)} onAccept={() => { if (instrumentChecks(instrument, latest.current, type).some(c => c.status === 'needs-attention')) {
        setError('Resolve the tool checks before adding the appendix.');
        return;
    } const current = latest.current; onChange({ ...current, chapters: { ...current.chapters, appendices: { ...studySection(current, 'appendices'), tools: instrumentHtml(instrument, readResearchList(studyProfile(current, type).objectives)) } } }); setInsertPreview(false); }}/>}
    <div className="flex flex-wrap items-center gap-2 border-t pt-3">{saveAction}<Button variant="outline" disabled={locked} onClick={() => { closeTools(); detailsRef.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); }}><ArrowLeft size={16} className="mr-2"/>Back to writing</Button></div>
  </div></details>;
}
