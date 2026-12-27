import {useState} from 'react';
import {ArrowRight,ClipboardCheck} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {applyRevisions,plannedMethods,reviseMethod,reviewedRecordCount} from '@/lib/reportTransition';
import {currentAnalysis,isSimulatedResponseData} from '@/lib/responseAnalysis';
import {measureChoices,reportRevisions,type Measures,type Revision} from '@/lib/reportAlignment';

export default function MethodReview({title,chapters,save,disabled,onNavigate}:{
  onNavigate?:(section:string,key:string)=>void;
  title:string;chapters:Record<string,any>;disabled:boolean;
  save:(draft:ReturnType<typeof reviseMethod>&{title:string})=>Promise<void>
}){
  const groups=plannedMethods(chapters);
  const count=reviewedRecordCount(chapters);
  const [active,select]=useState<{group:typeof groups[number];index:number;basis:string}|null>(null);
  const [text,change]=useState('');
  const [actual,record]=useState('');
  const [confirmed,confirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,status]=useState('');
  const basis=JSON.stringify([title,chapters]);
  const simulated=isSimulatedResponseData(chapters,title);
  const options=measureChoices(currentAnalysis(chapters));
  const [measures,choose]=useState<Measures>({});
  const [preview,review]=useState<{basis:string;changes:Revision[];excluded:Set<string>}|null>(null);
  const keyOf=(row:Revision)=>row.section+'.'+row.key;
  const included=preview?.changes.filter(row=>!preview.excluded.has(keyOf(row)))??[];
  function previewChanges(){
    const changes=reportRevisions(chapters,title,measures);
    confirm(false);
    if(!changes.length){status('No matching generated text to revise. Check custom paragraphs in the editor.');return;}
    status('');
    review({basis,changes,excluded:new Set()});
  }
  async function saveChanges(){
    if(!preview||preview.basis!==basis||!confirmed||!included.length||disabled||busy)return;
    setBusy(true);
    try{
      const changes=included.map(({section,key,body})=>({section,key,body}));
      await save({title,...applyRevisions(chapters,changes)});
      status('Saved '+changes.length+' sections. Open a changed section and choose Preview previous version to check or restore its earlier wording.');
      review(null);confirm(false);choose({});
    }catch(e){status(e instanceof Error?e.message:'Unable to save changes.')}
    finally{setBusy(false)}
  }
  const item=active?.group.items.find(i=>i.index===active.index);
  async function apply(){
    if(!active||!confirmed||active.basis!==basis||disabled||busy)return;
    setBusy(true);
    try{
      await save({title,...reviseMethod(chapters,active.group,active.index,text,simulated?'':actual)});
      status('Saved '+active.group.label.toLowerCase()+'. Review the updated section before export.');
      select(null);
    }catch(e){status(e instanceof Error?e.message:'Unable to save the paragraph.')}
    finally{setBusy(false)}
  }
  if(!groups.length&&!notice&&!active&&!preview&&!options.length&&!simulated)return null;
  return <details className="border-b pb-3">
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><ClipboardCheck size={17}/>Plan to report
      <span className="ml-auto text-xs text-muted-foreground">{groups.length} sections to check</span>
    </summary>
    <p className="mb-3 text-sm text-muted-foreground">{count?count+' reviewed records. ':''}{simulated?'Simulation only. Keep procedures labelled as planned.':'Use field notes for completed work. Invitations, responses and valid answers are separate counts.'}</p>
    {preview?<div className="space-y-3 [overflow-wrap:anywhere]">
      <p>Only selected sections will change. Custom results, tables and references stay in place. Check that the abstract, findings and discussion use the same measure.</p>
      <div className="max-h-[55vh] overflow-y-auto rounded-md border" tabIndex={0} role="region" aria-label="Report wording comparisons">
        {preview.changes.map(row=><div className="border-b p-3 last:border-0" key={keyOf(row)}>
          <label className="flex min-h-10 items-center gap-2 font-semibold"><input type="checkbox" disabled={busy}
            checked={!preview.excluded.has(keyOf(row))} onChange={e=>{
              const excluded=new Set(preview.excluded);
              if(e.target.checked)excluded.delete(keyOf(row));else excluded.add(keyOf(row));
              review({...preview,excluded});confirm(false);
            }}/>{row.label}</label>
          {row.edits.map((edit,i)=><div key={i} className="grid gap-3 py-2 leading-relaxed md:grid-cols-2">
            <div className="text-muted-foreground"><strong className="block">Before</strong>{edit.text}</div>
            <div><strong className="block text-primary">Proposed</strong>{edit.suggestion}</div>
          </div>)}
        </div>)}
      </div>
      {preview.basis!==basis?<p role="alert">This report changed. Cancel and preview the latest version.</p>:
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>confirm(e.target.checked)}/>
          I checked the selected wording and results against the study plan. Planned procedures are not evidence of fieldwork.</label>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={disabled||busy||!confirmed||preview.basis!==basis||!included.length} onClick={saveChanges}>{busy?'Saving…':'Save '+included.length+' sections'}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>{review(null);confirm(false);status('')}}>Cancel</Button>
      </div>
    </div>:item&&active?<div className="space-y-3">
      <strong>{active.group.label}</strong>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div><p className="mb-1 font-medium">Original plan</p><p className="border-l-2 pl-3 leading-relaxed">{item.text}</p></div>
        <label className="font-medium">Report wording
          <textarea disabled={busy} className="mt-1 block w-full rounded-md border bg-background p-3 font-normal" rows={6} value={text}
            onChange={e=>{change(e.target.value);confirm(false)}}/>
        </label>
      </div>
      {!simulated&&<label className="block font-medium">What actually happened
        <textarea className="mt-1 block w-full rounded-md border bg-background p-3 font-normal" rows={3} maxLength={2000}
          disabled={busy} value={actual} placeholder="Verified procedure, dates or departures from the plan. Leave blank if unconfirmed."
          onChange={e=>{record(e.target.value);confirm(false)}}/>
      </label>}
      {active.basis!==basis?<p role="alert">This report changed. Cancel to review the latest version.</p>:
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>
          {simulated?'I have kept this as a plan, not claimed fieldwork.':'I checked this paragraph against the protocol and actual study records.'}</label>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={disabled||busy||!confirmed||active.basis!==basis} onClick={apply}>Save paragraph</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>{select(null);status('')}}>Cancel</Button>
      </div>
    </div>:<>
      {options.length>0&&<fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 font-medium">Response to report for each objective</legend>
        {options.map(({number,options,items})=><label className="min-w-0" key={number}>
          Objective {number} · {items.map(i=>i.code).join(', ')}
          <select className="mt-1 block min-h-11 w-full rounded-md border bg-background px-2" value={measures[number]||''}
            onChange={e=>choose({...measures,[number]:e.target.value})}>
            <option value="">Keep current summaries</option>
            {options.map(value=><option key={value}>{value}</option>)}
          </select>
        </label>)}
      </fieldset>}
      <Button type="button" className="my-3" disabled={disabled||busy} onClick={previewChanges}>Preview report changes</Button>
      <div className="grid gap-x-6 sm:grid-cols-2">{groups.map(group=>
      <div key={group.section+'.'+group.key} className="min-w-0 border-t">
        {group.items.some(row=>row.editable)?group.items.filter(row=>row.editable).map((row,i)=><button key={row.index} type="button" disabled={disabled}
          className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-primary hover:underline"
          onClick={()=>{select({group,index:row.index,basis});change(row.suggestion);record('');confirm(false);status('')}}>
          {group.label}{group.items.length>1?' · '+(i+1):''}<ArrowRight size={15}/></button>):
          <button type="button" disabled={disabled||!onNavigate} className="py-3 text-left text-primary" onClick={()=>onNavigate?.(group.section,group.key)}>{group.label} · Open in editor</button>}
      </div>)}</div></>}
    {notice&&<p role="status" className="mt-2">{notice}</p>}
  </details>
}
