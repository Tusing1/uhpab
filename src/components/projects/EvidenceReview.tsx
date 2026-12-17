import {useEffect,useMemo,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {checkRecord,compareExcerpt,evidenceRows,type EvidenceRow} from '@/lib/depthReview';
import {lookupRequest} from '@/lib/sourceReview';
import type {PlanStep} from '@/lib/studentPlan';

type Props={steps:PlanStep[];openStep:(step:PlanStep)=>void;disabled:boolean};
export function EvidenceReview({steps,openStep,disabled}:Props){
  const rows=useMemo(()=>evidenceRows(steps),[steps]);
  const [selected,select]=useState('');
  const row=rows.find(r=>r.label===selected)||rows[0];
  if(!row)return <p>No author-year citations detected. Review attribution manually.</p>;
  return <div className="min-w-0 space-y-3 pb-3 [overflow-wrap:anywhere]">
    <p>{rows.length} distinct citations · {rows.filter(r=>r.reference).length} single reference matches · {rows.filter(r=>r.doi).length} with DOI</p>
    <label className="block font-medium">Cited source
      <select className="mt-1 block w-full min-w-0 rounded border bg-background p-2" value={row.label} onChange={e=>select(e.target.value)}>
        {rows.map(r=><option key={r.label} value={r.label}>{r.label}{!r.reference?r.ambiguous?' - ambiguous':' - missing':''}</option>)}
      </select>
    </label>
    <SourceCheck key={JSON.stringify([row.label,row.reference,row.uses.map(u=>u.text)])} row={row} openStep={openStep} disabled={disabled}/>
  </div>;
}

function SourceCheck({row,openStep,disabled}:{row:EvidenceRow}&Pick<Props,'openStep'|'disabled'>){
  const [index,setIndex]=useState(0);
  const [excerpt,setExcerpt]=useState('');
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  const use=row.uses[index];
  async function check(){
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    const timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const res=await fetch(lookupRequest(row.doi).endpoint,{signal:controller.signal,referrerPolicy:'no-referrer',credentials:'omit'});
      if(!res.ok)throw Error();
      setStatus(checkRecord(row,(await res.json()).message));
    }catch{setStatus('Record unavailable. Open the publication to check manually.')}
    finally{clearTimeout(timeout);setBusy(false)}
  }
  return <>
    <p>{row.reference||(row.ambiguous?'Multiple entries match. Confirm the correct source.':'No reference entry found.')}</p>
    {row.doi&&<div className="flex flex-wrap items-center gap-3">
      <a className="text-primary underline" href={'https://doi.org/'+row.doi} target="_blank" rel="noreferrer">Open publication</a>
      <Button type="button" variant="outline" disabled={busy} onClick={check}>{busy?'Checking...':'Check DOI with Crossref'}</Button>
      <span role="status">{status}</span>
    </div>}
    {row.uses.length>1&&<select aria-label="Cited passage" className="block w-full rounded border bg-background p-2" value={index} onChange={e=>setIndex(Number(e.target.value))}>
      {row.uses.map((u,i)=><option key={i} value={i}>{i+1}. {u.step.label}</option>)}
    </select>}
    <button className="text-primary underline" type="button" disabled={disabled} onClick={()=>openStep(use.step)}>{use.step.label}</button>
    <blockquote className="max-h-48 overflow-auto border-l-2 pl-3">{use.text}</blockquote>
    <label className="block">Published excerpt for this passage (local only, not saved)
      <textarea className="mt-1 block min-h-24 w-full rounded border bg-background p-2" maxLength={8000} value={excerpt} onChange={e=>setExcerpt(e.target.value)}/>
    </label>
    {excerpt.trim()&&<p role="status">{compareExcerpt(use.text,excerpt)}</p>}
  </>;
}
