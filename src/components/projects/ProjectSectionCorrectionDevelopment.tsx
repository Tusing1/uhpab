import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Loader2, Save, WandSparkles } from 'lucide-react';
import { useProjects } from '@/contexts/ProjectContext';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import type { OverviewHost } from '@/lib/researchWorkspace/projectOverviewHistory';
import type { SavedSectionReference } from '@/lib/researchWorkspace/sectionHandoff';
import type { PreparedSectionCorrection } from '@/lib/researchWorkspace/sectionCorrection';
import { openOverviewCorrection, previewOverviewCorrection, saveOverviewCorrection } from '@/lib/researchWorkspace/projectOverviewCorrection';
import type { HistorySelectionStatus } from './ProjectReviewHistoryPanel';
import { Button } from '@/components/ui/button';
import { WorkspaceStatusNote, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';

type LeaveTarget = 'dialog' | 'review';
type Source = Awaited<ReturnType<typeof openOverviewCorrection>>;
export default function ProjectSectionCorrectionDevelopment({ reference, host, status, closeRequest, onExit, onSaved }: {
  reference: SavedSectionReference; host: OverviewHost; status: HistorySelectionStatus; closeRequest: number;
  onExit: (target: LeaveTarget) => void; onSaved: () => void;
}) {
  const { updateProject } = useProjects();
  const [source, setSource] = useState<Source | null>(null), [working, setWorking] = useState('');
  const [proposal, setProposal] = useState<PreparedSectionCorrection | null>(null), [confirmed, setConfirmed] = useState(false);
  const [operation, setOperation] = useState('Opening saved section'), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [savedAt, setSavedAt] = useState(''), [discard, setDiscard] = useState<LeaveTarget | null>(null);
  const sequence = useRef(0), running = useRef(false), handledClose = useRef(0);
  const heading = useRef<HTMLHeadingElement | null>(null), keepEditing = useRef<HTMLButtonElement | null>(null);
  const dirty = !!source && !savedAt && working !== source.source.text;
  const saving = operation === 'Saving correction';
  useWritingNavigationGuard(dirty || saving);

  useEffect(() => {
    const generation = sequence, current = ++generation.current;
    void (async () => {
      try {
        const opened = await openOverviewCorrection(reference, host);
        if (current === generation.current) { setSource(opened); setWorking(opened.source.text); }
      } catch (failure) { if (current === generation.current) setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'The saved section could not be verified. Your manuscript is unchanged.'); }
      finally { if (current === generation.current) setOperation(''); }
    })();
    return () => { generation.current++; };
  }, [reference, host]);
  useEffect(() => { if (discard) keepEditing.current?.focus(); else heading.current?.focus(); }, [discard, proposal, source, savedAt]);
  const requestLeave = useCallback((target: LeaveTarget) => {
    if (saving) return;
    if (dirty) setDiscard(target); else onExit(target);
  }, [dirty, saving, onExit]);
  useEffect(() => {
    if (closeRequest !== handledClose.current) { handledClose.current = closeRequest; requestLeave('dialog'); }
  }, [closeRequest, requestLeave]);

  const run = async (label: string, action: (generation: number) => Promise<void>) => {
    if (running.current) return;
    running.current = true; const current = sequence.current;
    setOperation(label); setError(''); setNotice('');
    try { await action(current); }
    catch (failure) { if (current === sequence.current) { setConfirmed(false); setError(failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'This correction could not be confirmed. Keep your text and retry.'); } }
    finally { running.current = false; if (current === sequence.current) setOperation(''); }
  };
  const preview = () => void run('Preparing comparison', async current => {
    const prepared = await previewOverviewCorrection(reference, working, host);
    if (current === sequence.current) { setProposal(prepared); setConfirmed(false); }
  });
  const save = () => {
    if (!proposal || !confirmed || savedAt) return;
    void run('Saving correction', async current => {
      const saved = await saveOverviewCorrection(proposal, proposal.proposalHash, host, updateProject);
      if (current === sequence.current) { setSavedAt(saved.updatedAt); setConfirmed(false); onSaved(); }
    });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(working); setNotice('Correction copied.'); }
    catch { setError('Copy was not available. Your correction remains in the text field.'); }
  };

  return <section aria-label="Section correction workspace" className="min-w-0 space-y-4" data-preview="development-project-section-correction">
    {discard ? <section aria-label="Unsaved correction" className="space-y-4">
      <h3 className="font-semibold">Keep your unsaved correction?</h3><p className="text-sm text-muted-foreground">Your manuscript has not changed. Discarding removes this working correction, not the archived original.</p>
      <div className="flex flex-wrap gap-3"><Button ref={keepEditing} onClick={() => setDiscard(null)}>Keep editing</Button><Button variant="outline" onClick={() => onExit(discard)}>Discard correction</Button></div>
    </section> : <>
      <Button variant="ghost" className="gap-2" disabled={saving} onClick={() => requestLeave('review')}><ArrowLeft size={16}/>Back to review</Button>
      {operation && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>{operation}...</p>}
      {error && <WorkspaceStatusNote tone="danger" title="Correction not saved" description={error}/>}
      {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
      {source && <>
        <h3 tabIndex={-1} ref={heading} className="font-semibold outline-none">{savedAt ? 'Correction saved' : proposal ? 'Compare before saving' : 'Edit a separate correction'}</h3>
        {savedAt ? <>
          <WorkspaceStatusNote tone="success" title="Section saved; original preserved" description="The earlier review still belongs to its original text. Save and review the corrected version before treating it as checked."/>
          <WorkspaceTextField id="overview-saved-correction" label="Saved correction text" value={proposal?.afterText || working} readOnly style={{ minHeight: '12rem' }}/>
        </> : <>
          {status !== 'current' && <WorkspaceStatusNote tone="warning" title={status === 'checking' ? 'Checking saved draft' : 'Saved draft changed'} description="Your working correction is still here. A changed draft must be reopened and reviewed before this correction can be saved."/>}
          {proposal ? <>
            <p className="text-sm text-muted-foreground">This replaces only the selected section with plain paragraphs. Formatting within that section will be replaced. The original stays archived.</p>
            <div className="grid min-w-0 gap-4 lg:grid-cols-2"><WorkspaceTextField id="overview-correction-before" label="Before correction" value={proposal.beforeText} readOnly style={{ minHeight: '12rem' }}/><WorkspaceTextField id="overview-correction-after" label="After correction" value={proposal.afterText} readOnly style={{ minHeight: '12rem' }}/></div>
            <label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" className="mt-1 shrink-0" checked={confirmed} disabled={!!operation || status !== 'current'} onChange={event => setConfirmed(event.target.checked)}/>I checked the facts, figures and citations and want to replace this section.</label>
            <div className="flex flex-wrap gap-3"><Button disabled={!!operation || !confirmed || status !== 'current'} onClick={save} className="gap-2"><Check size={16}/>Confirm and save</Button><Button variant="outline" disabled={!!operation} onClick={() => { setProposal(null); setConfirmed(false); setError(''); }}>Back to editing</Button></div>
          </> : <>
            <div className="grid min-w-0 gap-4 lg:grid-cols-2"><WorkspaceTextField id="overview-correction-original" label="Original saved section" value={source.source.text} readOnly style={{ minHeight: '16rem' }}/><WorkspaceTextField id="overview-working-correction" label="Working correction" value={working} disabled={!!operation} onChange={event => { setWorking(event.target.value); setConfirmed(false); setError(''); }} style={{ minHeight: '16rem' }}/></div>
            <div className="flex flex-wrap gap-3"><Button disabled={!!operation || !dirty || !working.trim() || status !== 'current'} onClick={preview} className="gap-2"><Save size={16}/>Preview correction</Button>
              {source.review.suggestedText !== source.source.text && <Button variant="outline" disabled={!!operation || status !== 'current'} onClick={() => { setWorking(source.review.suggestedText); setError(''); setNotice('Suggested wording loaded for your review. Nothing saved.'); }} className="max-w-full gap-2"><WandSparkles size={16}/>Use suggested wording</Button>}
            </div>
            <p className="text-sm text-muted-foreground">Wording suggestions are not factual, citation or marking-guide approval.</p>
          </>}
        </>}
        <Button variant="outline" disabled={!working || saving} onClick={() => void copy()} className="gap-2"><Copy size={16}/>Copy correction</Button>
      </>}
    </>}
  </section>;
}
