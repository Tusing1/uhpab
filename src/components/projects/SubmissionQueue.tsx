import { useState } from 'react';
import { ArrowRight, ListChecks } from 'lucide-react';
import type { Task } from '@/lib/submissionWorkspace';

export function SubmissionQueue({tasks,disabled,go}:{tasks:Task[];disabled?:boolean;go:(t:Task)=>void}) {
  const [scope,choose]=useState('All');
  const [limit,show]=useState(5);
  const subset=(s:string)=>tasks.filter(t=>s==='All'||(s==='Fix first'?t.fix:t.area===s));
  const visible=subset(scope);
  return <section className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-base font-semibold"><ListChecks size={18}/>Correction list</h3>
      <select aria-label="Filter corrections" className="min-h-11 max-w-full rounded-md border bg-background px-2 text-base"
        value={scope} onChange={e=>{choose(e.target.value);show(5)}}>
        {['All','Fix first','Consistency','Evidence','Manuscript','Assessment'].map(s=>
          <option key={s} value={s}>{s} ({subset(s).length})</option>)}
      </select>
    </div>
    {!visible.length && <p role="status">No flags in this selection. Unrated criteria and final file checks are separate.</p>}
    <ol className="divide-y border-y">{visible.slice(0,limit).map((t,i)=>
      <li key={i} className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 py-3">
        <div className="min-w-0 flex-[1_1_24rem]">
          <p className={t.fix?'font-medium text-amber-800 dark:text-amber-300':'text-muted-foreground'}>{t.fix?'Fix first':'Review'} · {t.area}</p>
          <h4 className="font-semibold">{t.title}</h4>
          <p>{t.detail}</p>
        </div>
        <button type="button" disabled={disabled} onClick={()=>go(t)}
          className="flex min-h-11 min-w-0 max-w-full items-center gap-2 text-left font-medium text-primary hover:underline disabled:opacity-50">
          {t.editTitle?'Edit title':'Open '+t.target.label}<ArrowRight size={16} className="shrink-0"/>
        </button>
      </li>
    )}</ol>
    {visible.length>limit && <button type="button" className="min-h-11 font-medium text-primary" onClick={()=>show(limit+10)}>
      Show more corrections ({visible.length-limit} remaining)
    </button>}
  </section>;
}
