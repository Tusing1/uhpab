import {useEffect,useRef,useState} from 'react';
import {Download, Plus, Check} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {choices,eligibility,recordEntry,entryData,type Entry} from '@/lib/directEntry';
import {questionIndex,type Question,type Dataset} from '@/lib/studyData';
import {reviewObjectives} from '@/lib/literatureNotes';
import {BatchReview,type Publish} from './ResponseWorkflow';

const field='block w-full min-w-0 min-h-11 mt-1 rounded-md border bg-background px-2 text-base';
type Props={chapters:Record<string,any>;title:string;publish:Publish;backup:(grid:string[][])=>void};
export function DirectEntry({chapters,title,publish,backup}:Props){
  const questions:Question[]=chapters._dataQuestions;
  const objectives=reviewObjectives(chapters);
  const [rows,setRows]=useState<string[][]>([]);
  const [index,setIndex]=useState(0);
  const [id,setId]=useState('R001');
  const [values,setValues]=useState<Entry>([]);
  const [dirty,setDirty]=useState(false);
  const [review,setReview]=useState<Dataset>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const first=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(!dirty&&!rows.length)return;
    function warn(event:BeforeUnloadEvent){event.preventDefault();event.returnValue=true;}
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[dirty,rows.length]);
  function open(n:number,list=rows){
    setIndex(n);setId(list[n]?.[0]??'R'+String(list.length+1).padStart(3,'0'));
    setValues(list[n]?.slice(1)??[]);setDirty(false);setReview(undefined);setError('');setNotice('');
  }
  function change(i:number,value:string|undefined){
    const next=values.slice();next[i]=value;
    questions.forEach((q,j)=>{if(q.askIf?.code===questions[i].code)next[j]=undefined});
    setValues(next);setDirty(true);setError('');setNotice('');
  }
  function submit(){
    try{
      const next=recordEntry(questions,rows,id,values,index);
      setRows(next);open(next.length,next);
      setNotice(id.trim()+(index===rows.length?' added':' updated')+' in this tab.');
      first.current?.focus();
    }catch(e){setError((e as Error).message)}
  }
  const editing=index<rows.length;
  const pending=questions.filter((q,i)=>eligibility(q,questions,values)!=='skip'&&values[i]===undefined).length;
  return <div className="space-y-3 py-3">
    <div className="flex flex-wrap items-center gap-2">
      <strong className="mr-auto">{rows.length} / 5,000 records</strong>
      <Button type="button" variant="outline" disabled={!rows.length||dirty} onClick={()=>{
        const d=entryData(questions,rows);backup([d.headers,...d.rows]);setNotice('CSV download requested. Check Downloads before leaving.');
      }}><Download size={16} className="mr-2"/>Back up CSV</Button>
    </div>
    <p>Download a CSV before leaving this section. Saving the project saves summaries, not individual records.</p>
    {notice&&<p role="status" className="font-medium text-primary">{notice}</p>}
    {review?<><Button type="button" variant="outline" onClick={()=>open(rows.length)}>Return to records</Button>
      <BatchReview chapters={chapters} title={title} data={review} publish={(findings,format,origin)=>{
        publish(findings,format,origin);setReview(undefined);setNotice('Reviewed results added. Save your project and check the findings by objective in Chapter Four.');
      }}/>
    </>:<>
      {!!rows.length&&<label className="block font-medium">Record
        <select className={field} value={index} disabled={dirty} onChange={e=>open(Number(e.target.value))}>
          <option value={rows.length}>New questionnaire</option>
          {rows.map((row,n)=><option key={n} value={n}>Edit {row[0]}</option>)}
        </select>
      </label>}
      <label className="block font-medium">Anonymous record code
        <input className={field} ref={first} autoComplete="off" maxLength={24} value={id} onChange={e=>{setId(e.target.value);setDirty(true);setError('');setNotice('')}}/>
      </label>
      {questions.map((q,i)=>{
        const state=eligibility(q,questions,values);
        const objective=questionIndex(q,objectives);
        return <div key={q.code} className="border-t pt-3">
          {(i===0||objective!==questionIndex(questions[i-1],objectives))&&<h5 className="mb-2 font-semibold text-primary">Objective {objective+1}</h5>}
          {state!=='eligible'?<p>{q.code}: {state==='skip'?'Skipped based on':'Awaiting'} {q.askIf?.code}</p>:
            <label className="block">{q.code} · {q.prompt}
              {q.options.length?<select className={field} value={values[i]??'?'} onChange={e=>change(i,e.target.value==='?'?undefined:e.target.value)}>
                <option value="?">Choose an answer</option>
                {choices(q).map(([code,label])=><option key={code} value={code}>{code} · {label}{q.paper?.excluded.some(x=>x[0]===code)?' (excluded)':''}</option>)}
                <option value="">Unanswered on form</option>
              </select>:<input className={field} inputMode="decimal" maxLength={30} value={values[i]??''} disabled={values[i]===''} onChange={e=>change(i,e.target.value.trim()||undefined)}/>}
            </label>}
          {state==='eligible'&&!q.options.length&&<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={values[i]===''} onChange={e=>change(i,e.target.checked?'':undefined)}/>Unanswered on form</label>}
        </div>;
      })}
      <p>{pending} items left to enter</p>
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!dirty} onClick={submit}><Plus className="mr-2" size={16}/>{editing?'Update record':'Add record'}</Button>
        {dirty&&<Button type="button" variant="outline" onClick={()=>{if(window.confirm('Discard the current unsaved entry?'))open(index)}}>Reset entry</Button>}
        {!!rows.length&&<Button type="button" variant="outline" disabled={dirty} onClick={()=>{setReview(entryData(questions,rows));setNotice('')}}><Check className="mr-2" size={16}/>Review Chapter Four</Button>}
      </div>
    </>}
  </div>;
}
