import { changedMeasures, reportReview } from '@/lib/resultReview';
import type { PlanStep, StudentPlan } from '@/lib/studentPlan';

type Props = {plan: StudentPlan; chapters: Record<string,unknown>; open: (s:PlanStep)=>void; disabled:boolean};
export function ResultChanges({plan,chapters,open,disabled}:Props) {
  if (!chapters._previousFindings) return null;
  const changes = changedMeasures(chapters);
  if (!changes.length) return null;
  const {pending} = reportReview(plan, chapters);
  return <details className="min-w-0 rounded-md border border-amber-300 bg-amber-50 px-4 text-sm text-amber-950 [overflow-wrap:anywhere]">
    <summary className="cursor-pointer py-3 font-semibold">Response changes · {changes.length} differences · {pending.length} sections to review</summary>
    <p>Your wording has not changed. Compare the last two batches, then check each passage and save its review.</p>
    <ul className="my-3 max-h-64 divide-y divide-amber-200 overflow-auto" tabIndex={0} aria-label="Previous and latest results">
      {changes.map(({measure,old,now},i)=><li key={i} className="py-2">
        <strong>{measure}</strong>
        <div className="grid gap-1 sm:grid-cols-2"><span>Before: {old}</span><strong>Now: {now}</strong></div>
      </li>)}
    </ul>
    {pending.map(s=><details key={s.section+s.component} className="border-t border-amber-200">
      <summary className="cursor-pointer py-3 font-medium">{s.label}</summary>
      <p className="max-h-48 overflow-auto whitespace-pre-line" tabIndex={0}>{s.text}</p>
      <button type="button" disabled={disabled} className="min-h-11 font-semibold underline" onClick={()=>open(s)}>Review {s.label}</button>
    </details>)}
  </details>;
}
