import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Loader2, Table2, WandSparkles } from 'lucide-react';
import type { Project } from '@/types';
import { useProjects } from '@/contexts/ProjectContext';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { localOverviewHistoryReader } from '@/lib/researchWorkspace/projectOverviewHistory';
import { assessReportWording, openReportWording, previewReportWording, reportWordingComponents, saveReportWording, suggestReportWording, type PreparedReportWording, type ReportWordingComponent } from '@/lib/researchWorkspace/reportWording';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';

const archive = createProjectRevisionArchive();
type Opened = Awaited<ReturnType<typeof openReportWording>>;
type Target = 'close' | 'findings' | ReportWordingComponent;

export default function ReportWordingDevelopment({ project, ownerId, onClose, onFindings, initialComponent = 'discussionOfFindings' }: { project: Project; ownerId: string; onClose: () => void; onFindings: () => void; initialComponent?: ReportWordingComponent }) {
  const { updateProject } = useProjects();
  const [base, setBase] = useState(project), [component, setComponent] = useState<ReportWordingComponent>(initialComponent);
  const [opened, setOpened] = useState<Opened | null>(null), [working, setWorking] = useState('');
  const [proposal, setProposal] = useState<PreparedReportWording | null>(null), [confirmed, setConfirmed] = useState(false);
  const [operation, setOperation] = useState('Opening saved discussion'), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [discard, setDiscard] = useState<Target | null>(null), [changes, setChanges] = useState<ReturnType<typeof suggestReportWording>['changes']>([]);
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement | null>(null), errorFocus = useRef<HTMLDivElement | null>(null), keep = useRef<HTMLButtonElement | null>(null);
  const initialProject = useRef(project), sequence = useRef(0), running = useRef(false);
  const initialSection = useRef(initialComponent);
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, project.id, { getItem: key => window.localStorage.getItem(key) }), [ownerId, project.id]);
  const host = useMemo(() => ({ ownerId, projectId: project.id, archive, readSaved }), [ownerId, project.id, readSaved]);
  const dirty = !saved && !!opened?.source && working !== opened.source.text;
  const busy = !!operation;
  useWritingNavigationGuard(dirty || busy);
  useEffect(() => {
    let active = true; const generation = sequence, current = ++generation.current;
    void openReportWording(initialProject.current, initialSection.current, host).then(value => { if (active && current === generation.current) { setOpened(value); setWorking(value.selected.text); } }).catch(failure => { if (active && current === generation.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'Saved discussion details could not be verified.'); }).finally(() => { if (active && current === generation.current) setOperation(''); });
    return () => { active = false; generation.current++; };
  }, [host]);
  useEffect(() => { if (discard) keep.current?.focus(); else heading.current?.focus(); }, [discard, opened, proposal]);
  useEffect(() => { if (error) errorFocus.current?.focus(); }, [error]);
  const run = async (label: string, action: (current: number) => Promise<void>) => {
    if (running.current || busy) return;
    running.current = true; const current = ++sequence.current; setOperation(label); setError(''); setNotice('');
    try { await action(current); }
    catch (failure) { if (current === sequence.current) { setConfirmed(false); setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'The wording action could not be confirmed. Keep your correction and retry.'); } }
    finally { running.current = false; if (current === sequence.current) setOperation(''); }
  };
  const leave = (target: Target, discardChanges = false) => {
    if (busy) return;
    if (dirty && !discardChanges) { setDiscard(target); return; }
    setDiscard(null);
    if (target === 'close') onClose();
    else if (target === 'findings') onFindings();
    else void run('Opening saved section', async current => {
      const value = await openReportWording(base, target, host);
      if (current === sequence.current) { setComponent(target); setOpened(value); setWorking(value.selected.text); setProposal(null); setConfirmed(false); setChanges([]); setSaved(false); }
    });
  };
  const suggest = () => {
    if (!opened?.source || !opened.inspection.evidence) return;
    void run('Preparing local wording suggestion', async current => {
      const checks = assessReportWording(opened.source!.text, working, opened.inspection.evidence!);
      if (!checks.allowed) throw new Error(checks.blockedReason);
      const result = suggestReportWording(working, opened.inspection.evidence!);
      if (current === sequence.current) { setWorking(result.text); setChanges(result.changes); setConfirmed(false); setNotice(result.text === working ? 'No safe local wording changes were found. Protected passages remain untouched.' : 'Local wording suggestion loaded. Nothing has been saved.'); }
    });
  };
  const preview = () => {
    if (!opened?.source) return;
    void run('Preparing wording comparison', async current => { const prepared = await previewReportWording(opened.source!.reference, working, host); if (current === sequence.current) { setProposal(prepared); setConfirmed(false); } });
  };
  const save = () => {
    if (!proposal || !confirmed) return;
    void run('Saving confirmed correction', async current => {
      const acknowledgement = await saveReportWording(proposal, proposal.confirmationHash, host, updateProject);
      if (current === sequence.current) { setBase(acknowledgement); initialProject.current = acknowledgement; setWorking(proposal.correction.afterText); setSaved(true); setProposal(null); setConfirmed(false); setChanges([]); setNotice('Correction saved. The earlier text remains archived. No factual approval or marking-guide marks were awarded.'); }
    });
  };
  const copy = async () => { try { await navigator.clipboard.writeText(working); setNotice('Working correction copied.'); } catch { setError('Copy was unavailable. Your correction remains in the text field.'); } };
  const evidence = opened?.inspection.evidence;
  const checks = opened?.source && evidence ? assessReportWording(opened.source.text, opened.source.text, evidence) : null;
  const editingLink = `/projects/${encodeURIComponent(project.id)}/edit?section=chapter5&component=${component}`;

  return <Dialog open onOpenChange={next => { if (!next) leave('close'); }}><DialogContent data-preview="development-project-report-wording" onCloseAutoFocus={event => event.preventDefault()} className="[&_button]:h-auto [&_button]:min-h-10 [&_button]:max-w-full [&_button]:whitespace-normal" style={{ maxWidth: '64rem', width: 'calc(100% - 2rem)', maxHeight: '85vh', overflowY: 'auto' }}>
    <DialogHeader className="text-left"><DialogTitle className="pr-7 leading-6 tracking-normal">{discard ? 'Keep your unsaved correction?' : 'Discussion and conclusions'}</DialogTitle><DialogDescription>{discard ? 'Discarding removes this working correction, not any saved section.' : 'Local wording review against saved study material. It is not factual verification, supervisor approval or a marking-guide assessment.'}</DialogDescription></DialogHeader>
    {discard ? <div className="flex flex-wrap gap-3"><Button ref={keep} onClick={() => setDiscard(null)}>Keep editing</Button><Button variant="outline" onClick={() => leave(discard, true)}>Discard correction</Button></div> : <>
      {operation && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={16} className="shrink-0 animate-spin" aria-hidden="true"/>{operation}...</p>}
      {error && <div ref={errorFocus} tabIndex={-1} className="outline-none"><WorkspaceStatusNote tone="danger" title="Wording action not completed" description={error}/></div>}
      {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
      <div className="flex flex-wrap items-end gap-4"><div className="grid min-w-0 gap-2"><Label htmlFor="report-wording-section">Section</Label><select id="report-wording-section" className="h-11 min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm" value={component} disabled={busy || !!proposal} onChange={event => leave(event.target.value as ReportWordingComponent)}>{reportWordingComponents.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div><Button variant="outline" disabled={busy} onClick={() => leave('findings')}><Table2 size={16}/>Open findings tables</Button></div>
      <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">{saved ? 'Correction saved' : proposal ? 'Compare before saving' : 'Saved section and working correction'}</h3>
      {project.updatedAt !== base.updatedAt && <WorkspaceStatusNote tone="warning" title="Saved report changed elsewhere" description="Keep this correction. Reopen the current report before saving."/>}
      {!opened && !busy && <p className="text-sm text-muted-foreground">No correction has been opened. Your report text has not changed.</p>}
      {opened && !opened.source && <><WorkspaceStatusNote tone="warning" title="No saved text in this section" description="Write and save this section using your actual findings and sources, then return for wording correction. No discussion or conclusion has been invented."/><Button variant="outline" asChild><Link to={editingLink}>Write this section</Link></Button></>}
      {opened?.source && <>
        {!saved && opened.selected.status === 'current' && <p className="text-sm text-muted-foreground">The last wording correction matches this saved section and evidence context. This is not research approval.</p>}
        {!saved && opened.selected.status === 'changed' && <WorkspaceStatusNote tone="warning" title="Earlier wording record uses different input" description="The section or evidence context changed. The earlier record is not carried forward as a current check."/>}
        {checks?.warnings.slice(1).map(warning => <p key={warning} className="text-sm text-muted-foreground">{warning}</p>)}
        {saved ? <><WorkspaceTextField id="report-wording-saved" label="Saved correction text" value={working} readOnly style={{ minHeight: '16rem' }}/><Button variant="outline" disabled={busy} onClick={() => leave(component)}>Reopen saved section</Button></> : proposal ? <>
          <p className="text-sm">Only this section will be replaced with plain paragraphs. Existing formatting within it will be replaced; the original remains archived.</p>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2"><WorkspaceTextField id="report-wording-before" label="Before correction" value={proposal.correction.beforeText} readOnly style={{ minHeight: '16rem' }}/><WorkspaceTextField id="report-wording-after" label="After correction" value={proposal.correction.afterText} readOnly style={{ minHeight: '16rem' }}/></div>
          <label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1 shrink-0" type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)}/>I checked this comparison against my saved findings and sources and want to replace only this section.</label>
          <div className="flex flex-wrap gap-3"><Button disabled={busy || !confirmed} onClick={save}><Check size={16}/>Confirm wording correction</Button><Button variant="outline" disabled={busy} onClick={() => { setProposal(null); setConfirmed(false); setError(''); }}><ArrowLeft size={16}/>Back to editing</Button></div>
        </> : <>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2"><WorkspaceTextField id="report-wording-original" label="Original saved text" value={opened.source.text} readOnly style={{ minHeight: '18rem' }}/><WorkspaceTextField id="report-wording-working" label="Working correction" value={working} disabled={busy} onChange={event => { setWorking(event.target.value); setConfirmed(false); setError(''); setChanges([]); }} style={{ minHeight: '18rem' }}/></div>
          <div className="flex flex-wrap gap-3"><Button disabled={busy || !dirty || !working.trim()} onClick={preview}>Preview correction</Button><Button variant="outline" disabled={busy || !working.trim()} onClick={suggest}><WandSparkles size={16}/>Suggest wording</Button><Button size="icon" variant="outline" disabled={busy || !working} onClick={() => void copy()} aria-label="Copy working correction" title="Copy working correction"><Copy size={16}/></Button></div>
          {!!changes.length && <ul aria-label="Local wording changes" className="space-y-2 text-sm">{changes.map((change, index) => <li key={index} className="break-words border-b py-2"><span className="font-medium">{change.before}</span> to <span className="font-medium">{change.after || '(removed)'}</span><p className="text-muted-foreground">{change.reason}</p></li>)}</ul>}
          <p className="text-sm text-muted-foreground">Passages containing numbers, sources or research claims must stay exactly as saved. Change factual content in the report editor first, then reopen this review.</p>
        </>}
      </>}
      {evidence && <details className="min-w-0 border-t pt-4"><summary className="cursor-pointer text-sm font-medium">Saved findings and sources</summary><div className="mt-4 space-y-4">
        {evidence.tables.map((table, index) => <section key={index} className="min-w-0 space-y-2 border-b pb-3 text-sm"><h4 className="break-words font-semibold">{table.objective}</h4><p className="break-words">{table.title}</p><ul className="space-y-1">{table.rows.map(row => <li className="break-words" key={row.label}>{row.label}: {row.frequency}/{table.denominator} ({row.percentage}%)</li>)}</ul><p className="text-muted-foreground">{table.responseMode === 'multiple' ? 'Multiple responses; percentages may total over 100%.' : 'One answer per respondent.'} {table.denominatorNote}</p><p className="break-words text-muted-foreground">Source: {table.source}</p></section>)}
        <WorkspaceTextField id="report-wording-literature" label="Saved literature review, not independently verified" value={evidence.literatureText || 'No literature text saved.'} readOnly style={{ minHeight: '10rem' }}/>
        <WorkspaceTextField id="report-wording-references" label="Listed references, not independently verified" value={evidence.referenceText || 'No references listed.'} readOnly style={{ minHeight: '8rem' }}/>
        <WorkspaceTextField id="report-wording-sources" label="Saved source notes, not independently verified" value={evidence.sourceText || 'No source notes saved.'} readOnly style={{ minHeight: '8rem' }}/>
      </div></details>}
    </>}
  </DialogContent></Dialog>;
}
