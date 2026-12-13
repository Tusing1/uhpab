import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Check, ArrowRight } from 'lucide-react';
import { inspectManuscript, applyManuscriptCorrections } from '@/lib/manuscriptCorrection';
import { manuscriptPlainText } from '@/lib/manuscriptContent';

export function ManuscriptCorrectionDialog({ open, onOpenChange, project, onApply, onEdit }: {
  open: boolean; onOpenChange: (open: boolean) => void;
  project: { title: string; type: 'proposal' | 'report'; chapters: Record<string, unknown> };
  onApply: (chapters: Record<string, unknown>) => void;
  onEdit: (section: string, component: string) => void;
}) {
  const issues = useMemo(() => open ? inspectManuscript(project) : [], [open, project]);
  const groups = useMemo(() => {
    const grouped = new Map<string, typeof issues>();
    for (const issue of issues) { const key = `${issue.section}.${issue.component}`; grouped.set(key, [...(grouped.get(key) || []), issue]); }
    return [...grouped.values()].map(entries => ({ entries, issue: [...entries].reverse().find(item => item.after !== undefined) || entries[0], blocking: entries.some(item => item.blocking) }));
  }, [issues]);
  const [selected, setSelected] = useState<string[]>([]), [error, setError] = useState('');
  const apply = () => {
    try { const next = applyManuscriptCorrections(project, issues.filter(issue => selected.includes(issue.id))); onApply(next.chapters); setSelected([]); setError(''); onOpenChange(false); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Reopen the correction preview.'); }
  };
  return <Dialog open={open} onOpenChange={value => { setSelected([]); setError(''); onOpenChange(value); }}><DialogContent className="max-h-[90dvh] max-w-5xl overflow-y-auto">
    <DialogHeader><DialogTitle>Review manuscript corrections</DialogTitle><DialogDescription>Choose corrections to place in your working draft. Nothing is saved automatically. References, data and review history are not rewritten.</DialogDescription></DialogHeader>
    {!issues.length && <p role="status">No structural correction was identified. This is not academic approval; inspect the completed document before submission.</p>}
    <div className="divide-y">{groups.map(({ issue, entries, blocking }) => <section key={`${issue.section}.${issue.component}`} className="min-w-0 space-y-3 py-4">
      <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{issue.title}</h3><span className={`shrink-0 text-xs font-semibold ${blocking ? 'text-destructive' : 'text-muted-foreground'}`}>{blocking ? 'Resolve before export' : 'Review'}</span></div>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-6">{entries.map(entry => <li key={entry.id}>{entry.reason}</li>)}</ul>
      {issue.after !== undefined ? <><div className="grid min-w-0 gap-4 md:grid-cols-2">{[['Current text', issue.before], ['Proposed text', issue.after]].map(([label, value]) => <div key={label} className="min-w-0"><h4 className="mb-2 text-xs font-semibold">{label}</h4><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded border bg-muted/30 p-3 font-sans text-sm leading-6">{manuscriptPlainText(value)}</pre></div>)}</div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><Checkbox checked={selected.includes(issue.id)} onCheckedChange={checked => setSelected(current => checked ? [...current, issue.id] : current.filter(id => id !== issue.id))}/>Use this correction</label></>
        : <Button type="button" variant="outline" className="gap-2" onClick={() => { onOpenChange(false); onEdit(issue.section, issue.component); }}>Open this section<ArrowRight size={16}/></Button>}
    </section>)}</div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-background pt-3"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Close</Button><Button type="button" className="gap-2" disabled={!selected.length} onClick={apply}><Check size={16}/>Apply selected to working draft</Button></div>
  </DialogContent></Dialog>;
}
