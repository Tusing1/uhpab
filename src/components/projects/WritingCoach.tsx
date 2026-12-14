import { useState, useEffect } from 'react';
import { coachReview, objectiveLinks, evidenceFor, paragraphs, practice, prompts, wording, type CoachDraft, type Review } from '@/lib/writingCoach';
import type { PlanStep } from '@/lib/studentPlan';

type Props = {
  draft:CoachDraft; section:string; component:string; purpose:string; check:string; tense:string;
  disabled:boolean; open:(step:PlanStep)=>void;
};
const control='min-h-11 min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm';
const action=control+' font-medium text-primary hover:bg-muted disabled:opacity-50';
const note='rounded-lg bg-muted/60 p-3 space-y-1';
function Pager({index,total,set,label}:{index:number;total:number;set:(n:number)=>void;label:string}) {
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <button type="button" className={action} onClick={()=>set(index-1)} disabled={!index}>Previous</button>
    <span role="status">{label} {index+1} of {total}</span>
    <button type="button" className={action} onClick={()=>set(index+1)} disabled={index+1>=total}>Next</button>
  </div>;
}
function Paragraph({review,props,objective}:{review:Review;props:Props;objective:string}) {
  const lines=paragraphs(review.active?.text || '');
  const [at,set]=useState(0);
  const [step,advance]=useState(0);
  const path=prompts(props.section,props.component,props.purpose,props.check);
  const i=Math.min(at,lines.length);
  const line=lines[i] || '';
  const changes=wording(line);
  const context=objectiveLinks(review.plan.chapters,props.section,objective);
  const [anchor,choose]=useState(0);
  const link=context[anchor] || context[0];
  const ref=link?.step;
  return <>
    <label className="block">Work on
      <select className={control+' mt-1 w-full'} value={i} onChange={e=>{set(+e.target.value);advance(0)}}>
        {lines.map((_,n)=><option key={n} value={n}>Paragraph {n+1}</option>)}
        <option value={lines.length}>New paragraph</option>
      </select>
    </label>
    {line && <p className={note+' max-h-44 overflow-auto'}>{line}</p>}
    <div className="space-y-2 border-l-2 border-teal-600 pl-3">
      <p className="font-medium">{path[step]}</p>
      {props.tense && <p>{props.tense}</p>}
      <Pager index={step} total={path.length} set={advance} label="Prompt"/>
    </div>
    {ref && <label className="block">Compare with another chapter
      <select value={context.indexOf(link)} className={control+' my-1 w-full'} onChange={e=>choose(+e.target.value)}>
        {context.map((s,n)=><option key={n} value={n}>{s.step.label}</option>)}
      </select>
      {!!link.matches.length && <span className="block text-muted-foreground">Shared terms · {link.matches.join(', ')}</span>}
      <span className="block max-h-36 overflow-auto whitespace-pre-line">{ref.text}</span>
    </label>}
    {line && <div className={note}><strong>Academic wording</strong>
      {changes.map(c=><p key={c.from}>“{c.from}” → “{c.to}”</p>)}
      {line.split(/[.!?]\s/).some(s=>s.split(/\s+/).length>35) && <p>One sentence exceeds 35 words. Try separating the claim from its explanation.</p>}
      {/\b(always|never|proves?|obviously|everyone)\b/i.test(line) && <p>Check whether the evidence justifies such a definite claim.</p>}
      <p>Revise in the editor. Keep quotations, numbers, citations and the original degree of certainty intact.</p>
    </div>}
  </>;
}

function Evidence({draft,objective}:{draft:CoachDraft;objective:string}) {
  const c=draft.chapters;
  const data=evidenceFor(objective,Array.isArray(c._literatureNotes)?c._literatureNotes:[],Array.isArray(c._sourcesLibrary)?c._sourcesLibrary:[]);
  if(!objective) return <p>Add specific objectives in Chapter One before comparing studies.</p>;
  return <>
    <strong>{data.count} distinct source records with located findings</strong>
    {!!data.excluded && <p>{data.excluded} incomplete or unlinked findings excluded. Check Literature notes in Chapter Two.</p>}
    {data.rows.map((r,i)=><div className={note} key={i}><strong>{r.label}</strong><p>{r.finding}</p><p className="text-muted-foreground">{r.location}</p></div>)}
    {data.count<2 ? <p>In Chapter Two, add findings and page or section locations from two different studies under Literature notes. Check that both address this objective.</p> :
      <><p><strong>Compare </strong>{data.comparison || 'Where do the results agree or differ? Consider the samples, methods and settings.'}</p>
        <p><strong>Local gap </strong>{data.gap || 'What is still unknown about your population or setting?'}</p>
        <p>Write one claim, cite the studies that support it, then explain what their differences mean for your objective. Verify each note against the original.</p></>}
  </>;
}

