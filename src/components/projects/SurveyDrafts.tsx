import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Download,Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useAuth} from '@/contexts/AuthContext';
import {useProjects} from '@/contexts/ProjectContext';
import {studentWriting,WritingCooldown,writingNotice} from '@/lib/studentWriting';
import {getKeyOwner} from '@/lib/aiKeys';
import {taskPrompt,readAnswers,type Answers} from '@/lib/annualStudy';
import {checkResponses,savedSurvey,surveyPlan,surveyTasks,type SurveyInput} from '@/lib/surveyStudy';
import {surveyProposal,surveyReport} from '@/lib/surveyManuscript';
import {csv} from '@/lib/studyData';
import type {Presentation} from '@/lib/responseAnalysis';
import type {Project} from '@/types';

const control='mt-1 block min-h-11 w-full min-w-0 rounded-md border border-input bg-background p-2.5 text-base font-normal';
const grid='grid gap-4 sm:grid-cols-2';
const empty=(title:string):SurveyInput=>({title,mode:'field',setting:'',period:'',population:'',source:'',location:'',
  eligibility:'',sampling:'',rationale:'',size:0,objectives:['',''],items:[],studies:[],costs:[],acronyms:[],dedication:''});
const message=(e:unknown)=>e instanceof Error?e.message:'Check the study information.';
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function download(name:string,text:string){
  const url=URL.createObjectURL(new Blob([text],{type:name.endsWith('.csv')?'text/csv':'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function Remove({name,onClick}:{name:string;onClick:()=>void}){
  return <Button variant="ghost" size="icon" aria-label={'Remove '+name} title={'Remove '+name} onClick={onClick}><Trash2 size={16}/></Button>;
}

function PlanForm({data:d,change}:{data:SurveyInput;change:(d:SurveyInput)=>void}){
  const patch=(v:Partial<SurveyInput>)=>change({...d,...v});
  const field=(key:'title'|'population'|'setting'|'period'|'rationale'|'sampling'|'eligibility'|'source'|'location'|'dedication',label:string)=>
    <label className="block">{label}<textarea className={control} value={d[key]} onChange={e=>patch({[key]:e.target.value})}/></label>;
  const objective=(n:number,select:(v:number)=>void)=><label>Objective<select className={control} value={n} onChange={e=>select(Number(e.target.value))}>{d.objectives.map((o,i)=><option key={i} value={i+1}>{i+1}. {o}</option>)}</select></label>;
  return <div className="space-y-5 text-sm font-medium">
    <label className="block">Study route<select value={d.mode} className={control} onChange={e=>patch({mode:e.target.value as SurveyInput['mode'],source:'',location:''})}>
      <option value="field">New field survey</option><option value="published">Published survey replay</option></select></label>
    {d.mode==='published'&&<div className={grid}>{field('source','Survey reference (APA and HTTPS link)')}{field('location','Supplement and source columns in questionnaire order')}</div>}
    {field('title','Research title')}
    <div className={grid}>
      {field('population','Population')}{field('setting','Setting')}{field('period','Study period')}
      <label>Target records<input type="number" min="1" max="5000" className={control} value={d.size||''} onChange={e=>patch({size:Number(e.target.value)})}/></label>
      {field('rationale','Sample size justification')}{field('sampling','Sampling procedure')}{field('eligibility','Inclusion and exclusion criteria')}
      <label>Abbreviations (one per line)<textarea className={control} value={d.acronyms.join('\n')} onChange={e=>patch({acronyms:e.target.value?e.target.value.split('\n'):[]})}/></label>
    </div>
    {field('dedication','Report dedication (optional)')}
    <h2 className="border-t pt-4 text-lg font-semibold">Objectives and questions</h2>
    {d.objectives.map((v,i)=><label className="block" key={i}>{i+1}. To describe
      <input className={control} placeholder="e.g. awareness of the multidose vial policy" value={v} onChange={e=>patch({objectives:d.objectives.map((o,j)=>i===j?e.target.value:o)})}/></label>)}
    {d.objectives.length===2?<Button variant="outline" onClick={()=>patch({objectives:[...d.objectives,'']})}><Plus size={16}/>Third objective</Button>:
      <Button variant="outline" disabled={d.items.some(x=>x.objective===3)||d.studies.some(x=>x.objective===3)} onClick={()=>patch({objectives:d.objectives.slice(0,2)})}>Remove third objective</Button>}
    {d.items.map((item,i)=>{
      const edit=(v:Partial<typeof item>)=>patch({items:d.items.map((x,j)=>i===j?{...x,...v}:x)});
      return <div key={i} className="space-y-2 border-t pt-3">
        <div className="flex items-end gap-2"><label className="min-w-0 flex-1">Q{i+1} · Single choice<input className={control} value={item.prompt} onChange={e=>edit({prompt:e.target.value})}/></label>
        <Remove name={'Q'+(i+1)} onClick={()=>patch({items:d.items.filter((_,j)=>j!==i)})}/></div>
        <div className={grid}>{objective(item.objective,objective=>edit({objective}))}
        <label>Answers (one per line)<textarea className={control} value={item.options.join('\n')} onChange={e=>edit({options:e.target.value.split('\n')})}/></label></div>
      </div>;
    })}
    <Button variant="outline" disabled={d.items.length>=24} onClick={()=>patch({items:[...d.items,{objective:1,prompt:'',options:['Yes','No']}]})}><Plus size={16}/>Question</Button>
    <details className="border-y py-4"><summary className="cursor-pointer text-base font-semibold">Supporting studies ({d.studies.length} of {d.mode==='field'?20:19}–27)</summary>
      {d.studies.map((item,i)=>{
        const edit=(v:Partial<typeof item>)=>patch({studies:d.studies.map((x,j)=>i===j?{...x,...v}:x)});
        return <div className="my-4 space-y-2 border-t pt-3" key={i}>{objective(item.objective,objective=>edit({objective}))}
          <label className="block">Study {i+1} · APA reference ending with HTTPS link<textarea className={control} value={item.reference} onChange={e=>edit({reference:e.target.value})}/></label>
          <label className="block">Finding in your own words<textarea className={control} value={item.note} onChange={e=>edit({note:e.target.value})}/></label>
          <Remove name={'study '+(i+1)} onClick={()=>patch({studies:d.studies.filter((_,j)=>i!==j)})}/></div>;
      })}
      <Button variant="outline" className="mt-3" disabled={d.studies.length>=27} onClick={()=>patch({studies:[...d.studies,{reference:'',note:'',objective:1}]})}><Plus size={16}/>Study</Button>
    </details>
    <h2 className="text-lg font-semibold">Budget · UGX</h2>
    {d.costs.map((item,i)=><div className={grid} key={i}>{(['item','quantity','rate','reason'] as const).map(k=>
      <label key={k} className="capitalize">{k}<input className={control} type={typeof item[k]==='number'?'number':'text'} value={item[k]} onChange={e=>patch({costs:d.costs.map((x,j)=>i===j?{...x,[k]:typeof x[k]==='number'?Number(e.target.value):e.target.value}:x)})}/></label>)}
      <Remove name={'cost '+(i+1)} onClick={()=>patch({costs:d.costs.filter((_,j)=>j!==i)})}/></div>)}
    <Button variant="outline" disabled={d.costs.length>=15} onClick={()=>patch({costs:[...d.costs,{item:'',quantity:1,rate:0,reason:''}]})}><Plus size={16}/>Budget item</Button>
  </div>;
}

type Props={title:string;sourceId:string|null;back:()=>void};
type Run={owner:string;id:string;parts:Answers[];requests:number;last:number};
export default function SurveyDrafts({title,sourceId,back}:Props){
  const {user}=useAuth();
  const {saveSurveyDraft,readSavedProject,projects}=useProjects();
  const [source,setSource]=useState<Project>();
  const [data,setData]=useState(()=>empty(title));
  const [batch,setBatch]=useState<ReturnType<typeof checkResponses>>();
  const [format,setFormat]=useState<Presentation>('bar');
  const [notes,setNotes]=useState('');
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,statusText]=useState('');
  const [error,warn]=useState('');
  const [saved,setSaved]=useState<Project>();
  const [count,setCount]=useState(0);
  const run=useRef<Run>();
  const stop=useRef(false),lock=useRef(false);
  const importing=useRef(0);
  const report=!!sourceId;
  const stages=report?2:data.objectives.length+2;
  const read=useRef(readSavedProject);
  read.current=readSavedProject;
  useEffect(()=>{
    let active=true;
    if(sourceId)read.current(sourceId).then(p=>{
      if(!p)throw Error('Reopen your saved proposal.');
      const s=savedSurvey(p);
      if(active){setSource(p);setData(s.data)}
    }).catch(e=>{if(active)warn(message(e))});
    return ()=>{active=false;stop.current=true;importing.current++};
  },[sourceId]);
  useEffect(()=>{
    if(!busy)return;
    const prevent=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener('beforeunload',prevent);
    return ()=>window.removeEventListener('beforeunload',prevent);
  },[busy]);
  function reset(){
    run.current=undefined;setConsent(false);setCount(0);warn('');statusText('');
  }
  async function load(file?:File){
    if(!file||lock.current)return;
    reset();setBatch(undefined);
    const token=++importing.current;
    try{
      if(file.size>(report?2000000:130000))throw Error(report?'Use a CSV under 2 MB.':'Use a study plan under 130 KB.');
      const raw=await file.text();
      if(token!==importing.current||lock.current)return;
      if(source)setBatch(checkResponses(source,raw));
      else setData(surveyPlan(JSON.parse(raw)).data);
    }catch(e){warn(message(e))}
  }
  async function draft(){
    if(!user||lock.current||!consent||(report&&(!source||!batch)))return;
    lock.current=true;stop.current=false;setBusy(true);warn('');
    try{
      const plan=source?savedSurvey(source):surveyPlan(data);
      if(source&&!plan.replay&&(notes.trim().length<25||/[<>@]|\d{8}/.test(notes)))throw Error('Give a non-identifying account of actual procedures.');
      const tasks=surveyTasks(plan,batch?.findings);
      const current=run.current??={id:crypto.randomUUID(),owner:user.id,requests:0,last:0,parts:[]};
      const check=()=>{
        if(stop.current)throw Error('Stopped. Resume here to keep completed stages.');
        if(getKeyOwner()!==current.owner)throw Error('Account changed. Reopen this page.');
      };
      check();
      if(source){
        const saved=await read.current(source.id);
        if(!saved||saved.updatedAt!==source.updatedAt)throw Error('The proposal changed. Reopen it before drafting.');
        if(projects.some(p=>(p.chapters._reportOrigin as {proposalId?:string})?.proposalId===source.id))throw Error('Open the existing linked report. It has not been replaced.');
      }
      if(current.parts.length<tasks.length){
        statusText('Checking writing allowance...');
        const usage=await studentWriting();
        if(usage.remaining<tasks.length-current.parts.length)throw Error(writingNotice(usage));
        if(usage.primary!=='DeepSeek')throw Error('DeepSeek is not available.');
      }
      for(const task of tasks.slice(current.parts.length)){
        let answers:Answers={},errors:Answers={};
        for(let pass=0;pass<3;pass++){
          check();statusText((pass?'Correcting: ':'Drafting: ')+task.label);
          const call=async()=>{
            if(current.requests>=tasks.length*2)throw Error('Survey request limit reached. Review the study inputs.');
            await delay(Math.max(0,current.last+11000-Date.now()));check();
            current.last=Date.now();current.requests++;
            const result=await studentWriting(taskPrompt(task,errors));
            check();
            if(result.provider!=='DeepSeek')throw Error('The service used a fallback. No fallback text was added.');
            return result.text!;
          };
          let text;
          try{text=await call()}catch(e){if(!(e instanceof WritingCooldown))throw e;text=await call()}
          ({answers,errors}=readAnswers(task,text,answers));
          if(!Object.keys(errors).length)break;
        }
        if(Object.keys(errors).length)throw Error(task.label+': '+Object.keys(errors).join(', ')+'. '+Object.values(errors)[0]);
        current.parts.push(answers);setCount(current.parts.length);
      }
      check();statusText('Checking and saving the manuscript...');
      const chapters=source?surveyReport(source,batch!.findings,current.parts,format,notes):surveyProposal(plan,current.parts);
      const result=await saveSurveyDraft(chapters,data.title,current.id,current.owner,source);
      setSaved(result);statusText('Saved '+result.type+'. DeepSeek requests: '+current.requests+'.');
    }catch(e){warn(message(e));statusText('')}
    finally{lock.current=false;setBusy(false)}
  }
  return <section className="mx-auto max-w-4xl space-y-5 [overflow-wrap:anywhere]">
    <Button variant="ghost" onClick={back} disabled={busy}><ArrowLeft size={16}/> {report?'Projects':'Project setup'}</Button>
    <div><p className="mb-1 text-sm text-muted-foreground">Questionnaire study · {report?'2 of 2':'1 of 2'}</p>
      <h1 className="text-2xl font-semibold">{report?'Responses and report':'Survey proposal'}</h1></div>
    {!saved&&(!report||source)&&<>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {source&&<>
          <h2 className="text-lg font-semibold">{data.title}</h2>
          <p>{data.mode==='published'?'Published replay · not student fieldwork':'Field survey'} · Target: {data.size}</p>
          <Button variant="outline" onClick={()=>download('response-template.csv',csv([['record_id',...data.items.map((_,i)=>'Q'+(i+1))]]))}><Download size={16}/>Response template</Button>
          <details><summary className="cursor-pointer font-medium">Answer key</summary>{data.items.map((q,i)=><p className="my-2 text-sm" key={i}>Q{i+1} · {q.prompt} {q.options.map((v,j)=>(j+1)+' = '+v).join(' · ')}</p>)}</details>
        </>}
        <label className="block font-medium">{report?'Anonymous responses (.csv)':'Import study plan (.json)'}
          <input type="file" accept={report?'.csv':'.json'} className={control} onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/></label>
        {!report&&<><PlanForm data={data} change={d=>{reset();setData(d)}}/>
          <div><Button variant="outline" onClick={()=>download('survey-plan.json',JSON.stringify(data,null,2))}><Download size={16}/>Download plan</Button></div></>}
        {batch&&<>
          <h2 className="text-lg font-semibold">{batch.findings[0].total} responses checked</h2>
          {batch.warnings.map(w=><p key={w} className="text-sm">{w}</p>)}
          <div className="divide-y">{batch.findings.map(f=><div key={f.code} className="py-3">
            <p className="font-semibold">{f.code} · {f.measure}</p>
            <p className="mt-1 text-sm">{f.rows.map(r=>r.label+': '+r.frequency+' ('+r.percentage+'%)').join(' · ')}</p>
            <p className="text-sm text-muted-foreground">{f.valid} valid · {f.missing} missing</p>
          </div>)}</div>
          <label className="block">Results format<select className={control} value={format} onChange={e=>{setFormat(e.target.value as Presentation);setConsent(false)}}>
            <option value="bar">Tables and bar charts</option><option value="pie">Tables and pie charts</option><option value="table">Tables only</option></select></label>
          {data.mode==='field'&&<label className="block">How responses were actually collected, including dates and deviations from the plan (no identifiers)
            <textarea className={control} value={notes} onChange={e=>{setNotes(e.target.value);setConsent(false)}}/></label>}
        </>}
        {(!report||batch)&&<label className="flex items-start gap-3 border-t pt-4 text-sm leading-6">
          <input type="checkbox" className="mt-1 size-5 shrink-0" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
          <span>{report?(data.mode==='published'?'These counts match the cited public survey.':'I confirm the required permissions, consent, questionnaire and actual methods. These are authorised, de-identified field responses.'):'I checked the study details and source notes. This proposal is not permission to collect data.'} Send non-identifying study context, evidence notes{report?' and grouped findings (not individual records)':''} to the writing service and save a new draft. DeepSeek is primary; fallback may be attempted. Up to {stages*2} requests.</span></label>}
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button disabled={!consent||busy} onClick={draft}>{count===stages?'Retry save':count?'Resume draft':report?'Draft linked report':'Draft survey proposal'}<ArrowRight size={16}/></Button>
        {busy&&count<stages&&<Button variant="outline" onClick={()=>{stop.current=true;statusText('Stopping after this stage...')}}>Stop</Button>}
      </div>
    </>}
    {(busy||count>0)&&<div><progress aria-label="Writing progress" max={stages} value={count} className="w-full accent-primary"/><p>{count} of {stages} stages complete</p></div>}
    <p role="status">{status}</p>{error&&<p role="alert" className="text-destructive">{error}</p>}
    {saved&&<Button asChild><Link to={'/projects/'+saved.id}>Open {saved.type}<ArrowRight size={16}/></Link></Button>}
  </section>;
}
