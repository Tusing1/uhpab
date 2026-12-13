import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/contexts/ProjectContext';
import { Button } from '@/components/ui/button';
import { WorkspaceStatusNote } from '@/components/workspace/WorkspaceWorkflow';
import { applyProjectCorrection, prepareProjectCorrection, sectionEditorUrl, type ProjectSectionSource } from '@/lib/projectCorrection';
import { toast } from 'sonner';

export function ProjectCorrectionReview({ source, originalText, improvedText, disabled }: {
  source: ProjectSectionSource; originalText: string; improvedText: string; disabled: boolean;
}) {
  const { user } = useAuth();
  const { readSavedProject, updateProject } = useProjects();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof prepareProjectCorrection>> | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [working, setWorking] = useState(false);
  const lock = useRef(false);
  const identity = `${user?.id}:${JSON.stringify(source)}:${originalText}:${improvedText}`;
  const latest = useRef(identity); latest.current = identity;
  useEffect(() => { setPreview(null); setError(''); setSaved(false); }, [identity]);

  const run = async (save: boolean) => {
    if (lock.current || disabled || source.ownerId !== user?.id) return;
    lock.current = true; setWorking(true); setError('');
    const started = identity;
    try {
      if (save) {
        if (!preview || preview.improvedText !== improvedText || preview.originalText !== originalText) throw new Error('Preview this version before saving.');
        await applyProjectCorrection({ source, originalText, improvedText, confirmedToken: preview.token }, user.id, readSavedProject, async project => {
          if (latest.current !== started) throw new Error('The review changed. Nothing was saved.');
          return updateProject(project);
        });
        if (latest.current === started) { setSaved(true); setPreview(null); toast.success('Correction saved to this section', { description: 'Earlier review results were not changed.' }); }
      } else {
        const project = await readSavedProject(source.projectId);
        if (!project) throw new Error('The saved project is unavailable. Nothing was changed.');
        const next = await prepareProjectCorrection(project, user.id, source, originalText, improvedText);
        if (latest.current === started) setPreview(next);
      }
    } catch (cause) { if (latest.current === started) { setPreview(null); setError(cause instanceof Error ? cause.message : 'The correction could not be confirmed.'); } }
    finally { lock.current = false; setWorking(false); }
  };
  return <section aria-label="Save correction to manuscript" className="mt-5 space-y-3 border-y py-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Saved manuscript section</h2><p className="text-sm text-muted-foreground">{source.section} / {source.component}. Review the wording before replacing this section.</p></div>
      <Button asChild variant="outline"><Link to={sectionEditorUrl(source)}>Open section</Link></Button>
    </div>
    {source.ownerId !== user?.id && <WorkspaceStatusNote tone="warning" title="Different account" description="Open this review in the manuscript owner's account. No correction can be saved here." />}
    {error && <WorkspaceStatusNote tone="warning" title="Nothing saved" description={error} />}
    {saved ? <WorkspaceStatusNote tone="success" title="Section saved" description="Open the manuscript to continue. This saved review still describes the earlier version; it has not been re-marked." /> : <>
      <Button variant="outline" onClick={() => void run(false)} disabled={disabled || working || source.ownerId !== user?.id || originalText === improvedText || !improvedText.trim()} className="gap-2"><Eye size={16} />{working ? 'Checking saved version...' : 'Preview section replacement'}</Button>
      {preview && <div className="space-y-4 border-l-2 border-primary pl-4">
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <div className="min-w-0"><h3 className="text-sm font-semibold">Current saved text</h3><p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-sm">{preview.originalText}</p></div>
          <div className="min-w-0"><h3 className="text-sm font-semibold">Replacement to save</h3><p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-sm">{preview.improvedText}</p></div>
        </div>
        <p className="text-sm text-muted-foreground">Confirm that meaning, facts and citations are correct. Saving replaces only this section and clears its reviewed status. Other sections and saved review results stay unchanged.</p>
        <div className="flex flex-wrap gap-3"><Button onClick={() => void run(true)} disabled={working || disabled} className="gap-2"><Check size={16} />Accept and save section</Button><Button variant="outline" onClick={() => setPreview(null)} disabled={working} className="gap-2"><X size={16} />Keep original</Button></div>
      </div>}
    </>}
  </section>;
}
