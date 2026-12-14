import { useState } from 'react';
import type { PlanStep } from '@/lib/studentPlan';
import { finalChecks, type Finding, type Ratings, type practiceGuide } from '@/lib/submissionReview';

const field='block w-full min-w-0 max-w-full truncate rounded-md border bg-background px-2 text-base min-h-11';
const button='min-h-11 rounded-md border px-3 py-2 text-left font-medium text-primary disabled:opacity-50';
type Props={guide:ReturnType<typeof practiceGuide>;ratings:Ratings;setRatings:(v:Ratings)=>void;issues:Finding[];
  open:(s:PlanStep)=>void;disabled?:boolean;proposal:boolean;report:boolean;refs:number};
export function Assessment({guide,ratings,setRatings,issues,open,disabled,proposal,report,refs}:Props){
  const [area,select]=useState('criteria');
  const [group,pick]=useState(0);
  const [item,choose]=useState(0);
  const [limit,expand]=useState(4);
  const section=guide.groups[group];
  const current=section.criteria[item];
  const list=issues.filter(i=>i.area===area);
  const jump=(s:PlanStep)=><button type="button" disabled={disabled} className={button} onClick={()=>open(s)}>Open {s.label}</button>;
  return <div className="space-y-3 rounded-xl border p-3">
    <label className="block font-medium">Check
      <select className={field} value={area} onChange={e=>{select(e.target.value);expand(4)}}>
        <option value="criteria">Practice marking guide</option>
        {['Sources','Wording',...(report?['Proposal']:[])].map(a=><option key={a} value={a}>{a==='Proposal'?'Compare proposal':a==='Wording'?'Repetition and quotations':'Citations and references'} ({issues.filter(i=>i.area===a).length})</option>)}
      </select>
    </label>
    {area==='criteria'?<>
      <p>Rate your own work against the adapted {report?'report':'proposal'} guide ({guide.total} marks). Your supervisor decides the final mark.</p>
      <div className="rounded-lg bg-muted p-3" role="status">
        <strong>{guide.earned} of {guide.assessed} rated marks · {guide.total-guide.assessed} pending</strong>
        <p>Missing earns zero, partial earns half and met earns full marks. Unrated criteria stay pending.</p>
      </div>
      <details className="border-b">
        <summary className="cursor-pointer py-3 font-medium">Section scores</summary>
        {guide.groups.map((g,i)=><button key={g.id} type="button" className="block min-h-11 w-full border-t py-2 text-left" onClick={()=>{pick(i);choose(Math.max(0,g.criteria.findIndex(c=>c.earned===undefined)))}}>
          <span className="font-medium text-primary">{g.title}</span>
          <span className="block">{g.earned} of {g.assessed} rated marks · {g.marks-g.assessed} pending</span>
        </button>)}
      </details>
      <label className="block">Section
        <select className={field} value={group} onChange={e=>{pick(+e.target.value);choose(0)}}>
          {guide.groups.map((g,i)=><option value={i} key={g.id}>{g.title} · {g.earned}/{g.assessed} rated · {g.marks-g.assessed} pending</option>)}
        </select>
      </label>
      <label className="block">Criterion {item+1} of {section.criteria.length}
        <select className={field} value={item} onChange={e=>choose(+e.target.value)}>
          {section.criteria.map((c,i)=><option key={c.id} value={i}>{c.earned===undefined?'○':'✓'} {c.label}</option>)}
        </select>
      </label>
      <div key={current.id} className="space-y-2">
        <h4 className="font-semibold">{current.label} · {current.marks} {current.marks===1?'mark':'marks'}</h4>
        <ul className="list-disc space-y-1 pl-5">{(current.standards||[current.guidance]).map(s=><li key={s}>{s}</li>)}</ul>
        {current.id==='reference-count' && <p>{refs} distinct complete author-year keys detected. Check the actual number of credible publications manually.</p>}
        {current.target && <>
          <p className="text-muted-foreground">{current.target.status==='Empty'?'No saved section text. Check the final file for this evidence.':current.target.status==='Check placeholder'?'A draft reminder remains in this section.':'Section status · '+current.target.status}</p>
          {issues.some(i=>i.target===current.target||i.other===current.target) && <p className="font-medium">Review flags here · {[...new Set(issues.filter(i=>i.target===current.target||i.other===current.target).map(i=>i.area))].join(', ')}</p>}
          <details className="rounded-md bg-muted px-3">
            <summary className="cursor-pointer py-3 font-medium">Read {current.target.label}</summary>
            <p className="max-h-56 overflow-auto whitespace-pre-line pb-3">{current.target.text||'No saved text detected here. Check generated pages, figures and attachments in your export.'}</p>
          </details>
          {jump(current.target)}
        </>}
        <label className="block font-medium">My rating
          <select className={field} value={ratings[current.id]??''} onChange={e=>{
            const next={...ratings};
            if(!e.target.value)delete next[current.id];else next[current.id]=Number(e.target.value) as 0|0.5|1;
            setRatings(next);
          }}>
            <option value="">Not checked</option><option value="0">Missing · 0</option>
            <option value="0.5">Partial · {current.marks/2}</option><option value="1">Met · {current.marks}</option>
          </select>
        </label>
        {current.earned!==undefined && current.earned<current.marks && <p className="border-l-2 border-teal-600 pl-3">{current.guidance}</p>}
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={button} disabled={!item&&!group} onClick={()=>{if(item)choose(item-1);else{choose(guide.groups[group-1].criteria.length-1);pick(group-1)}}}>Previous</button>
        <button type="button" className={button} disabled={item===section.criteria.length-1&&group===guide.groups.length-1} onClick={()=>{if(item<section.criteria.length-1)choose(item+1);else{pick(group+1);choose(0)}}}>Next criterion</button>
      </div>
      <p className="text-muted-foreground">Ratings last while this review is open. Download the submission checklist before leaving to keep a copy.</p>
    </>:<>
      {area==='Wording' && <p>Checks repeated sentences of ten or more words in this draft and possible missing quotation details. External publications are not searched.</p>}
      {area==='Sources' && <p>Author-year matches can miss unusual styles. Check every claim against the publication.</p>}
      {area==='Proposal' && <p>{proposal?'Compares the current linked proposal with your report. Changes in tense and actual recruitment may be intentional.':'No linked proposal text available. Compare the approved copy manually.'}</p>}
      {!list.length && (area!=='Proposal'||proposal) && <p>No differences or flags detected in these checks.</p>}
      {list.slice(0,limit).map((i,n)=><div className="space-y-2 border-t pt-3" key={n}>
        <strong>{i.title}</strong><p>{i.why}</p>
        {i.before && <details><summary className="cursor-pointer py-2 font-medium">Proposal and report wording</summary>
          <p className="max-h-48 overflow-auto whitespace-pre-line"><strong>Proposal </strong>{i.before}</p>
          <p className="max-h-48 overflow-auto whitespace-pre-line"><strong>Report </strong>{i.after}</p>
        </details>}
        {!i.before && i.after && <blockquote className="rounded-md bg-muted p-2">{i.after}</blockquote>}
        <p>{i.action}</p><div className="flex flex-wrap gap-2">{jump(i.target)}{i.other&&i.other!==i.target&&jump(i.other)}</div>
      </div>)}
      {limit<list.length&&<button type="button" className={button} onClick={()=>expand(limit+4)}>Show more</button>}
    </>}
  </div>;
}

export function FinalChecks({checks,setChecks}:{checks:number[];setChecks:(values:number[])=>void}){
  return <fieldset className="min-w-0 space-y-1 rounded-lg border p-3">
    <legend className="px-1 font-semibold">Final file checks · {checks.length}/{finalChecks.length}</legend>
    {finalChecks.map((label,i)=><label key={i} className="flex min-h-11 items-start gap-2 py-2">
      <input className="mt-1 h-4 w-4 shrink-0" type="checkbox" checked={checks.includes(i)} onChange={e=>setChecks(e.target.checked?[...checks,i]:checks.filter(n=>n!==i))}/>{label}
    </label>)}
    <p className="text-muted-foreground">Download to keep these checks. Recheck after editing or exporting again.</p>
  </fieldset>;
}
