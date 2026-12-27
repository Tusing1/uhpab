import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { requestReview, reviewPath, threadsFor, type Assignment, type Review } from '@/lib/manuscriptReview';

export function SupervisorCorrection({assignment,thread,project,section,disabled,owner}:{
  assignment:string; thread:string; project:string; section:string; disabled:boolean; owner:string;
}) {
  const navigate = useNavigate();
  const query = useQuery({
    queryKey:['supervisor-note',owner,project,assignment,thread],
    gcTime:0, retry:false,
    queryFn:async()=>{
      const list = await requestReview<Assignment[]>('list');
      const match = list.find(a=>a.id===assignment && a.role==='student' && a.project===project);
      if (!match) throw Error('No matching assignment.');
      const review = await requestReview<Review>('read',assignment);
      const note = threadsFor(review).find(t=>t.root.id===thread);
      if (!note) throw Error('No matching comment.');
      return {match,note};
    }
  });
  if(query.isPending) return <p role="status">Loading supervisor feedback...</p>;
  if(query.error) return <p role="alert">This correction is unavailable. Check the review inbox.</p>;
  const {match,note} = query.data;
  const here = note.root.section===section;
  return <section aria-label="Supervisor feedback" className="mb-3 space-y-2 border-l-4 border-primary bg-muted p-4 text-sm [overflow-wrap:anywhere]">
    <h2 className="font-semibold">{match.partner} · Version {note.root.version} · Paragraph {note.root.paragraph+1}</h2>
    {here ? <>
      <blockquote className="max-h-32 overflow-auto font-serif text-base" tabIndex={0}>{note.root.quote}</blockquote>
      <p>{note.root.message}</p>
      {note.history.filter(h=>h.actor==='supervisor' && h.message).slice(-1).map(h=><p key={h.id}>Follow-up: {h.message}</p>)}
    </> : <p>The requested correction is in another section.</p>}
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" disabled={disabled} onClick={()=>navigate(reviewPath(match,thread))}>Return to review</Button>
      <span>{match.closed?'Assignment ended.':note.status==='resolve'?'Resolved.':disabled?'Finish and save your edits before returning.':'Your edits stay private until you send a revised version.'}</span>
    </div>
  </section>;
}
