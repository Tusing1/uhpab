import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, FilePlus2, Loader2, MessageSquareText, Save, Table2 } from 'lucide-react';
import type { Project } from '@/types';
import { useProjects } from '@/contexts/ProjectContext';
import { runtimeConfig, isSupabaseConfigured } from '@/lib/runtimeConfig';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { localOverviewHistoryReader } from '@/lib/researchWorkspace/projectOverviewHistory';
import { findLinkedReport, prepareReportTransition, reportProposalLink, savedChapterSections, type ReportTransitionPlan } from '@/lib/researchWorkspace/studyJourney';
import { inspectActualStudyData, kampalaDate, saveActualStudyData } from '@/lib/researchWorkspace/studyData';
import { projectSectionLinks } from '@/lib/projectSectionNavigation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { WorkspaceInputField, WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';

const archive = createProjectRevisionArchive();
const ObjectiveFindingsDevelopment = React.lazy(() => import('./ObjectiveFindingsDevelopment'));
const ReportWordingDevelopment = React.lazy(() => import('./ReportWordingDevelopment'));
const emptyForm = { sourceReference: '', collectionStart: '', collectionEnd: '', approached: '', completed: '', findingsSummary: '', confirmed: false };
type Form = typeof emptyForm;

export default function ProjectStudyJourneyDevelopment({ project, ownerId }: { project: Project; ownerId: string }) {
  const { projects, createReportFromProposal, updateProject } = useProjects();
  const [mode, setMode] = useState<'start' | 'data' | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [plan, setPlan] = useState<ReportTransitionPlan | null>(null), [confirmed, setConfirmed] = useState(false), [created, setCreated] = useState<Project | null>(null);
  const [form, setForm] = useState<Form>(emptyForm), [discard, setDiscard] = useState(false);
  const [findingsOpen, setFindingsOpen] = useState(false);
  const [wordingOpen, setWordingOpen] = useState(false);
  const findingsButton = useRef<HTMLButtonElement | null>(null), returnFromFindings = useRef(false);
  const wordingButton = useRef<HTMLButtonElement | null>(null), returnFromWording = useRef(false);
  const [inspection, setInspection] = useState<Awaited<ReturnType<typeof inspectActualStudyData>> | null>(null);
  const initial = useRef<Form>(emptyForm), openedProject = useRef(project), running = useRef(false), sequence = useRef(0);
  const opener = useRef<HTMLElement | null>(null), root = useRef<HTMLElement | null>(null), keep = useRef<HTMLButtonElement | null>(null);
  const available = import.meta.env.DEV && runtimeConfig.projectStudyJourney && !isSupabaseConfigured && project.userId === ownerId;
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, project.id, { getItem: key => window.localStorage.getItem(key) }), [ownerId, project.id]);
  const host = useMemo(() => ({ ownerId, projectId: project.id, archive, readSaved }), [ownerId, project.id, readSaved]);
  const dirty = mode === 'data' && JSON.stringify(form) !== JSON.stringify(initial.current);
  useWritingNavigationGuard(dirty || busy);
  useEffect(() => { const generation = sequence; return () => { generation.current++; }; }, []);
  useEffect(() => {
    let active = true;
    if (available && project.type === 'report') void inspectActualStudyData(project).then(value => { if (active) setInspection(value); }).catch(() => { if (active) setInspection({ status: 'invalid', record: null }); });
    return () => { active = false; };
  }, [project, available]);
  useEffect(() => { if (discard) keep.current?.focus(); }, [discard]);
  useEffect(() => { if (!findingsOpen && returnFromFindings.current) { returnFromFindings.current = false; findingsButton.current?.focus(); } }, [findingsOpen]);
  useEffect(() => { if (!wordingOpen && returnFromWording.current) { returnFromWording.current = false; wordingButton.current?.focus(); } }, [wordingOpen]);

  let linked: Project | null = null, proposal: Project | null = null, hasOrigin = false, connectionError = '';
  if (available) try {
    if (project.type === 'proposal') linked = findLinkedReport(projects, ownerId, project.id);
    else { const link = reportProposalLink(project); hasOrigin = !!link; proposal = link ? projects.find(item => item.userId === ownerId && item.id === link.proposalId && item.type === 'proposal') || null : null; }
  } catch (failure) { connectionError = failure instanceof Error ? failure.message : 'The saved study connection could not be read.'; }
  const close = () => {
    if (busy) return;
    if (dirty && !discard) { setDiscard(true); return; }
    sequence.current++; setMode(null); setDiscard(false); setError('');
  };
  const run = async (action: (current: number) => Promise<void>) => {
    if (!available || running.current) return;
    running.current = true; const current = ++sequence.current; setBusy(true); setError('');
    try { await action(current); }
    catch (failure) { if (current === sequence.current) { setConfirmed(false); setForm(previous => ({ ...previous, confirmed: false })); setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'The study action could not be confirmed. Existing work is unchanged; keep your text and retry.'); } }
    finally { running.current = false; if (current === sequence.current) setBusy(false); }
  };
  const start = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMode('start'); setPlan(null); setCreated(null); setConfirmed(false);
    void run(async current => { const prepared = await prepareReportTransition(project, host); if (current === sequence.current) setPlan(prepared); });
  };
  const create = () => {
    if (!plan || !confirmed) return;
    void run(async current => { const report = await createReportFromProposal(plan, plan.confirmationHash); if (current === sequence.current) setCreated(report); });
  };
  const openData = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previous = inspection?.record?.input;
    const next = previous ? { ...previous, approached: String(previous.approached), completed: String(previous.completed), confirmed: false } : { ...emptyForm };
    openedProject.current = project; initial.current = next; setForm(next); setError(''); setDiscard(false); setMode('data');
  };
  const saveData = () => void run(async current => {
    if (!/^\d+$/.test(form.approached) || !/^\d+$/.test(form.completed)) throw new Error('Enter whole participant counts before saving.');
    await saveActualStudyData(openedProject.current, { ...form, approached: Number(form.approached), completed: Number(form.completed) }, host, updateProject);
    if (current === sequence.current) { initial.current = form; setMode(null); }
  });
  const changeField = (key: Exclude<keyof Form, 'confirmed'>, value: string) => {
    setForm(previous => ({ ...previous, [key]: value, confirmed: false })); setError('');
  };

  if (!import.meta.env.DEV || !runtimeConfig.projectStudyJourney || project.userId !== ownerId) return null;
  if (isSupabaseConfigured) return <WorkspaceStatusNote tone="warning" title="Study journey preview unavailable" description="This local preview does not create cloud report drafts or read cloud manuscripts."/>;
  const findingsLink = projectSectionLinks(project).find(item => item.section === 'chapter4');
  return <section ref={root} tabIndex={-1} aria-label="Study journey" className="space-y-4 border-y py-6 outline-none" data-preview="development-project-study-journey">
    <div><h2 className="text-lg font-semibold">Study journey</h2><p className="mt-1 text-sm text-muted-foreground">Development preview / this device. Drafts and student declarations are not school approval.</p></div>
    {connectionError && <WorkspaceStatusNote tone="danger" title="Study connection not verified" description={connectionError}/>}
    {project.type === 'proposal' ? <ol className="divide-y">
      <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-medium">1. Proposal</h3><p className="mt-1 text-sm text-muted-foreground">{['chapter1', 'chapter2', 'chapter3'].reduce((sum, key) => sum + savedChapterSections(project, key), 0)} sections with saved text. Not an assessment result.</p></div><Button variant="outline" asChild><Link to={`/projects/${encodeURIComponent(project.id)}/edit`}>Continue proposal<ArrowRight size={16}/></Link></Button></li>
      <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><h3 className="font-medium">2. Report draft</h3><p className="mt-1 text-sm text-muted-foreground">{linked ? 'Linked to this proposal; the original remains separate.' : 'Carry forward proposal text and sources. Findings start empty.'}</p></div>{linked ? <Button asChild><Link to={`/projects/${encodeURIComponent(linked.id)}`}>Open report draft<ArrowRight size={16}/></Link></Button> : <Button disabled={busy || !!connectionError} onClick={start}><FilePlus2 size={16}/>Start report draft</Button>}</li>
      <li className="py-4"><h3 className="font-medium">3. Actual data and findings</h3><p className="mt-1 text-sm text-muted-foreground">Record an anonymized study summary in the report. Planned dates, sample sizes and procedures are not completed research.</p></li>
    </ol> : <>
      {proposal && <Button variant="outline" asChild><Link to={`/projects/${encodeURIComponent(proposal.id)}`}>Open original proposal<ArrowRight size={16}/></Link></Button>}
      {hasOrigin && <WorkspaceStatusNote tone="warning" title="Report draft, not completed research" description="Copied methodology still describes planned work. Update it to what actually happened. Reattach appendix images to this report; files stay with their original document."/>}
      <ol className="divide-y"><li className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><h3 className="font-medium">1. Actual study summary</h3><p className="mt-1 text-sm text-muted-foreground">{!inspection ? 'Checking saved summary...' : inspection.status === 'recorded' ? 'Student-entered summary saved for this study context. Not independently verified.' : inspection.status === 'changed' ? 'Study details or summary changed; review and reconfirm the previous entries.' : inspection.status === 'invalid' ? 'Saved summary is invalid. Existing manuscript text is unchanged.' : 'No study summary recorded.'}</p></div><Button disabled={busy || !inspection || !!connectionError} onClick={openData}><ClipboardList size={16}/>{inspection?.record ? 'Edit study summary' : 'Enter study summary'}</Button></li>
      <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div><h3 className="font-medium">2. Objective findings</h3><p className="mt-1 text-sm text-muted-foreground">{savedChapterSections(project, 'chapter4')} findings sections with text. Text presence is not verified evidence.</p></div><div className="flex flex-wrap gap-3"><Button ref={findingsButton} disabled={busy || !!connectionError || inspection?.status !== 'recorded'} onClick={() => setFindingsOpen(true)}><Table2 size={16}/>Manage objective findings</Button>{findingsLink && <Button variant="outline" asChild><Link to={findingsLink.to}>Open findings chapter<ArrowRight size={16}/></Link></Button>}</div></li>
      <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><h3 className="font-medium">3. Discussion and conclusions</h3><p className="mt-1 text-sm text-muted-foreground">Correct wording beside the saved findings and sources. Student checks do not replace supervisor review.</p></div><Button ref={wordingButton} className="max-w-full whitespace-normal" disabled={busy || !!connectionError || inspection?.status !== 'recorded'} onClick={() => setWordingOpen(true)}><MessageSquareText size={16}/>Review discussion wording</Button></li></ol>
    </>}
    {findingsOpen && <React.Suspense fallback={<p role="status">Opening objective findings...</p>}><ObjectiveFindingsDevelopment project={project} ownerId={ownerId} onClose={() => { returnFromFindings.current = true; setFindingsOpen(false); }}/></React.Suspense>}
    {wordingOpen && <React.Suspense fallback={<p role="status">Opening report wording...</p>}><ReportWordingDevelopment key={`${ownerId}:${project.id}`} project={project} ownerId={ownerId} onClose={() => { returnFromWording.current = true; setWordingOpen(false); }} onFindings={() => { setWordingOpen(false); setFindingsOpen(true); }}/></React.Suspense>}
    <Dialog open={!!mode} onOpenChange={next => { if (!next) close(); }}><DialogContent style={{ maxWidth: '48rem', width: 'calc(100% - 2rem)', maxHeight: '85vh', overflowY: 'auto' }} onCloseAutoFocus={event => { event.preventDefault(); if (opener.current?.isConnected && !opener.current.matches(':disabled')) opener.current.focus(); else root.current?.focus(); }}>
      <DialogHeader className="text-left"><DialogTitle className="pr-7 leading-6 tracking-normal">{discard ? 'Keep your unsaved summary?' : mode === 'start' ? 'Start a linked report draft' : 'Actual study summary'}</DialogTitle><DialogDescription>{discard ? 'Discarding removes these unsaved entries, not your saved manuscript.' : mode === 'start' ? 'The proposal remains unchanged and preserved on this device.' : 'Use anonymized counts and findings only. Do not enter participant names, contacts or raw patient records.'}</DialogDescription></DialogHeader>
      {discard ? <div className="flex flex-wrap gap-3"><Button ref={keep} onClick={() => setDiscard(false)}>Keep editing</Button><Button variant="outline" onClick={close}>Discard summary</Button></div> : <>
        {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>Working with saved study documents...</p>}
        {error && <WorkspaceStatusNote tone="danger" title="Study action not completed" description={error}/>}
        {mode === 'start' && (created ? <><WorkspaceStatusNote tone="success" title="Report draft saved" description="The report is linked to its preserved proposal. No findings, approvals or actual data were invented."/><Button asChild><Link to={`/projects/${encodeURIComponent(created.id)}`}>Open report draft<ArrowRight size={16}/></Link></Button></> : plan && <>
          <h3 className="font-semibold">What carries forward</h3><p className="text-sm">Chapter One to Three, sources, references and shared appendix text. Planned text stays draft text; it is not changed to claims that procedures occurred.</p>
          <h3 className="font-semibold">What starts empty</h3><p className="text-sm">Findings, discussion, actual dates and counts, report preliminary pages and review checklists. Appendix image files and proposal-only pages are not copied.</p>
          <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 shrink-0" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)}/>Start a separate linked report draft without changing this proposal.</label><Button disabled={busy || !confirmed} onClick={create}><FilePlus2 size={16}/>Confirm report draft</Button>
        </>)}
        {mode === 'data' && <>
          {inspection?.status === 'changed' && <WorkspaceStatusNote tone="warning" title="Previous entries need review" description="These entries no longer match the saved study context. Check and correct them before reconfirming. They are not available for drafting yet."/>}
          <WorkspaceInputField id="study-data-reference" label="Data source or summary reference" value={form.sourceReference} onChange={event => changeField('sourceReference', event.target.value)} disabled={busy}/>
          <div className="grid gap-4 sm:grid-cols-2"><WorkspaceInputField id="study-data-start" label="Collection start" type="date" max={kampalaDate()} value={form.collectionStart} onChange={event => changeField('collectionStart', event.target.value)} disabled={busy}/><WorkspaceInputField id="study-data-end" label="Collection end" type="date" max={kampalaDate()} value={form.collectionEnd} onChange={event => changeField('collectionEnd', event.target.value)} disabled={busy}/></div>
          <div className="grid gap-4 sm:grid-cols-2"><WorkspaceInputField id="study-data-approached" label="Participants approached" type="number" min={1} max={10000000} value={form.approached} onChange={event => changeField('approached', event.target.value)} disabled={busy}/><WorkspaceInputField id="study-data-completed" label="Completed responses" type="number" min={1} max={10000000} value={form.completed} onChange={event => changeField('completed', event.target.value)} disabled={busy}/></div>
          <WorkspaceTextField id="study-data-findings" label="Anonymized findings summary" value={form.findingsSummary} onChange={event => changeField('findingsSummary', event.target.value)} disabled={busy} style={{ minHeight: '12rem' }}/>
          <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 shrink-0" checked={form.confirmed} disabled={busy} onChange={event => setForm(previous => ({ ...previous, confirmed: event.target.checked }))}/>I checked these anonymized study entries. I understand the app has not verified the underlying data.</label><Button disabled={busy || !form.confirmed} onClick={saveData}><Save size={16}/>Save study summary</Button>
        </>}
      </>}
    </DialogContent></Dialog>
  </section>;
}
