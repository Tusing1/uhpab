import {useState} from 'react';
import {ArrowRight,ClipboardCheck} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {plannedMethods,reviseMethod,reviewedRecordCount} from '@/lib/reportTransition';

export default function MethodReview({title,chapters,save,disabled}:{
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
  const simulated=/simulated data/i.test(title);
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
  if(!groups.length&&!notice&&!active)return null;
  return <details className="border-b pb-3">
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><ClipboardCheck size={17}/>Plan to report
      <span className="ml-auto text-xs text-muted-foreground">{groups.length} sections to check</span>
    </summary>
    <p className="mb-3 text-sm text-muted-foreground">{count?count+' reviewed records. ':''}{simulated?'Simulation only. Keep procedures labelled as planned.':'Use field notes for completed work. Invitations, responses and valid answers are separate counts.'}</p>
    {item&&active?<div className="space-y-3">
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
    </div>:<div className="grid gap-x-6 sm:grid-cols-2">{groups.map(group=>
      <div key={group.key} className="min-w-0 border-t">
        {group.items.length?group.items.map((row,i)=><button key={row.index} type="button" disabled={disabled}
          className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-primary hover:underline"
          onClick={()=>{select({group,index:row.index,basis});change(row.suggestion);record('');confirm(false);status('')}}>
          {group.label}{group.items.length>1?' · '+(i+1):''}<ArrowRight size={15}/></button>):
          <p className="py-3">{group.label} · Review formatting in the editor</p>}
      </div>)}</div>}
    {notice&&<p role="status" className="mt-2">{notice}</p>}
  </details>
}
