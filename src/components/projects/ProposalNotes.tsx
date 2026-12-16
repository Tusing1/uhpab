import {managedWriting} from '@/lib/studentWriting';
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {generateWriting,hasPersonalDeepSeek} from '@/lib/personalWritingProvider';
import {proposalGroups,notesPrompt,readNotesDraft,draftWarnings} from '@/lib/proposalNotes';
import {generateResearchResponse} from '@/integrations/gemini';
import type {StudentPlan} from '@/lib/studentPlan';

export function ProposalNotes({title,plan,refs,sources,disabled,apply,busy}:{
  title:string;plan:StudentPlan;refs:string;sources:unknown;disabled:boolean;
  apply:(section:string,items:{id:string;html:string}[])=>void;busy:(state:boolean)=>void;
}){
  const [index,select]=useState(0),[notes,setNotes]=useState(''),[error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [lite,setLite]=useState(false);
  const [preview,setPreview]=useState<{items:ReturnType<typeof readNotesDraft>;context:string}>();
  const group=proposalGroups[index];
  const snapshot=JSON.stringify([title,refs,sources,plan.steps.map(s=>s.text)]);
  const ready=preview?.context===snapshot;
  const step=(id:string)=>plan.steps.find(s=>s.section===group.section&&s.component===id);
  const available=preview?.items.filter(x=>step(x.id)?.status==='Empty')||[];
  const generate=async()=>{
    if(loading||disabled||preview)return;
    setLoading(true);busy(true);setError('');
    try{
      const prompt=notesPrompt(group,title,notes);
      const raw=lite && !managedWriting && !hasPersonalDeepSeek()
        ? (await generateResearchResponse(prompt,[],{model:'gemini-3.1-flash-lite'})).text
        : await generateWriting(prompt);
      setPreview({items:readNotesDraft(group,raw,refs,sources),context:snapshot});
    }catch(e){
      setError(e instanceof SyntaxError?'The response was incomplete. No draft inserted.':e instanceof Error?e.message:'Draft unavailable.');
    }finally{setLoading(false);busy(false)}
  };
  return <details className="min-w-0 text-sm">
    <summary className="cursor-pointer font-medium text-primary">Draft from study notes</summary>
    <div className="my-3 max-w-3xl space-y-3">
      <label className="block">Proposal sections
        <select className="mt-1 block w-full rounded border p-2" disabled={loading||!!preview} value={index} onChange={e=>{select(Number(e.target.value));setError('')}}>
          {proposalGroups.map((g,i)=><option key={g.label} value={i}>{g.label}</option>)}
        </select>
      </label>
      <label className="block">Objectives, study decisions and evidence with author and year
        <textarea className="mt-1 block min-h-40 w-full rounded border p-3" maxLength={16000} disabled={!!preview||loading} value={notes} onChange={e=>setNotes(e.target.value)}/>
      </label>
      <p>Only the title and these notes go to {managedWriting?'DeepSeek or Gemini':hasPersonalDeepSeek()?'DeepSeek':'Gemini'}. Exclude personal details. Save references first. Notes and previews are temporary.</p>
      {!managedWriting && !hasPersonalDeepSeek() && <label className="block">Gemini model
        <select className="ml-2 max-w-full rounded border p-2" disabled={loading||!!preview} value={lite?'lite':'default'} onChange={e=>setLite(e.target.value==='lite')}>
          <option value="default">Default</option><option value="lite">3.1 Flash-Lite</option>
        </select>
      </label>}
      {!preview && <Button disabled={disabled||loading||!notes.trim()||!Object.keys(group.fields).some(id=>step(id)?.status==='Empty')} onClick={generate}>{loading?'Preparing draft...':'Generate section preview'}</Button>}
      {loading && <p role="status">Waiting for the writing service. Keep this page open. No request will be retried automatically.</p>}
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      {preview&&<>
        {!ready&&<p role="alert">Your manuscript has changed. Discard this preview before continuing.</p>}
        <p>Check facts, citations and calculations. Existing writing is kept. Inserted sections still need saving and review.</p>
        {available.map(item=><div key={item.id}>
          {draftWarnings(notes,item.html).map(w=><p className="border-l-2 border-amber-500 pl-2" key={w}>{w}</p>)}
          <details><summary className="cursor-pointer py-2 font-medium">{step(item.id)?.label} · {item.html.replace(/<[^>]*>/g,' ').trim().split(/\s+/).length} words</summary>
          <div className="prose max-h-80 overflow-auto" dangerouslySetInnerHTML={{__html:item.html}}/></details></div>)}
        <div className="flex flex-wrap gap-2"><Button disabled={!ready||disabled||!available.length} onClick={()=>{apply(group.section,available);setPreview(undefined)}}>Insert into {available.length} empty sections</Button>
        <Button variant="outline" onClick={()=>setPreview(undefined)}>Discard preview</Button></div>
      </>}
    </div>
  </details>
}
