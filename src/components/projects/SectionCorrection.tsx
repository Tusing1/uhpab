import {useEffect,useMemo,useRef,useState} from 'react';
import {PencilLine} from 'lucide-react';
import {polishSection} from '@/lib/polishSection';
import {Button} from '@/components/ui/button';
import {managedWriting,studentWriting,writingNotice} from '@/lib/studentWriting';
import {useReportProblem} from '@/contexts/feedbackContextValue';
import {feedbackErrorCode, type FeedbackDiagnostic} from '@/lib/testerFeedback';
import {generateWriting} from '@/lib/personalWritingProvider';
import {assess,difference,sentences,correctionPrompt,localEdit,passages,reviewEdit,type CorrectionContext} from '@/lib/sectionCorrection';

type Props = {context:CorrectionContext; disabled:boolean; busy:(b:boolean)=>void; apply:(html:string)=>void; preview?:boolean};
export function SectionCorrection(props:Props){
  const [open,setOpen]=useState(false);
  const {context:c}=props;
  return <>
  {(/^chapter[1-5]$/.test(c.section)||c.id==='abstract') &&
    <WordingPreview key={c.html} {...props}/>}
  {!props.preview ? <CorrectionReview key={JSON.stringify(props.context)} {...props}/> :
  <details className="my-2 min-w-0 border-y text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer py-3 font-medium text-primary">{props.preview ? 'Review and correct this section' : 'Review a passage'}</summary>
    {open && <CorrectionReview key={JSON.stringify(props.context)} {...props}/>}
  </details>}
  </>;
}

function WordingPreview({context,disabled,apply}:Props){
  const [result,setResult]=useState<Awaited<ReturnType<typeof polishSection>>>();
  const [checking,setChecking]=useState(false);
  const [failed,setFailed]=useState(false);
  const check=async()=>{
    setChecking(true);setFailed(false);
    try {setResult(await polishSection(context.html))}
    catch {setFailed(true)}
    finally {setChecking(false)}
  };
  return <div className="my-2 space-y-2 text-sm">
    {!result && <Button type="button" variant="outline" disabled={disabled||checking} onClick={check}>
      <PencilLine size={16} className="mr-2"/>{checking?'Checking wording...':'Polish wording'}
    </Button>}
    {failed && <p role="alert">Could not check this section. No text changed.</p>}
    {result && <div className="space-y-2">
      <p role="status">{result.changes.length ? 'Suggested edits to this section' : 'No simple wording changes found. Check the meaning and evidence separately.'}</p>
      {result.changes.length>0 && <>
        <ul className="list-disc pl-5">{result.changes.map((c,i)=><li key={i}><del>{c.before}</del> → <ins>{c.after}</ins></li>)}</ul>
        <Button type="button" disabled={disabled} onClick={()=>apply(result.html)}>Use these edits</Button>
      </>}
      <Button type="button" variant="ghost" onClick={()=>setResult(undefined)}>Keep original</Button>
    </div>}
  </div>;
}

