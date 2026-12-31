import {useEffect,useMemo,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {managedWriting,studentWriting} from '@/lib/studentWriting';
import {generateWriting} from '@/lib/personalWritingProvider';
import {reviewGroups,readConflicts,type ReviewGroup} from '@/lib/documentReview';
import type {PlanStep} from '@/lib/studentPlan';

import {depthInstructions,depthResults} from '@/lib/depthReview';
import {EvidenceReview} from './EvidenceReview';
import {collectionInstructions} from '@/lib/collectionPlan';
type Result=(ReturnType<typeof readConflicts>|ReturnType<typeof depthResults>)&{provider:string};
export function DocumentReview({steps,openStep,disabled,depth=false,collection=false}:{steps:PlanStep[];openStep:(step:PlanStep)=>void;disabled:boolean;depth?:boolean;collection?:boolean}){
  const {groups,skipped}=useMemo(()=>reviewGroups(steps,collection?collectionInstructions:depth?depthInstructions:undefined,collection),[steps,depth,collection]);
  const tools=steps.find(s=>s.section==='appendices'&&s.component==='tools');
  const [results,setResults]=useState<Record<number,{prompt:string;result?:Result;error?:string}>>({});
  const [loading,setLoading]=useState<number>();
  const [wait,setWait]=useState(0);
  useEffect(()=>{
    if(!wait)return;
    const timer=setTimeout(()=>setWait(wait-1),1000);
    return ()=>clearTimeout(timer);
  },[wait]);
  const lock=useRef(false);
  async function run(group:ReviewGroup,i:number){
    if(lock.current||disabled||wait)return;
    lock.current=true;
    setLoading(i);
    setResults(prev=>({...prev,[i]:{prompt:group.prompt}}));
    const {prompt}=group;
    try{
      const response=managedWriting?await studentWriting(prompt):{text:await generateWriting(prompt),provider:'Writing provider'};
      const parsed=depth||collection?depthResults(group,response.text||'',collection):readConflicts(group,response.text||'');
      const result={...parsed,provider:response.provider||'Writing provider'};
      setResults(prev=>({...prev,[i]:{prompt,result}}));
    }catch(e){
      const error=e instanceof SyntaxError?'Comparison was not readable. No changes made.':e instanceof Error?e.message:'Comparison unavailable.';
      setResults(prev=>({...prev,[i]:{prompt,error}}));
    }finally{if(managedWriting)setWait(10);lock.current=false;setLoading(undefined)}
  }
  if(!groups.length&&!skipped.length)return null;
  return <details className="border-b pb-2 text-sm">
    <summary className="cursor-pointer py-3 font-semibold">{collection?'Questionnaire & collection readiness':depth?'Academic depth & evidence':'Compare proposal sections with AI'}</summary>
    {collection&&<>
      <p>Confirm the pilot, permissions and consent process with your supervisor before collection. This review does not authorise fieldwork.</p>
      {tools&&<button type="button" className="min-h-11 text-primary underline" disabled={disabled} onClick={()=>openStep(tools)}>Open Appendix 1 and build questionnaire</button>}
    </>}
    {depth&&<><EvidenceReview steps={steps} openStep={openStep} disabled={disabled}/>
      <h3 className="mt-4 font-semibold">Academic review with AI</h3>
      <p>Questions about synthesis, research gaps, scope and methods. The provider cannot read the original publications.</p></>}
    <p>One request sends the listed sections to the writing provider. Remove personal details first. Check preliminary pages, consent, letters and maps separately. Each group is reviewed on its own; your writing stays unchanged.</p>
    {skipped.length>0&&<p className="mt-2 text-amber-800">Too long for comparison: {skipped.map(s=>s.label).join(', ')}. Review separately.</p>}
    {groups.map((g,i)=>{
      const entry=results[i]?.prompt===g.prompt?results[i]:undefined;
      const result=entry?.result;
      return <div key={i} className="space-y-2 border-t py-3 [overflow-wrap:anywhere]">
        <details><summary className="cursor-pointer py-2">Group {i+1} · {g.steps.length} sections</summary>
          <p>{g.steps.map(s=>s.label).join(' · ')}</p></details>
        {!result&&<Button type="button" variant="outline" disabled={disabled||loading!==undefined||wait>0} onClick={()=>run(g,i)}>{loading===i?'Reviewing...':wait?'Ready in '+wait+'s':(collection?'Check collection group ':depth?'Review depth group ':'Compare group ')+(i+1)}</Button>}
        {entry?.error&&<p role="alert">{entry.error}</p>}
        {result&&<div role="status">
          <p>{result.provider}: {result.findings.length} to review. {result.rejected>0&&('Excluded by evidence checks: '+result.rejected+'. ' )}This is not academic clearance.</p>
          {result.findings.map((f,j)=>'step' in f?<div className="mt-3 border-l-2 border-primary pl-3" key={j}>
            <button type="button" className="min-h-11 text-left text-primary underline" disabled={disabled} onClick={()=>openStep(f.step)}>{f.step.label} · {f.focus}</button>
            <blockquote className="mb-2 text-muted-foreground">{f.quote}</blockquote>
            <strong>{f.question}</strong>
          </div>:<div className="mt-3 border-l-2 border-primary pl-3" key={j}>
            <strong>{f.reason}</strong>
            {[f.left,f.right].map((s,n)=><div key={n}>
              <button type="button" className="min-h-11 text-left text-primary underline" disabled={disabled} onClick={()=>openStep(s)}>{s.label}</button>
              <blockquote>{n?f.other:f.quote}</blockquote>
            </div>)}
          </div>)}
        </div>}
      </div>;
    })}
  </details>;
}
