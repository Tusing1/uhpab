import {useState} from 'react';
import {codedTables,collectionPlan,type Mapping} from '@/lib/collectionPlan';
import type {Question} from '@/lib/studyData';
import {Button} from '@/components/ui/button';

type Props={html:string;objectives:string[];existing:Question[];save:(questions:Question[])=>void};
export function CollectionPlan({html,objectives,existing,save}:Props){
  const {blocks,issues}=codedTables(html);
  const [links,setLinks]=useState<Mapping[]>(()=>blocks.map(b=>{
    const saved=existing.find(q=>q.paper&&b.items.some(item=>item.code===q.code));
    const excluded=saved?.paper?.excluded;
    return {objective:saved&&objectives.includes(saved.objective)?saved.objective:'',
      exclude:b.choices.filter(a=>Array.isArray(excluded)?excluded.some(e=>e?.[0]===a.code):
        /^(no opportunity|cannot recall|not applicable|prefer not to answer)$/i.test(a.label)).map(a=>a.code)};
  }));
  const [confirmed,confirm]=useState(false);
  if(!blocks.length&&!issues.length)return null;
  const count=blocks.reduce((sum,b)=>sum+b.items.length,0);
  const plan=collectionPlan(html,objectives,links,existing);
  if(count&&!plan.items.length&&!plan.issues.length&&!plan.uncovered.length)return <p>{count} appendix questions linked. Confirm the codes and exclusions in Collection files before fieldwork.</p>;
  const blocked=!!plan.issues.length||!!plan.uncovered.length||!confirmed||!plan.items.length;
  return <details className="space-y-3 border-y py-3">
    <summary className="cursor-pointer font-semibold">Link Appendix 1 to data collection ({count} items)</summary>
    {blocks.map((b,i)=>{
      const link=links[i];
      function update(change:Partial<Mapping>){
        confirm(false);
        setLinks(links.map((l,n)=>i===n?{...l,...change}:l));
      }
      return <div key={i} className="space-y-2 border-t pt-3">
        <label className="block font-medium">Table {i+1}: {b.items.map(q=>q.code).join(', ')}
          <select className="mt-2 block min-h-11 w-full rounded border bg-background p-2" value={link.objective} onChange={e=>update({objective:e.target.value})}>
            <option value="">Choose objective</option>
            {objectives.map((o,n)=><option key={n} value={o}>{n+1}. {o}</option>)}
          </select>
        </label>
        <p>{link.objective}</p>
        <details><summary className="cursor-pointer py-2">Review questions</summary>{b.items.map(q=><p key={q.code}>{q.code}: {q.prompt}</p>)}</details>
        <fieldset><legend>Exclude from valid percentages</legend>
          <div className="flex flex-wrap gap-x-4">{b.choices.map(a=><label key={a.code} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={link.exclude.includes(a.code)} onChange={e=>update({exclude:e.target.checked?[...link.exclude,a.code]:link.exclude.filter(c=>c!==a.code)})}/>
            {a.code} = {a.label}
          </label>)}</div>
        </fieldset>
        <p>Valid answers per item: {b.choices.filter(a=>!link.exclude.includes(a.code)).map(a=>a.code).join(', ')||'None'}. Blanks and excluded codes are counted separately.</p>
      </div>
    })}
    <p>{objectives.length-plan.uncovered.length}/{objectives.length} objectives linked to questions</p>
    {plan.issues.map((issue,i)=><p key={i} className="text-amber-800">{issue}</p>)}
    <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>I checked the codes, objectives and exclusions against the analysis plan.</label>
    <Button type="button" disabled={blocked} onClick={()=>save([...existing,...plan.items])}>Add {plan.items.length} columns to draft</Button>
  </details>;
}
