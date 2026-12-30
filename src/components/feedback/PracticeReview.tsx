import { useState } from 'react';
import { ClipboardCheck, MessageSquareText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useReportProblem } from '@/contexts/feedbackContextValue';
import { outcomes, pilotChecks, pilotStage, type PilotReview } from '@/lib/practicePilot';

export function PracticeReview({ topic }: Pick<PilotReview, 'topic'>) {
  const report = useReportProblem();
  const [perspective, setPerspective] = useState<PilotReview['perspective']>('Student');
  const [ratings, setRatings] = useState<Record<string, PilotReview['answers']>>({});
  const key = topic + ':' + perspective;
  const answers = ratings[key] || {};
  const count = pilotChecks.filter(([id]) => answers[id]).length;
  const review = { topic, perspective, answers };

  return <section id="practice-review" aria-labelledby="review-title" tabIndex={-1}
    className="scroll-mt-24 border-t pt-5 focus:outline-none">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 id="review-title" className="flex items-center gap-2 text-lg font-semibold">
          <ClipboardCheck className="text-primary" size={20} />Practice feedback
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{topic} &middot; Rate only the tasks you tried.</p>
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm">Reviewing as
        <select className="h-11 rounded-md border border-input bg-background px-3" value={perspective}
          onChange={e => setPerspective(e.target.value as PilotReview['perspective'])}>
          <option>Student</option><option>Supervisor</option>
        </select>
      </label>
    </div>
    <div className="mt-4 divide-y border-y">
      {pilotChecks.map(([id, label, description]) => <div key={id}
        className="grid min-w-0 items-center gap-3 py-4 md:grid-cols-[1fr_12rem] md:gap-8">
        <div>
          <label className="text-sm font-semibold" htmlFor={'pilot-' + id}>{label}</label>
          <p id={'hint-' + id} className="text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
        <select id={'pilot-' + id} aria-describedby={'hint-' + id} value={answers[id] || ''}
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          onChange={e => {
            const answer = outcomes.find(value => value === e.target.value);
            setRatings(current => ({ ...current, [key]: { ...current[key], [id]: answer } }));
          }}>
          <option value="">Not tried</option>
          {outcomes.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>)}
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" role="status">{count} of {pilotChecks.length} rated</p>
      <Button className="gap-2" disabled={!count}
        onClick={() => report({ tool: 'projects', stage: pilotStage(review), pilot: review })}>
        <MessageSquareText size={16} />Review feedback
      </Button>
    </div>
  </section>;
}
