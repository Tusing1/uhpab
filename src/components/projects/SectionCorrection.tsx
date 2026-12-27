import {useMemo,useRef,useState} from 'react';
import {PencilLine} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {managedWriting,studentWriting} from '@/lib/studentWriting';
import {generateWriting} from '@/lib/personalWritingProvider';
import {assess,difference,sentences,correctionPrompt,localEdit,passages,reviewEdit,type CorrectionContext} from '@/lib/sectionCorrection';

type Props = {context:CorrectionContext; disabled:boolean; busy:(b:boolean)=>void; apply:(html:string)=>void; preview?:boolean};
export function SectionCorrection(props:Props){
  const [open,setOpen]=useState(false);
  if (!props.preview) return <CorrectionReview key={JSON.stringify(props.context)} {...props}/>;
  return <details className="my-2 min-w-0 border-y text-sm" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer py-3 font-medium text-primary">{props.preview ? 'Review and correct this section' : 'Review a passage'}</summary>
    {open && <CorrectionReview key={JSON.stringify(props.context)} {...props}/>}
  </details>;
}

function CorrectionReview({context:c,disabled,busy,apply,preview}:Props){
  const texts=useMemo(()=>passages(c.html).nodes.map(n=>n.data.trim()),[c.html]);
  const issues=useMemo(()=>assess(c).issues,[c]);
  const [index,select]=useState(()=>Math.max(0,texts.findIndex(t=>localEdit(c.id,t))));
  const [line,pick]=useState(0);
  const [focus,choose]=useState('Improve clarity and remove unnecessary wording');
  const [note,setNote]=useState('');
  const [edit,setEdit]=useState<ReturnType<typeof reviewEdit>>();
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const lock=useRef(false);
  const text=texts[index];
  if(!text)return <p className="pb-3">No editable prose found. Use the section editor.</p>;
  const lines=sentences(text);
  const target=lines[line]||text;
  const local=localEdit(c.id,text);
  const diff=edit&&difference(edit.before,edit.after);
  const request=async(ai:boolean)=>{
    if(disabled||lock.current)return;
    lock.current=true;
    setError('');
    if(ai){setLoading(true);busy(true)}
    try{
      if(!ai){setEdit(reviewEdit(c,index));return}
      const prompt=correctionPrompt(c,target,focus,note);
      const result=managedWriting?await studentWriting(prompt):{text:await generateWriting(prompt),provider:''};
      if(!result.text)throw Error('No correction returned.');
      const change=reviewEdit(c,index,result.text,target);
      setEdit({...change,reason:(result.provider?result.provider+': ':'')+change.reason});
    }catch(e){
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
        onChange={e=>{select(Number(e.target.value));pick(0);setError('')}}>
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
      {local&&<Button type="button" variant="outline" disabled={disabled||loading} onClick={()=>request(false)}><PencilLine className="mr-2 h-4 w-4"/>Preview local fix</Button>}
      {lines.length>1 && <label className="block">Sentence to regenerate
        <select className="mt-1 block w-full min-w-0 rounded border bg-background p-2" disabled={loading} value={line} onChange={e=>{pick(Number(e.target.value));setError('')}}>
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
      <Button type="button" disabled={disabled||loading} onClick={()=>request(true)}>{loading?'Reviewing passage...':'Suggest wording'}</Button>
    </>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
  </div>;
}
