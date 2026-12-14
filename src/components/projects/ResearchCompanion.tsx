import { useMemo } from 'react';
import { ArrowRight, Route } from 'lucide-react';
import { companion, type Action } from '@/lib/researchCompanion';
import type { PlanStep, StudentPlan } from '@/lib/studentPlan';

type Props = { chapters: Record<string,any>; plan:StudentPlan; report:boolean; open:(s:PlanStep)=>void; disabled?:boolean };

export function ResearchCompanion({chapters,plan,report,open,disabled}:Props) {
  const review = useMemo(()=>{
    try { return companion(chapters,plan,report); }
    catch { return null; }
  },[chapters,plan,report]);
  if (!review) return <p role="alert">Automatic checks unavailable. Review each chapter and the original evidence manually.</p>;
  const {actions,coverage,stale}=review;
  const row=({title,detail,target,fix}:Action,i:number)=><li className="py-3" key={i}>
    <strong>{fix?'Fix: ':''}{title}</strong>
    <p className="mt-1 text-muted-foreground">{detail}</p>
    <button type="button" disabled={disabled} onClick={()=>open(target)}
      className="flex min-h-11 items-center gap-2 text-left font-medium text-primary hover:underline disabled:opacity-60">
      {target.label}<ArrowRight className="size-4 shrink-0" aria-hidden="true"/>
    </button>
  </li>;
  return <section aria-label="Research companion" className="min-w-0 border-y py-3 text-sm leading-6 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-semibold"><Route aria-hidden="true" className="size-4 text-primary"/>Research companion</h2>
      <span className="text-muted-foreground">{plan.remaining.length} sections awaiting review</span>
    </div>
    {actions.length>0 && <ul>{row(actions[0],0)}</ul>}
    <details>
      <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary">Objective links and follow-up ({actions.length})</summary>
      <p>Links show coded questions, not proof of coverage. Check interviews and manual findings separately.</p>
      {coverage.map(({objective,codes,results},i)=><div key={i} className="border-b py-3">
        <p className="font-medium">{i+1}. {objective}</p>
        <p>{codes.length?'Question codes: '+codes.join(', '):'No linked columns'}</p>
        {report && !results.length && <p>{stale?'Analysis needs review':'No imported summary'}</p>}
        {results.map(f=><div className="mt-2 border-l-2 border-primary/40 pl-3" key={f.code}>
          <strong>{f.code} · {f.measure}</strong>
          <p>{f.summary}</p>
          {f.rows.length>0 && <p className="text-muted-foreground">Use {f.valid} valid answers as the denominator. {Math.max(...f.rows.map(r=>r.frequency))*2<=f.valid?'No category has a majority.':''}</p>}
        </div>)}
      </div>)}
      <ul className="divide-y">{actions.slice(1).map(row)}</ul>
      <p className="text-muted-foreground">Open Prepare for submission for source, wording and file checks. These prompts do not certify your evidence.</p>
    </details>
  </section>;
}
