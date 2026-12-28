import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {getKeyOwner} from '@/lib/aiKeys';
import {studentWriting,WritingCooldown} from '@/lib/studentWriting';
import {loadRun,runKey,saveRun} from '@/lib/runRecovery';
import {newRun,runBinding,validateRun,writeStages,type Run} from '@/lib/writingRun';
import type {WritingTask} from '@/lib/annualStudy';

export function useManuscriptRun(owner:string,route:string,status:(s:string)=>void,progress:(n:number)=>void){
  const [available,setAvailable]=useState(true);
  const [copy,setCopy]=useState(()=>{
    try{return loadRun(sessionStorage,owner,route)}catch{return undefined}
  });
  const [retain,setRetain]=useState(Boolean(copy));
  const [usage,setUsage]=useState('');
  const [offline,setOffline]=useState(!navigator.onLine);
  const [uncertain,setUncertain]=useState(false);
  const current=useRef<Run>();
  const stop=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    const changed=()=>setOffline(!navigator.onLine);
    window.addEventListener('online',changed);
    window.addEventListener('offline',changed);
    return ()=>{mounted.current=false;stop.current=true;window.removeEventListener('online',changed);window.removeEventListener('offline',changed)};
  },[]);
  function remove(){
    try{sessionStorage.removeItem(runKey(owner,route))}catch{setAvailable(false)}
    setCopy(undefined);
  }
  function reset(){
    if(current.current)remove();
    current.current=undefined;setUncertain(false);progress(0);setUsage('');
  }
  function check(){
    if(!mounted.current||stop.current)throw Error('Stopped. Completed stages are ready to resume.');
    if(!owner||owner!==getKeyOwner())throw Error('Account changed. Reopen the study.');
    if(!navigator.onLine)throw Error('Offline. Reconnect and resume when ready.');
  }
  async function generate(plan:unknown,tasks:WritingTask[],revision=''){
    if(copy)throw Error('Resume or dismiss the earlier draft first.');
    const binding=await runBinding(plan,tasks,revision);
    check();
    const run=current.current??=newRun(owner,binding);
    validateRun(run,owner,binding,tasks);
    function checkpoint(){
      if(!mounted.current||getKeyOwner()!==owner)return;
      progress(run.parts.length);
      setUsage(run.requests+' of '+tasks.length*2+' draft attempts used');
      if(retain){
        try{saveRun(sessionStorage,route,run,plan)}
        catch{setAvailable(false)}
      }
    }
    const execute=async()=>{
      try{
        await writeStages({run,tasks,check,checkpoint,status,send:studentWriting,cooldown:e=>e instanceof WritingCooldown});
        check();
        return run;
      }finally{setUncertain(run.pending)}
    };
    if(!navigator.locks)return execute();
    return navigator.locks.request('uhpab:writing:'+owner,{ifAvailable:true},lock=>{
      if(!lock)throw Error('Another tab is drafting. Wait for it to finish before resuming.');
      return execute();
    });
  }
  function restore(acceptPlan?:(value:unknown)=>void){
    if(!copy)return;
    const stored=loadRun(sessionStorage,owner,route);
    if(!stored||stored.run.id!==copy.run.id||getKeyOwner()!==owner)throw Error('Recovery expired.');
    acceptPlan?.(stored.plan);
    current.current=stored.run;
    progress(stored.run.parts.length);
    setUncertain(stored.run.pending);
    setUsage(stored.run.requests+' draft attempts used');
    setCopy(undefined);
    status('Progress restored. Check your inputs and confirm before continuing.');
  }
  const recovery=(onRestore:()=>void)=><div className="space-y-2 text-sm leading-6">
    {copy?<div className="space-y-2 border-l-2 border-primary pl-3">
      <p>Interrupted draft in this tab: {copy.run.parts.length} stages completed. {route.startsWith('report:')?'Reattach the same responses and check the results.':'Restoring replaces the current form.'}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onRestore}>Restore progress</Button>
        <Button variant="ghost" onClick={remove}>Discard tab copy</Button>
      </div>
    </div>:<label className="flex items-start gap-2">
      <input type="checkbox" className="mt-1 size-5 shrink-0" checked={retain} onChange={e=>{setRetain(e.target.checked);if(!e.target.checked)remove()}}/>
      <span>Keep {route.startsWith('report:')?'completed writing':'study inputs and completed writing'} in this tab for recovery for up to 12 hours. Avoid shared devices.</span>
    </label>}
    {!available&&<p role="alert">Tab recovery unavailable. Keep this page open until saved.</p>}
    {offline&&<p role="status">Offline. Reconnect to draft or save.</p>}
    {usage&&<p>{usage}</p>}
    {uncertain&&<p role="alert">A request was not confirmed. It may have used credit. Continuing requests the unfinished stage again.</p>}
  </div>;
  return {generate,reset,restore,remove,recovery,blocked:!!copy||offline,stop,
    active:()=>!!current.current,run:()=>current.current};
}
