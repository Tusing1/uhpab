import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {studentWriting} from '@/lib/studentWriting';
import {comparisonChoices,draftPassages,draftRequest} from '@/lib/objectiveWriting';
import type {SynthesisPreview} from '@/lib/researchSynthesis';
import {isSimulatedResponseData} from '@/lib/responseAnalysis';

type Props={items:SynthesisPreview[];chapters:Record<string,any>;disabled:boolean;append:(text:string)=>void};
export function ObjectiveWriting({items,chapters,disabled,append}:Props){
  const [selected,select]=useState<string[]>([]);
  const [sources,setSources]=useState<Record<number,string>>({});
  const required=isSimulatedResponseData(chapters);
  const [requested,simulate]=useState(false);
  const simulation=required||requested;
  const [busy,setBusy]=useState(false);
  const [notice,tell]=useState('');
  const [draft,setDraft]=useState<ReturnType<typeof draftPassages>>([]);
  const subset=items.filter(p=>selected.includes(p.code));
  const discussion=items[0].stage==='discussionOfFindings';
  const choices=discussion?comparisonChoices(chapters):[];
  const objectives=[...new Set(subset.map(p=>p.number))];
  function reset(){setDraft([]);tell('')}
  async function run(){
    reset();setBusy(true);
    try{
      const response=await studentWriting(draftRequest(subset,sources,simulation));
      setDraft(draftPassages(subset,sources,simulation,response.text||''));
      tell(response.provider+' draft. Check meaning and evidence before adding.');
    }catch(e){tell(e instanceof SyntaxError?'The response was incomplete. No draft added.':e instanceof Error?e.message:'Draft unavailable.')}
    finally{setBusy(false)}
  }
  return <details className="py-3">
    <summary className="cursor-pointer font-semibold text-primary">Draft selected measures with AI</summary>
    <fieldset className="space-y-3 py-3" disabled={disabled||busy}>
      <p>Only the selected objectives, question wording, summaries and chosen comparisons go to the writing service. No response records are sent.</p>
      {items.map(p=><label key={p.code} className="flex min-h-11 items-start gap-2">
        <input type="checkbox" className="mt-1" checked={selected.includes(p.code)} onChange={e=>{reset();select(e.target.checked?[...selected,p.code]:selected.filter(c=>c!==p.code))}}/>
        <span>{p.code} · {p.finding.measure}</span>
      </label>)}
      {discussion&&objectives.map(n=>{
        const choice=choices.find(c=>c.sentence===sources[n]);
        return <div key={n}>
          <label>Objective {n}: checked Chapter Two statement
            <select className="block min-h-11 w-full rounded border bg-background" value={sources[n]||''} onChange={e=>{reset();setSources({...sources,[n]:e.target.value})}}>
              <option value="">Choose a comparison</option>
              {choices.map((c,i)=><option key={i} value={c.sentence}>{c.sentence}</option>)}
            </select>
          </label>
          {!choices.length&&<p>No single-source sentence matched a unique readable reference. Review Chapter Two and your bibliography.</p>}
          {choice&&<><p>{choice.sentence}</p><p className="text-muted-foreground">{choice.reference}</p><p>Confirm the original source and relevance. Author and year matching alone cannot verify a claim.</p></>}
        </div>;
      })}
      <label className="flex gap-2"><input type="checkbox" checked={simulation} disabled={required} onChange={e=>{reset();simulate(e.target.checked)}}/>These are simulated responses</label>
      <Button type="button" disabled={!subset.length||busy||discussion&&objectives.some(n=>!sources[n])} onClick={run}>{busy?'Drafting...':'Prepare draft'}</Button>
      <p role="status">{notice}</p>
      {!!draft.length&&<>
        {draft.map(d=><p key={d.code} className="whitespace-pre-line">{d.text}</p>)}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={()=>{append(draft.map(d=>d.text).join('\n'));reset()}}>Add to draft</Button>
          <Button type="button" variant="outline" onClick={reset}>Discard</Button>
        </div>
      </>}
    </fieldset>
  </details>;
}
