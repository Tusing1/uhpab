import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import parse from 'html-react-parser';
import { ArrowLeft, Check, Edit3, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import type { Project } from '@/types';
import { useProjects } from '@/contexts/ProjectContext';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { localOverviewHistoryReader } from '@/lib/researchWorkspace/projectOverviewHistory';
import { createProjectRevisionArchive } from '@/lib/researchWorkspace/revisionArchive';
import { applyFindingsPublication, inspectObjectiveFindings, inspectFindingsPublication, prepareFindingsPublication, saveObjectiveTable, tableRows, type ObjectiveTable, type PreparedFindingsPublication } from '@/lib/researchWorkspace/objectiveFindings';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { WorkspaceInputField, WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';

const archive = createProjectRevisionArchive();
const empty = () => ({ objectiveKey: '', title: '', sourceReference: '', responseMode: 'single', denominator: '', denominatorNote: '', confirmed: false, rows: [{ label: '', frequency: '' }, { label: '', frequency: '' }] });
type Form = ReturnType<typeof empty>;
function TablePreview({ table }: { table: ObjectiveTable }) {
  return <section className="min-w-0 space-y-2"><h4 className="break-words font-medium">{table.input.title}</h4>
    <table className="w-full table-fixed border-collapse text-sm"><thead><tr className="border-y text-left"><th className="w-1/2 py-2 pr-2">Category</th><th className="px-1 py-2 text-right">Count</th><th className="py-2 pl-1 text-right">%</th></tr></thead><tbody>{tableRows(table).map(row => <tr key={row.label} className="border-b"><td className="break-words py-2 pr-2">{row.label}</td><td className="px-1 py-2 text-right">{row.frequency}</td><td className="py-2 pl-1 text-right">{row.percentage}</td></tr>)}</tbody></table>
    <p className="text-sm text-muted-foreground">Respondent denominator: {table.input.denominator}. {table.input.responseMode === 'multiple' ? 'Multiple answers; percentages can total more than 100%.' : 'One answer per respondent.'}</p><p className="break-words text-sm text-muted-foreground">Source: {table.input.sourceReference}</p>
  </section>;
}

export default function ObjectiveFindingsDevelopment({ project, ownerId, onClose }: { project: Project; ownerId: string; onClose: () => void }) {
  const { updateProject } = useProjects();
  const [base, setBase] = useState(project), [inspection, setInspection] = useState<Awaited<ReturnType<typeof inspectObjectiveFindings>> | null>(null);
  const [publicationStatus, setPublicationStatus] = useState(''), [mode, setMode] = useState<'list' | 'edit' | 'publish'>('list');
  const [form, setForm] = useState<Form>(empty), [tableId, setTableId] = useState<string | undefined>();
  const [proposal, setProposal] = useState<PreparedFindingsPublication | null>(null), [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [discard, setDiscard] = useState<'list' | 'close' | null>(null);
  const initial = useRef<Form>(empty()), sequence = useRef(0), running = useRef(false), keep = useRef<HTMLButtonElement | null>(null), heading = useRef<HTMLHeadingElement | null>(null), errorFocus = useRef<HTMLDivElement | null>(null);
  const readSaved = useMemo(() => localOverviewHistoryReader(ownerId, project.id, { getItem: key => window.localStorage.getItem(key) }), [ownerId, project.id]);
  const host = useMemo(() => ({ ownerId, projectId: project.id, archive, readSaved }), [ownerId, project.id, readSaved]);
  const dirty = mode === 'edit' && JSON.stringify(form) !== JSON.stringify(initial.current);
  useWritingNavigationGuard(dirty || busy);
  useEffect(() => {
    let active = true;
    void inspectFindingsPublication(base).then(result => { if (active) { setInspection(result.inspection); setPublicationStatus(result.status); } }).catch(failure => { if (active) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'Saved findings could not be verified.'); });
    return () => { active = false; };
  }, [base]);
  useEffect(() => { const generation = sequence; return () => { generation.current++; }; }, []);
  useEffect(() => { if (discard) keep.current?.focus(); else heading.current?.focus(); }, [discard, mode]);
  useEffect(() => { if (error) errorFocus.current?.focus(); }, [error]);
  const leave = (target: 'list' | 'close') => {
    if (busy) return;
    if (dirty && !discard) { setDiscard(target); return; }
    setDiscard(null); setError('');
    if (target === 'close') onClose(); else { setMode('list'); setProposal(null); }
  };
  const run = async (action: (current: number) => Promise<void>) => {
    if (running.current) return;
    running.current = true; const current = ++sequence.current; setBusy(true); setError(''); setNotice('');
    try { await action(current); }
    catch (failure) { if (current === sequence.current) { setConfirmed(false); setForm(previous => ({ ...previous, confirmed: false })); setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'The findings action could not be confirmed. Keep your entries and retry.'); } }
    finally { running.current = false; if (current === sequence.current) setBusy(false); }
  };
  const edit = (table?: ObjectiveTable) => {
    const summary = inspection?.summary.record;
    const choiceMatches = inspection?.choices.some(choice => choice.key === table?.input.objectiveKey && choice.text === table?.objectiveText);
    const next = table ? { ...table.input, objectiveKey: choiceMatches ? table.input.objectiveKey : '', denominator: String(table.input.denominator), confirmed: false, rows: table.input.rows.map(row => ({ label: row.label, frequency: String(row.frequency) })) } : { ...empty(), denominator: String(summary?.input.completed || '') };
    initial.current = next; setForm(next); setTableId(table?.id); setMode('edit'); setError(''); setNotice('');
  };
  const field = (key: Exclude<keyof Form, 'rows' | 'confirmed'>, value: string) => { setForm(previous => ({ ...previous, [key]: value, confirmed: false })); setError(''); };
  const rowField = (index: number, key: 'label' | 'frequency', value: string) => { setForm(previous => ({ ...previous, confirmed: false, rows: previous.rows.map((row, i) => i === index ? { ...row, [key]: value } : row) })); setError(''); };
  const save = () => void run(async current => {
    if (!/^\d+$/.test(form.denominator) || form.rows.some(row => !/^\d+$/.test(row.frequency))) throw new Error('Enter whole numbers for the denominator and every category count. Empty counts are not treated as zero.');
    const saved = await saveObjectiveTable(base, { ...form, denominator: Number(form.denominator), rows: form.rows.map(row => ({ label: row.label, frequency: Number(row.frequency) })) }, tableId, host, updateProject);
    if (current === sequence.current) { initial.current = form; setBase(saved); setMode('list'); setNotice('Findings table saved. The report text is unchanged until you preview and confirm it.'); }
  });
  const preview = () => void run(async current => { const prepared = await prepareFindingsPublication(base, host); if (current === sequence.current) { setProposal(prepared); setConfirmed(false); setMode('publish'); } });
  const publish = () => {
    if (!proposal || !confirmed) return;
    void run(async current => { const saved = await applyFindingsPublication(proposal, proposal.proposalHash, host, updateProject); if (current === sequence.current) { setBase(saved); setMode('list'); setProposal(null); setConfirmed(false); setNotice('Objective findings and table register saved. Earlier text remains archived; no review approval was awarded.'); } });
  };
  return <Dialog open onOpenChange={next => { if (!next) leave('close'); }}><DialogContent onCloseAutoFocus={event => event.preventDefault()} className="[&_button]:h-auto [&_button]:min-h-10 [&_button]:max-w-full [&_button]:whitespace-normal [&_td]:break-words" style={{ maxWidth: '56rem', width: 'calc(100% - 2rem)', maxHeight: '85vh', overflowY: 'auto' }} data-preview="development-project-objective-findings">
    <DialogHeader className="text-left"><DialogTitle className="pr-7 leading-6 tracking-normal">{discard ? 'Keep your unsaved table?' : mode === 'edit' ? 'Enter objective findings' : mode === 'publish' ? 'Preview report findings' : 'Objective findings'}</DialogTitle><DialogDescription>{discard ? 'Discarding removes these unsaved entries, not any saved table.' : 'Student-entered counts linked to the saved study summary. No statistical significance or data authenticity is certified.'}</DialogDescription></DialogHeader>
    {discard ? <div className="flex flex-wrap gap-3"><Button ref={keep} onClick={() => setDiscard(null)}>Keep editing</Button><Button variant="outline" onClick={() => leave(discard)}>Discard table edits</Button></div> : <>
      {busy && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>Working with saved findings...</p>}
      {error && <div ref={errorFocus} tabIndex={-1} className="outline-none"><WorkspaceStatusNote tone="danger" title="Findings action not completed" description={error}/></div>}
      {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
      {project.updatedAt !== base.updatedAt && <WorkspaceStatusNote tone="warning" title="Saved report changed elsewhere" description="Your entries remain here. Reopen the current report before saving."/>}
      <h3 tabIndex={-1} ref={heading} className="font-semibold outline-none">{mode === 'edit' ? 'Category counts' : mode === 'publish' ? 'Check the replacement' : 'Saved tables'}</h3>
      {mode === 'list' && inspection && <>
        {inspection.requirement && <WorkspaceStatusNote tone="warning" title="Study details required" description={inspection.requirement}/>}
        {inspection.requirement && <Button variant="outline" asChild><Link to={`/projects/${encodeURIComponent(project.id)}/edit?section=chapter1&component=specificObjectives`}>Open saved objectives</Link></Button>}
        {!!inspection.choices.length && <p className="text-sm">{inspection.covered} of {inspection.choices.length} saved objectives have current tables. This is coverage, not marks.</p>}
        <div className="flex flex-wrap gap-3"><Button disabled={busy || !!inspection.requirement || inspection.tables.length >= 20} onClick={() => edit()}><Plus size={16}/>Add findings table</Button><Button variant="outline" disabled={busy || !!inspection.requirement || !inspection.covered} onClick={preview}>Preview report findings</Button></div>
        {publicationStatus === 'changed' && <WorkspaceStatusNote tone="warning" title="Report findings need reconciliation" description="The saved tables, study summary or report text changed. Preview and confirm the current findings before exporting or drafting from this managed section."/>}
        <ul className="divide-y">{inspection.tables.map(({ table, status }) => <li key={table.id} className="space-y-3 py-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{table.objectiveText}</p><p className="mt-1 text-sm text-muted-foreground">{status === 'current' ? 'Current study input' : 'Earlier study input; not included in report preview'}</p></div><Button variant="outline" disabled={busy || !!inspection.requirement} onClick={() => edit(table)} aria-label={`Edit table ${table.input.title}`}><Edit3 size={16}/>Edit table</Button></div><TablePreview table={table}/></li>)}</ul>
      </>}
      {mode === 'edit' && inspection && <>
        <div className="grid min-w-0 gap-2"><Label htmlFor="findings-objective">Saved objective</Label><select id="findings-objective" className="h-11 min-w-0 max-w-full rounded-md border border-foreground/35 bg-card px-3 text-sm" value={form.objectiveKey} disabled={busy} onChange={event => field('objectiveKey', event.target.value)}><option value="">Choose an objective</option>{inspection.choices.map((choice, index) => <option key={choice.key} value={choice.key}>Objective {index + 1}</option>)}</select><p className="break-words text-sm text-muted-foreground">{inspection.choices.find(choice => choice.key === form.objectiveKey)?.text}</p></div>
        <WorkspaceInputField id="findings-title" label="Table title" value={form.title} disabled={busy} onChange={event => field('title', event.target.value)}/>
        <WorkspaceInputField id="findings-source" label="Table data source reference" value={form.sourceReference} disabled={busy} onChange={event => field('sourceReference', event.target.value)}/>
        <div className="grid gap-4 sm:grid-cols-2"><div className="grid gap-2"><Label htmlFor="findings-mode">Answers per respondent</Label><select id="findings-mode" className="h-11 min-w-0 rounded-md border border-foreground/35 bg-card px-3 text-sm" value={form.responseMode} disabled={busy} onChange={event => field('responseMode', event.target.value)}><option value="single">One answer</option><option value="multiple">Multiple answers</option></select></div><WorkspaceInputField id="findings-denominator" label="Respondent denominator" type="number" min={1} max={inspection.summary.record?.input.completed} value={form.denominator} disabled={busy} onChange={event => field('denominator', event.target.value)}/></div>
        <WorkspaceInputField id="findings-subset" label="Reason for a smaller denominator, if applicable" value={form.denominatorNote} disabled={busy} onChange={event => field('denominatorNote', event.target.value)}/>
        <div className="space-y-3">{form.rows.map((row, index) => <div key={index} className="grid min-w-0 grid-cols-[minmax(0,1fr)_5rem_2.5rem] items-end gap-2"><WorkspaceInputField id={`finding-category-${index}`} label={`Category ${index + 1}`} value={row.label} disabled={busy} onChange={event => rowField(index, 'label', event.target.value)}/><WorkspaceInputField id={`finding-count-${index}`} label={`Count ${index + 1}`} type="number" min={0} value={row.frequency} disabled={busy} onChange={event => rowField(index, 'frequency', event.target.value)}/><Button size="icon" variant="ghost" title={`Remove category ${index + 1}`} aria-label={`Remove category ${index + 1}`} disabled={busy || form.rows.length <= 2} onClick={() => setForm(previous => ({ ...previous, confirmed: false, rows: previous.rows.filter((_, i) => i !== index) }))}><Trash2 size={16}/></Button></div>)}</div>
        <Button variant="outline" className="justify-self-start" disabled={busy || form.rows.length >= 30} onClick={() => setForm(previous => ({ ...previous, confirmed: false, rows: [...previous.rows, { label: '', frequency: '' }] }))}><Plus size={16}/>Add category</Button>
        <label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1 shrink-0" type="checkbox" checked={form.confirmed} disabled={busy} onChange={event => setForm(previous => ({ ...previous, confirmed: event.target.checked }))}/>These category counts come from my anonymized study data.</label>
        <div className="flex flex-wrap gap-3"><Button disabled={busy || !form.confirmed} onClick={save}><Save size={16}/>Save findings table</Button><Button variant="outline" disabled={busy} onClick={() => leave('list')}><ArrowLeft size={16}/>Back to tables</Button></div>
      </>}
      {mode === 'publish' && proposal && inspection && <>
        <p className="text-sm">This replaces only the objective findings section and updates its managed table-register entries. The earlier manuscript is preserved. {proposal.covered} of {proposal.totalObjectives} objectives are covered; {proposal.earlierTables} earlier-input tables are excluded.</p>
        <WorkspaceTextField id="findings-before" label="Existing objective findings" value={stripHtmlWithBreaks(proposal.beforeHtml)} readOnly style={{ minHeight: '8rem' }}/>
        {/* Only the locally generated renderer output is parsed; every input label is escaped there. */}
        <section aria-label="Replacement findings preview" className="min-w-0 space-y-3 break-words text-sm [&_h3]:font-semibold [&_table]:w-full [&_table]:table-fixed [&_td]:border-b [&_td]:p-1.5 [&_th]:border-y [&_th]:p-1.5 [&_th]:text-left [&_th:first-child]:w-2/5">{parse(proposal.afterHtml)}</section>
        <label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1 shrink-0" type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.target.checked)}/>Replace the objective findings with the previewed counts and tables.</label>
        <div className="flex flex-wrap gap-3"><Button disabled={busy || !confirmed} onClick={publish}><Check size={16}/>Confirm findings replacement</Button><Button variant="outline" disabled={busy} onClick={() => { setMode('list'); setProposal(null); setConfirmed(false); }}><ArrowLeft size={16}/>Back to tables</Button></div>
      </>}
    </>}
  </DialogContent></Dialog>;
}
