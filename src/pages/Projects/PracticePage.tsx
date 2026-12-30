import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {PracticeReview} from '@/components/feedback/PracticeReview';
import {useReportProblem} from '@/contexts/feedbackContextValue';
import {useAuth} from '@/contexts/AuthContext';
import {ArrowLeft,Download,GraduationCap,Play,Square} from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import {WorkspacePage,WorkspacePageHeader} from '@/components/workspace/WorkspacePage';
import {Button} from '@/components/ui/button';
import {getKeyOwner,getKeyRevision} from '@/lib/aiKeys';
import {studentWriting,writingNotice,WritingCooldown} from '@/lib/studentWriting';
import {readingList} from '@/lib/readingList';
import {practicePlans} from '@/lib/practicePlans';
import {pilotTopicIndex} from '@/lib/practicePilot';
import {practise,finishPracticeReport,practiceCopy,type PracticeCopy,type PracticeDraft,type ReportCheckpoint} from '@/lib/practiceManuscript';
import {configureBundledFonts,selectedManuscriptFonts} from '@/lib/manuscriptPdfFonts';
import type {ChapterSource} from '@/lib/chapterWorkspace';

type Run={papers?:ChapterSource[];answers:Map<string,string>;copies:PracticeDraft[];attempts:number;providers:string[];checkpoint?:ReportCheckpoint};
const blank=():Run=>({answers:new Map(),copies:[],attempts:0,providers:[]});
const errorText=(e:unknown)=>e instanceof SyntaxError?'Incomplete draft. No automatic retry.':e instanceof Error?e.message:'Unable to finish.';

export default function PracticePage(){
  const {user}=useAuth();
  return <PracticeSession key={user?.id}/>;
}

