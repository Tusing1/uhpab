import MethodReview from './MethodReview';
import {useState} from 'react';
import {BookOpenCheck, ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {comparisonChoices} from '@/lib/objectiveWriting';
import {reviewObjectives} from '@/lib/literatureNotes';
import {assembleReport,reportPrerequisites,reportRequest,fields,readReportText,needsReportWriting,type ReportText} from '@/lib/fullReport';
import {paragraphs} from '@/lib/researchSynthesis';
import {studentWriting} from '@/lib/studentWriting';

type Draft=ReturnType<typeof assembleReport>;
type Props={title:string;chapters:Record<string,any>;disabled:boolean;save:(draft:Draft)=>Promise<void>};
export default function FullReport(props:Props){
  const [open,toggle]=useState(false);
  return <details className="group/report rounded-lg border bg-card px-4 text-sm" onToggle={e=>{if(e.currentTarget.open)toggle(true)}}>
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-primary"><BookOpenCheck size={18}/>Draft full report<ChevronDown className="ml-auto" size={16}/></summary>
    {open&&<><MethodReview {...props}/><Builder {...props}/></>}
  </details>
}
function Builder({title,chapters,disabled,save}:Props){
  const [mode,setMode]=useState(/simulated data/i.test(title)?'simulation':'');
  const [methods,setMethods]=useState('');
  const [selected,choose]=useState<string[]>([]);
  const [approved,confirm]=useState('');
  const [preview,setPreview]=useState<{draft:Draft;basis:string;provider:string}|null>(null);
  const [edit,setEdit]=useState<{text:ReportText;basis:string;provider:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,status]=useState('');
  const missing=reportPrerequisites(chapters);
  const sources=comparisonChoices(chapters), objectives=reviewObjectives(chapters);
  const basis=JSON.stringify([title,chapters,mode,selected,methods]);
  const needsMethods=mode==='actual'&&!paragraphs(chapters.preliminaryPages?.abstract).length;
  const ready=!!mode&&(!needsMethods||methods.trim().length>=15)&&objectives.every((_,i)=>sources.some(x=>x.sentence===selected[i]));
  function validate(input:NonNullable<typeof edit>){
    try{
      const draft=assembleReport(title,chapters,mode==='simulation',selected,JSON.stringify(input.text),methods);
      setPreview({...input,draft});
      status(draft.changes.length?'':'All sections already contain text.');
    }catch(e){status((e instanceof Error?e.message:'Review the wording.')+' Nothing saved.')}
  }
  async function run(){
    setBusy(true);status('Preparing the report from reviewed results...');
    try{
      const response=await studentWriting(reportRequest(title,chapters,mode==='simulation',selected));
      const input={text:readReportText(response.text!,objectives.length),basis,provider:response.provider||'Writing service'};
      setEdit(input);
      validate(input);
    }catch(e){status((e instanceof Error?e.message:'Draft failed.')+' Nothing saved.')}
    finally{setBusy(false)}
  }
  return <section className="min-w-0 space-y-3 py-4 [overflow-wrap:anywhere]">
    <p>Fill empty sections only. Existing chapters, results, references and appendices stay in place. Check the methods against what actually happened before submission.</p>
    {missing.length?<p className="text-amber-900">Complete first: {missing.join(', ').replace(/([a-z])([A-Z])/g,'$1 $2')}</p>:!needsReportWriting(chapters)?
      <p role="status">The abstract and Chapter Five are filled. Review the saved sections, then open Title &amp; export for Word or PDF.</p>:<>
      <fieldset disabled={busy||!!edit} className="min-w-0 space-y-3">
        <label className="block font-medium">Response type
          <select className="mt-1 block min-h-11 w-full rounded border bg-background px-2" value={mode} onChange={e=>setMode(e.target.value)}>
            <option value="">Select response type</option><option value="simulation">Simulated data only</option>
            {!/simulated data/i.test(title)&&<option value="actual">Collected responses</option>}
          </select>
        </label>
        {needsMethods&&<label className="block">Verified methods for the abstract
          <textarea className="mt-1 block w-full rounded-md border bg-background p-3" rows={3} maxLength={400} value={methods}
            placeholder="Design, setting, actual sample and collection method" onChange={e=>setMethods(e.target.value)}/>
          <span className="text-xs text-muted-foreground">Added locally. Not sent to the writing provider.</span>
        </label>}
        {objectives.map((o,i)=><label key={i} className="block">Objective {i+1}: {o}
          <select aria-label={'Evidence for objective '+(i+1)} className="mt-1 block min-h-11 w-full max-w-full rounded border bg-background px-2" value={selected[i]||''}
            onChange={e=>{const next=[...selected];next[i]=e.target.value;choose(next)}}>
            <option value="">Choose Chapter Two evidence</option>
            {sources.map((s,j)=><option key={j} value={s.sentence}>{s.sentence}</option>)}
          </select>
          {selected[i]&&<span className="mt-1 block text-muted-foreground">{selected[i]}</span>}
        </label>)}
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" disabled={!ready} checked={approved===basis} onChange={e=>confirm(e.target.checked?basis:'')}/>I checked the evidence and agree to send the title, objectives, selected literature and anonymous item summaries to the writing provider. One request.</label>
      </fieldset>
      {edit&&!preview?<div className="space-y-3">
        <strong>{edit.provider} · Review wording</strong>
        <p role="alert">{basis!==edit.basis?'Project changed. Discard this draft.':message}</p>
        <label className="block">Aim<textarea className="block w-full rounded border p-2" rows={3} value={edit.text.aim} onChange={e=>setEdit({...edit,text:{...edit.text,aim:e.target.value}})}/></label>
        {edit.text.objectives.map((item,i)=>fields.map(k=><label className="block capitalize" key={i+k}>{k} {i+1}
          <textarea rows={k==='discussion'?5:3} className="block w-full rounded border p-2 normal-case" value={item[k]} onChange={e=>{
            const items=edit.text.objectives.slice();items[i]={...item,[k]:e.target.value};setEdit({...edit,text:{...edit.text,objectives:items}});
          }}/>
        </label>))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={disabled||basis!==edit.basis} onClick={()=>validate(edit)}>Check edits for free</Button>
          <Button type="button" variant="outline" onClick={()=>{setEdit(null);confirm('');status('')}}>Discard draft</Button>
        </div>
      </div>:!preview?<Button type="button" disabled={busy||disabled||approved!==basis||!ready} onClick={run}>Generate report preview</Button>:<>
        <strong className="block">{preview.provider} · {preview.draft.changes.length} new sections</strong>
        {preview.draft.changes.map(({section,key,body})=><details key={section+key} className="border-b py-2">
          <summary className="cursor-pointer capitalize">{section.replace(/([a-z])([A-Z0-9])/g,'$1 $2')} · {key.replace(/([a-z])([A-Z])/g,'$1 $2')}</summary>
          {paragraphs(body).map((p,i)=><p key={i} className="my-2">{p}</p>)}
        </details>)}
        {basis!==preview.basis&&<p role="alert">The project changed. Discard this preview and start again.</p>}
        <div className="flex flex-wrap gap-2"><Button type="button" disabled={disabled||busy||basis!==preview.basis||!preview.draft.changes.length} onClick={async()=>{
          setBusy(true);
          try{await save(preview.draft);setPreview(null);setEdit(null);confirm('');status('Report saved. Open Title & export for Word and PDF.')}
          catch(e){status(e instanceof Error?e.message:'Could not save. Keep the preview open.')}
          finally{setBusy(false)}
        }}>Save report draft</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>{setPreview(null);status('')}}>Edit wording</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>{setPreview(null);setEdit(null);status('');confirm('')}}>Discard preview</Button></div>
      </>}
      {disabled&&<p>Finish editing and save the current section first.</p>}
    </>}
    {(!edit||preview)&&<p role="status">{message}</p>}
  </section>
}