function CorrectionReview({context:c,disabled,busy,apply,preview}:Props){
  const feedback=useReportProblem();
  const [code,setCode]=useState<FeedbackDiagnostic['errorCode']>('none');
  const [usage,setUsage]=useState('');
  const [offline,setOffline]=useState(!navigator.onLine);
  useEffect(()=>{
    const refresh=()=>setOffline(!navigator.onLine);
    window.addEventListener('online',refresh);
    window.addEventListener('offline',refresh);
    return ()=>{window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh)};
  },[]);
  const texts=useMemo(()=>passages(c.html).nodes.map(n=>n.data.trim()),[c.html]);
  const issues=useMemo(()=>assess(c).issues,[c]);
  const [index,select]=useState(()=>Math.max(0,texts.findIndex(t=>localEdit(c.id,t))));
  const [line,pick]=useState(0);
  const [focus,choose]=useState('Improve clarity and remove unnecessary wording');
  const [note,setNote]=useState('');
  const [edit,setEdit]=useState<ReturnType<typeof reviewEdit>>();
  const [last,setLast]=useState<{key:string;change:ReturnType<typeof reviewEdit>}>();
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const lock=useRef(false);
  const text=texts[index];
  const requestKey=JSON.stringify([index,line,focus,note.trim()]);
  const reusable=last?.key===requestKey ? last.change : undefined;
  const clearError=()=>{setError('');setCode('none')};
  const changeTarget=()=>{setNote('');setLast(undefined);clearError()};
  if(!text)return <p className="pb-3">No editable prose found. Use the section editor.</p>;
  const lines=sentences(text);
  const target=lines[line]||text;
  const local=localEdit(c.id,text);
  const diff=edit&&difference(edit.before,edit.after);
  const request=async(ai:boolean,fresh=false)=>{
    if(disabled||lock.current)return;
    clearError();
    if(ai && reusable && !fresh){setEdit(reusable);return}
    if(ai && !navigator.onLine){setError('Reconnect to request wording. The original is unchanged.');return}
    lock.current=true;
    if(ai){setLoading(true);busy(true)}
    try{
      if(!ai){setEdit(reviewEdit(c,index));return}
      const prompt=correctionPrompt(c,target,focus,note);
      const result=managedWriting?await studentWriting(prompt):{text:await generateWriting(prompt),provider:''};
      if('remaining' in result && Number.isInteger(result.remaining))setUsage(writingNotice(result));
      if(!result.text)throw Error('No correction returned.');
      const change=reviewEdit(c,index,result.text,target);
      const suggestion={...change,reason:(result.provider?result.provider+': ':'')+change.reason};
      setLast({key:requestKey,change:suggestion});
      setEdit(suggestion);
    }catch(e){
      setCode(feedbackErrorCode(e,e instanceof SyntaxError?'invalid-response':'unknown'));
      setError((e instanceof SyntaxError?'Incomplete response.':e instanceof Error?e.message:'Correction unavailable.')+' Original unchanged.');
    }finally{
      lock.current=false;
      if(ai){busy(false);setLoading(false)}
    }
  };
  return <div className="space-y-3 pb-4 [overflow-wrap:anywhere]">
    {!preview && issues.map(issue=><p key={issue} className="border-l-2 border-amber-500 pl-2">{issue}</p>)}
    <label className="block font-medium">Passage
      <select className="mt-1 block w-full min-w-0 rounded border bg-background p-2" value={index} disabled={loading||!!edit}
        onChange={e=>{select(Number(e.target.value));pick(0);changeTarget()}}>
        {texts.map((t,i)=><option key={i} value={i}>{i+1}. {t.slice(0,66)}{t.length>66?'...':''}</option>)}
      </select>
    </label>
    <div className={edit?'grid min-w-0 gap-3 lg:grid-cols-2':''}>
      <div className="min-w-0 rounded border p-3"><strong>Original</strong><p className="mt-1 leading-relaxed">{diff?<>{diff.prefix}<del className="bg-red-100 text-red-950">{diff.removed}</del>{diff.suffix}</>:<> {text.slice(0,text.indexOf(target))}<mark className="bg-amber-100 text-slate-950">{target}</mark>{text.slice(text.indexOf(target)+target.length)}</>}</p></div>
      {edit&&<div className="min-w-0 rounded border border-emerald-400 p-3"><strong>Suggested wording</strong><p className="mt-1 leading-relaxed">{diff&&<>{diff.prefix}<ins className="bg-emerald-100 text-emerald-950">{diff.inserted}</ins>{diff.suffix}</>}</p></div>}
    </div>
    {edit?<><p>{edit.reason}</p>
      <div role="status">{edit.review.issues.map(i=><p key={i}>Still to review: {i}</p>)}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={disabled} onClick={()=>{apply(edit.html);setEdit(undefined)}}>{preview?'Accept in preview':'Accept into editor'}</Button>
        <Button type="button" variant="outline" onClick={()=>setEdit(undefined)}>Keep original</Button>
      </div></>:<>
      {local&&<Button type="button" variant="outline" disabled={disabled||loading} onClick={()=>request(false)}><PencilLine className="mr-2 h-4 w-4"/>Preview local fix (no AI)</Button>}
      {lines.length>1 && <label className="block">Sentence to regenerate
        <select className="mt-1 block w-full min-w-0 rounded border bg-background p-2" disabled={loading} value={line} onChange={e=>{pick(Number(e.target.value));changeTarget()}}>
          {lines.map((s,i)=><option key={i} value={i}>{i+1}. {s.slice(0,80)}{s.length>80?'...':''}</option>)}
        </select>
      </label>}
      <label className="block">Editing goal
        <select className="mt-1 block w-full rounded border bg-background p-2" value={focus} disabled={loading} onChange={e=>choose(e.target.value)}>
          {['Improve clarity and remove unnecessary wording','Shorten without losing evidence','Use neutral academic language','Clarify proposed versus completed work',...issues].map(i=><option key={i}>{i}</option>)}
        </select>
      </label>
      <label className="block font-medium">Supervisor feedback (optional)
        <textarea rows={2} maxLength={400} value={note} disabled={loading} onChange={e=>{setNote(e.target.value);setError('')}}
          placeholder="For example: clarify which finding belongs to the earlier study."
          className="mt-1 block w-full rounded-md border bg-background p-3 font-normal"/>
      </label>
      <p className="text-muted-foreground">One request sends the highlighted sentence, goal and feedback to the writing provider. Leave out names and private information. For new evidence or changed results, edit the section yourself.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={disabled||loading||(offline&&!reusable)} onClick={()=>request(true)}>{loading?'Reviewing passage...':reusable?'Reopen suggestion (no request)':'Suggest wording (1 request)'}</Button>
        {reusable&&<Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={disabled||loading||offline} onClick={()=>request(true,true)}>New suggestion (1 request)</Button>}
      </div>
      {offline&&<p role="status">Offline. Local edits and earlier suggestions are still available.</p>}
    </>}
    {usage&&<p role="status" className="text-sm text-muted-foreground">Last request: {usage}</p>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {(error||edit)&&<button type="button" className="min-h-11 text-primary underline" onClick={()=>feedback({tool:'projects',stage:'generate',errorCode:code})}>Report a wording problem</button>}
  </div>;
}
