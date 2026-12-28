import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,BookOpen,FileText,Upload} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useProjects} from '@/contexts/ProjectContext';
import {useAuth} from '@/contexts/AuthContext';
import {studentWriting,WritingCooldown,writingNotice} from '@/lib/studentWriting';
import {getKeyOwner} from '@/lib/aiKeys';
import {readAnnualStudy,writingTasks,taskPrompt,readAnswers,type AnnualInput,type Answers} from '@/lib/annualStudy';
import {annualManuscripts} from '@/lib/annualManuscript';

const fields={
  title:'Research title',setting:'Geographical area',population:'Shared denominator population',
  first:'First measure in words',second:'Second measure in words',
  source:'Dataset reference (APA with HTTPS link)',location:'Release, pages and row labels',
  series:'Year and two percentage columns (CSV, including header)',dedication:'Dedication (optional)'
};
const empty={title:'',setting:'',population:'',first:'',second:'',source:'',location:'',series:'',dedication:'',acronyms:[],studies:[]};
const style='mt-1 block w-full min-w-0 rounded-md border border-input bg-background p-3 text-base font-normal';
const delay=(time:number)=>new Promise(resolve=>setTimeout(resolve,time));

export default function AnnualDrafts({title,back}:{title:string;back:()=>void}){
  const {user}=useAuth();
  const {saveAnnualPair}=useProjects();
  const [input,setInput]=useState<AnnualInput>({...empty,title});
  const [approved,approve]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,show]=useState('');
  const [error,warn]=useState('');
  const [saved,done]=useState<string[]>([]);
  const [count,progress]=useState(0);
  const stop=useRef(false),lock=useRef(false);
  const run=useRef<{id:string;owner:string;parts:Answers[];providers:string[];requests:number;last:number}>();
  useEffect(()=>()=>{
    stop.current=true;
  },[]);
  useEffect(()=>{
    if(!busy)return;
    const prevent=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener('beforeunload',prevent);
    return ()=>window.removeEventListener('beforeunload',prevent);
  },[busy]);
  function change(data:AnnualInput){
    if(lock.current)return;
    run.current=undefined;setInput(data);approve(false);progress(0);show('');warn('');
  }
  async function start(){
    if(lock.current||!approved||!user?.id)return;
    lock.current=true;stop.current=false;setBusy(true);warn('');
    try{
      const s=readAnnualStudy(input);
      const tasks=writingTasks(s);
      const current=run.current??={id:crypto.randomUUID(),owner:user.id,parts:[],providers:[],requests:0,last:0};
      const check=()=>{
        if(current.owner!==getKeyOwner())throw Error('Account changed. Reopen this page.');
        if(stop.current)throw Error('Stopped. Stay on this page to resume.');
      };
      check();
      if(current.parts.length<tasks.length){
        show('Checking writing allowance...');
        const usage=await studentWriting();
        if(usage.remaining<tasks.length-current.parts.length)throw Error(writingNotice(usage));
        if(usage.primary!=='DeepSeek')throw Error('DeepSeek is not available for this run.');
      }
      for(const task of tasks.slice(current.parts.length)){
        let answers:Answers={},errors:Answers={};
        for(let pass=0;pass<2;pass++){
          check();
          show((pass?'Correcting: ':'Drafting: ')+task.label);
          await delay(Math.max(0,current.last+10500-Date.now()));
          check();
          const prompt=taskPrompt(task,errors);
          const call=async()=>{
            if(current.requests>=14)throw Error('Request limit reached for this run.');
            current.last=Date.now();
            current.requests++;
            const reply=await studentWriting(prompt);
            if(reply.provider!=='DeepSeek')throw Error('The service used a fallback. Only DeepSeek drafts are accepted for this run.');
            return reply.text!;
          };
          let raw:string;
          try{raw=await call()}catch(e){
            if(!(e instanceof WritingCooldown))throw e;
            await delay(11000);check();raw=await call();
          }
          ({answers,errors}=readAnswers(task,raw,answers));
          if(!Object.keys(errors).length)break;
        }
        if(Object.keys(errors).length)throw Error(task.label+': '+Object.keys(errors).join(', ')+'. '+Object.values(errors)[0]);
        current.parts.push(answers);current.providers.push('DeepSeek');
        progress(current.parts.length);
      }
      check();
      show('Checking export readiness and saving both drafts...');
      const drafts=annualManuscripts(s,current.parts,current.providers);
      const pair=await saveAnnualPair(drafts,current.id,current.owner);
      done(pair.map(p=>p.id));show('Both drafts saved. DeepSeek: '+current.requests+' completed requests.');
    }catch(e){warn(e instanceof Error?e.message:'Unable to complete the drafts.');show('');}
    finally{setBusy(false);lock.current=false}
  }
  return <section className="mx-auto max-w-4xl space-y-5 [overflow-wrap:anywhere]">
    <Button variant="ghost" disabled={busy} onClick={back}><ArrowLeft size={16}/> Project setup</Button>
    <h1 className="text-2xl font-semibold">Proposal and report from annual data</h1>
    {saved.length===0&&<>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <label className="block font-medium"><span className="flex items-center gap-2"><Upload size={16}/> Import published study inputs (.json)</span>
          <input type="file" accept=".json" className={style} onChange={async e=>{
            const file=e.target.files?.[0];if(!file)return;
            try{
              if(file.size>130000)throw Error('Choose a study file under 130 KB.');
              change(readAnnualStudy(JSON.parse(await file.text())).data);
            }catch(err){warn(err instanceof Error?err.message:'Check the file format.');approve(false)}
          }}/>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries(fields).map(([key,label])=><label key={key} className={'min-w-0 text-sm font-medium '+(['title','series','source','location','dedication'].includes(key)?'sm:col-span-2':'')}>
            {label}<textarea rows={key==='series'?5:2} className={style} value={input[key as keyof typeof fields]||''} onChange={e=>change({...input,[key]:e.target.value})}/>
          </label>)}
        </div>
        <label className="block text-sm font-medium">Abbreviations (one per line, term: meaning)
          <textarea className={style} value={input.acronyms?.join('\n')} onChange={e=>change({...input,acronyms:e.target.value.split('\n')})}/>
        </label>
        <details>
          <summary className="cursor-pointer py-3 font-semibold">Supporting evidence ({input.studies.length} of 19–27 studies)</summary>
          {input.studies.map((v,i)=>{
            const edit=(fields:Partial<typeof v>)=>change({...input,studies:input.studies.map((item,j)=>j===i?{...v,...fields}:item)});
            return <div key={i} className="space-y-2 border-t py-3 text-sm">
              <label>Study {i+1} · Objective<select className={style} value={v.objective} onChange={e=>edit({objective:Number(e.target.value)})}>
                {['First measure','Second measure','Gap'].map((label,j)=><option key={j} value={j+1}>{label}</option>)}
              </select></label>
              <label className="block">APA reference and HTTPS link<textarea className={style} value={v.reference} onChange={e=>edit({reference:e.target.value})}/></label>
              <label className="block">Finding in your own words<textarea className={style} value={v.note} onChange={e=>edit({note:e.target.value})}/></label>
              <Button variant="ghost" onClick={()=>change({...input,studies:input.studies.filter((_,j)=>i!==j)})}>Remove study</Button>
            </div>;
          })}
          <Button variant="outline" disabled={input.studies.length>=27} onClick={()=>change({...input,studies:[...input.studies,{reference:'',note:'',objective:1}]})}>Add study</Button>
        </details>
        <Button variant="outline" onClick={()=>{
          const url=URL.createObjectURL(new Blob([JSON.stringify(input,null,2)],{type:'application/json'}));
          const a=document.createElement('a');a.href=url;a.download='annual-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
        }}>Download study inputs</Button>
        <label className="flex items-start gap-3 text-sm leading-6"><input className="mt-1 size-5 shrink-0" type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>
          These are public records with the same denominator population. Send the topic, figures and evidence notes to the writing service and save two new drafts. DeepSeek is primary; the service may attempt Gemini fallback. Up to 14 requests.</label>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!approved||busy} onClick={start}>{count===7?'Retry save':count?'Resume drafts':'Draft proposal and report'}</Button>
        {busy&&count<7&&<Button variant="outline" onClick={()=>{stop.current=true;show('Stopping after the current request...')}}>Stop</Button>}
      </div>
    </>}
    {(busy||count>0)&&<div className="space-y-2"><progress aria-label="Drafting progress" value={count} max={7} className="w-full accent-primary"/><p>{count} of 7 writing stages complete</p></div>}
    <p role="status">{status}</p>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {!!saved.length&&<div className="flex flex-wrap gap-3">
      <Button asChild><Link to={'/projects/'+saved[0]}><FileText size={16}/>Open proposal</Link></Button>
      <Button asChild><Link to={'/projects/'+saved[1]}><BookOpen size={16}/>Open report</Link></Button>
    </div>}
  </section>;
}