function Assessment({review,props}:{review:Review;props:Props}) {
  const {chapter,feedback,duplicates,missing}=review;
  const [limit,show]=useState(3);
  const jump=(s:PlanStep)=>s===review.active ? <p>Current section</p> :
    <button type="button" className={action} disabled={props.disabled} onClick={()=>props.open(s)}>Open {s.label}</button>;
  const empty=chapter.find(s=>!s.text);
  return <>
    <p>{chapter.filter(s=>s.text).length} of {chapter.length} sections drafted · {chapter.filter(s=>s.checked).length} self-reviewed</p>
    {empty && <div className={note}><p>Still blank · {empty.label}</p>{jump(empty)}</div>}
    {missing.map(({citation,step},i)=><div key={i} className={note}><p>Find the reference for {citation.text}.</p>{jump(step)}</div>)}
    {!!duplicates.length && <details><summary className="cursor-pointer font-medium">Repeated sentences ({duplicates.length})</summary>
      {duplicates.map(({first,again,sentence},i)=><div key={i} className={note}><p>{first.label} → {again.label}</p><p>“{sentence}”</p><p>Keep necessary restatements. Otherwise explain what the second passage adds.</p>{jump(again===review.active?first:again)}</div>)}
    </details>}
    <h5 className="font-semibold">Chapter and consistency checks ({feedback.length})</h5>
    {feedback.slice(0,limit).map((item,i)=><div className={note} key={i}>
      <strong>{item.priority} · {item.title}</strong><p>{item.reason}</p><p>{item.action}</p>{jump(item.target)}
    </div>)}
    {limit<feedback.length && <button type="button" className={action} onClick={()=>show(limit+3)}>Show more checks</button>}
    <p>{props.check} These prompts cannot establish accuracy or supervisor approval.</p>
  </>;
}
function Defence({review,objective,report}:{review:Review;objective:string;report:boolean}) {
  const cards=practice(review,objective,report);
  const [i,set]=useState(0);
  const card=cards[i];
  return <>
    <p className="text-base font-semibold">{card.question}</p>
    <p>Answer aloud in your own words before opening the cue.</p>
    <details key={i} className={note}><summary className="cursor-pointer font-medium">Check my answer</summary>
      <p>{card.hint}</p>
      {card.step ? <><strong>{card.step.label}</strong><p className="max-h-44 overflow-auto">{card.step.text}</p></> : <p>The supporting section is still blank. Identify what you need to confirm.</p>}
    </details>
    <Pager index={i} total={cards.length} set={set} label="Question"/>
  </>;
}
function Session({props,review}:{props:Props;review:Review}) {
  const [mode,set]=useState('Paragraph');
  const [index,choose]=useState(0);
  const objective=review.objectives[index] || '';
  return <div className="space-y-3 rounded-xl border p-3 leading-6 sm:p-4">
    <label className="block font-semibold">Writing task
      <select className={control+' mt-1 w-full'} value={mode} onChange={e=>set(e.target.value)}>
        {['Paragraph','Compare evidence','Chapter review','Defence practice'].map(m=><option key={m}>{m}</option>)}
      </select>
    </label>
    {mode!=='Chapter review' && (objective ? <div>
      <label>Focus objective
        <select className={control+' my-1 w-full'} value={index} onChange={e=>choose(+e.target.value)}>
          {review.objectives.map((_,i)=><option key={i} value={i}>Objective {i+1}</option>)}
        </select>
      </label><p>{objective}</p></div> : <p>{props.draft.title}</p>)}
    {mode==='Paragraph' && <Paragraph key={index} props={props} review={review} objective={objective}/>}
    {mode==='Compare evidence' && <Evidence draft={props.draft} objective={objective}/>}
    {mode==='Chapter review' && <Assessment review={review} props={props}/>}
    {mode==='Defence practice' && <Defence key={index} review={review} report={props.draft.type==='report'} objective={objective}/>}
  </div>;
}
export default function WritingCoach(props:Props) {
  const [expanded,toggle]=useState(false);
  const {draft,section,component}=props;
  const [review,update]=useState<Review|null|undefined>();
  useEffect(()=>{
    if(!expanded){update(undefined);return}
    const timer=setTimeout(()=>{
      try { update(coachReview(draft,section,component)); } catch { update(null); }
    },180);
    return ()=>clearTimeout(timer);
  },[expanded,draft.chapters,draft.title,draft.type,section,component]);
  return <details className="max-w-full text-sm [overflow-wrap:anywhere]" onToggle={e=>{if(e.target===e.currentTarget)toggle(e.currentTarget.open)}}>
    <summary className="cursor-pointer font-medium text-primary">Writing coach</summary>
    {expanded && (review===undefined ? <p role="status">Reading your draft…</p> : review ? <Session props={props} review={review}/> : <p>Could not read this draft. You can continue writing.</p>)}
  </details>;
}