function PracticeSession(){
  const [params]=useSearchParams();
  const pilot=params.get('pilot')==='43';
  const [index,select]=useState(()=>pilotTopicIndex(params));
  const [runs]=useState(()=>practicePlans.map(blank));
  const run=runs[index],plan=practicePlans[index];
  const [cap,setCap]=useState(8);
  const [busy,setBusy]=useState(false),[saving,setSaving]=useState(false);
  const [status,setStatus]=useState(''),[error,setError]=useState(''),[usage,setUsage]=useState('');
  const [consent,agree]=useState(false);
  const reportProblem=useReportProblem();
  const [prepared,setPrepared]=useState<{url:string;name:string}>();
  const [stage,setStage]=useState<'export'|'generate'>('generate');
  const savingFile=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false};
  },[]);
  useEffect(()=>()=>{if(prepared)URL.revokeObjectURL(prepared.url)},[prepared]);
  const task=useRef<AbortController>();
  const last=useRef(0);
  const done=run.copies.some(c=>c.kind==='report');
  useEffect(()=>{
    let active=true;
    studentWriting().then(u=>{if(active)setUsage(writingNotice(u))}).catch(e=>{if(active)setError(errorText(e))});
    return ()=>{active=false;task.current?.abort()};
  },[]);
  useEffect(()=>{
    if(!busy&&!runs.some(r=>r.attempts))return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[busy,runs]);
  const start=async()=>{
    if(busy||savingFile.current||done||!consent||task.current)return;
    setStage('generate');
    if(!navigator.onLine){setError('Reconnect to continue. No request was sent.');return}
    const controller=new AbortController(),{signal}=controller;
    task.current=controller;
    const owner=getKeyOwner(),revision=getKeyRevision();
    const check=()=>{
      signal.throwIfAborted();
      if(!owner||getKeyOwner()!==owner||revision!==getKeyRevision())throw Error('Sign in again to practise.');
    };
    setBusy(true);setError('');setStatus('Checking allowance and publications...');
    try{
      const allowance=await studentWriting();
      check();
      if(allowance.remaining<(run.checkpoint?1:Math.max(1,6-run.answers.size)))throw Error(writingNotice(allowance)+' Not enough for a full draft.');
      run.papers??=await readingList(plan.title,plan.ids,signal);
      check();
      const generate=async(prompt:string,stage:string)=>{
        check();
        const retained=run.answers.get(prompt);
        if(retained)return retained;
        if(run.attempts>=cap)throw Error('Request limit reached. Review the available work before continuing.');
        setStatus(stage+' ...');
        const wait=last.current+11200-Date.now();
        if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
        check();
        if(!navigator.onLine)throw Error('Offline. Reconnect and resume this topic. No new request was sent.');
        last.current=Date.now();
        run.attempts++;
        setStatus(stage+' · request '+run.attempts+' of '+cap);
        const result=await studentWriting(prompt).catch(async error=>{
          // Only an explicit pre-dispatch refusal is safe to repeat. Never replay
          // a timeout, an interrupted generation or a provider quota error.
          if(!(error instanceof WritingCooldown))throw error;
          setStatus(stage+' · waiting for the next writing slot');
          await new Promise(resolve=>setTimeout(resolve,11200));
          check();
          last.current=Date.now();
          return studentWriting(prompt);
        });
        run.answers.set(prompt,result.text!);
        run.providers.push(result.provider||'Managed service');
        setUsage(writingNotice(result));
        check();
        return result.text!;
      };
      const ready=(copy:PracticeDraft)=>{
        check();
        run.copies=[...run.copies.filter(c=>c.kind!==copy.kind),copy];
        setStatus(copy.kind==='proposal'?'Checking simulated responses...':'Review copies ready');
      };
      if(run.checkpoint)await finishPracticeReport(plan,run.papers,run.checkpoint,cap-run.attempts,generate,ready);
      else await practise(plan,run.papers,cap,generate,ready,checkpoint=>{run.checkpoint=checkpoint});
    }catch(e){
      setStatus(signal.aborted?'Stopped. No further requests will be made.':'');
      if(!signal.aborted)setError(errorText(e));
    }finally{task.current=undefined;setBusy(false);agree(false)}
  };
  const download=async(copy:PracticeCopy,format:'pdf'|'docx')=>{
    const owner=getKeyOwner();
    if(savingFile.current||task.current||!owner)return;
    savingFile.current=true;
    setStage('export');setSaving(true);setPrepared(undefined);setError('');setStatus('Preparing '+copy.kind+'...');
    try{
      const {generateReport}=await import('@/lib/api');
      if(format==='pdf'&&!selectedManuscriptFonts())await configureBundledFonts();
      if(!mounted.current||getKeyOwner()!==owner)return;
      const {url,warnings}=await generateReport('practice',owner,copy.kind,format,copy.project,setStatus);
      if(!mounted.current||getKeyOwner()!==owner){URL.revokeObjectURL(url);return}
      const a=document.createElement('a');
      a.href=url;a.download='Practice - '+plan.name+' - '+copy.kind+'.'+format;
      setPrepared({url,name:a.download});
      a.click();
      setStatus('Download requested. '+(warnings||[]).join(' '));
    }catch(e){setError(errorText(e));setStatus('')}
    finally{savingFile.current=false;setSaving(false)}
  };
  return <DashboardLayout><WorkspacePage className="space-y-5">
    <WorkspacePageHeader eyebrow="My research work" title="Guided practice" icon={<GraduationCap size={18}/>}
      description="Training copies only. No real participants, fieldwork or approvals. Nothing is added to your saved projects."
      actions={<Button variant="outline" asChild><Link to="/projects"><ArrowLeft size={16}/>My research work</Link></Button>}/>
    {pilot&&<section className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-primary bg-muted px-4 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="font-semibold">Student pilot</h2>
        <p className="mt-1 leading-6">Use one practice topic only. Drafting is optional and uses your writing allowance. Download any drafts and review your feedback before leaving.</p>
      </div>
      <Button variant="outline" onClick={()=>{
        const section=document.getElementById('practice-review');
        section?.focus({preventScroll:true});
        section?.scrollIntoView({block:'start'});
      }}>Rate this practice</Button>
    </section>}
    <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Study topic">
      {practicePlans.map((topic,i)=><Button key={topic.name} variant={index===i?'default':'outline'} aria-pressed={index===i}
        disabled={busy||saving} onClick={()=>{select(i);setPrepared(undefined);setCap(n=>Math.min(12,n));setStatus('');setError('');agree(false)}}>{topic.name}</Button>)}
    </div>
    <section className="grid gap-5 border-y py-5 lg:grid-cols-[3fr_2fr]">
      <div className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">{plan.title}</h2>
        <p className="text-sm text-muted-foreground">{plan.course} · March 2027 · Descriptive cross-sectional survey</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm">{plan.objectives.map(o=><li key={o}>{o}</li>)}</ol>
        <details className="text-sm"><summary className="cursor-pointer font-medium">Questionnaire and simulated results</summary>
          <p className="my-2">30 simulated records. Age groups: {plan.bands[0]} years (17), {plan.bands[1]} years (13).</p>
          <p>A1. {plan.q1} Yes: {plan.yes[0]}/29 ({(plan.yes[0]*100/29).toFixed(1)}%). One blank excluded.</p>
          <p>B1. {plan.q2} Yes: {plan.yes[1]}/30 ({(plan.yes[1]*100/30).toFixed(1)}%).</p>
          <p className="mt-2 text-muted-foreground">{plan.boundary}</p>
        </details>
        {run.papers&&<details className="text-sm"><summary className="cursor-pointer font-medium">{run.papers.length} eligible publications</summary>
          <ol className="list-decimal space-y-2 pl-5 pt-2">{run.papers.map(s=><li key={s.id}><a className="text-primary underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ol>
        </details>}
      </div>
      <div className="min-w-0 space-y-3 text-sm lg:border-l lg:pl-5">
        <p className="font-medium">{usage}</p>
        {!done&&<><label className="flex flex-wrap items-center gap-2">Request limit per topic
          <select className="rounded border bg-background p-2" value={cap} disabled={busy||saving} onChange={e=>{setCap(Number(e.target.value));agree(false)}}>
            <option value={8}>8 requests</option><option value={12}>12 requests</option>
            {run.checkpoint&&run.attempts>=12&&<option value={14}>14 requests (report recovery)</option>}
          </select></label>
          {run.checkpoint&&!busy&&run.attempts>=cap&&<p role="status">{run.attempts<14?'Proposal ready. Choose a higher limit to retry only the report.':'Report limit reached. Download the proposal before leaving.'}</p>}
          <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={consent} disabled={busy||saving} onChange={e=>agree(e.target.checked)}/>
            <span>Use my writing allowance for this practice topic, including corrections. Europe PMC receives publication IDs. DeepSeek or Gemini receives the study plan, published notes and simulated summaries.</span>
          </label>
          {busy?<Button variant="outline" onClick={()=>task.current?.abort()}><Square size={15}/>Stop after this request</Button>:
            <Button disabled={!consent||saving||run.attempts>=cap} onClick={start}><Play size={16}/>{run.checkpoint?'Retry report':run.attempts?'Resume practice':'Start practice'}</Button>}
        </>}
        {!!run.attempts&&<p>{run.attempts} {run.attempts===1?'request':'requests'}{run.providers.length?' · '+[...new Set(run.providers)].join(', '):''}</p>}
        <p className="text-muted-foreground">Practice drafts are temporary. Download before leaving or refreshing. Word uses Times New Roman. PDF uses the selected font or Tinos.</p>
        <p role="status" className="font-medium">{status}</p>
        {prepared&&<a className="block min-h-11 py-2 text-primary underline [overflow-wrap:anywhere]" href={prepared.url} download={prepared.name}>Save prepared file: {prepared.name}</a>}
        {error&&<div><p role="alert" className="text-destructive">{error}</p>
          <button type="button" className="min-h-11 text-primary underline" onClick={()=>reportProblem({tool:'projects',stage,errorCode:'unknown'})}>Report this problem</button></div>}
      </div>
    </section>
    {run.copies.map(draft=><PracticePreview key={draft.kind} draft={draft} plan={plan} papers={run.papers}
      disabled={saving||busy} download={download}/>)}
    {pilot&&<PracticeReview topic={plan.name}/>}
  </WorkspacePage></DashboardLayout>;
}

function PracticePreview({draft,plan,papers,disabled,download}:{
  draft:PracticeDraft;plan:typeof practicePlans[number];papers?:ChapterSource[];disabled:boolean;
  download:(copy:PracticeCopy,format:'docx'|'pdf')=>Promise<void>;
}){
  const copy=useMemo(()=>practiceCopy(plan,draft.project.chapters,draft.kind,draft.issues,papers),[draft,plan,papers]);
  return <section className="space-y-3 border-b pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold capitalize">{copy.kind} <span className="text-sm font-normal normal-case text-muted-foreground"> · Training copy only</span></h2>
          <p className="text-sm text-muted-foreground">{copy.literatureWorks} distinct works in the literature review · {copy.matched} matched references overall</p>
        </div>
        <div className="flex flex-wrap gap-2">{(['docx','pdf'] as const).map(format=><Button key={format} variant="outline" disabled={disabled}
          aria-label={'Download '+copy.kind+' '+format} onClick={()=>download(copy,format)}><Download size={15}/>{format==='docx'?'Word':'PDF'}</Button>)}</div>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-y py-3 text-sm sm:grid-cols-4">
        {copy.lengths.map(({label,words})=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{words.toLocaleString()} words</dd></div>)}
      </dl>
      {!!copy.issues.length&&<details className="text-sm"><summary className="cursor-pointer font-medium">{copy.issues.length} {copy.issues.length===1?'point':'points'} to review</summary>
        <ul className="list-disc space-y-2 pl-5 pt-2">{copy.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>
      </details>}
    </section>;
}
