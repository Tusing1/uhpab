import {useState} from 'react';
import {Plus,Table2,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {buildRespondentProfile,type Characteristic} from '@/lib/respondentProfile';
import {reviewedRecordCount} from '@/lib/reportTransition';
import {instrumentFromProject} from '@/lib/researchInstrument';
import {isSimulatedResponseData} from '@/lib/responseAnalysis';

const input='block min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base';
const blank=(name='',options=['','']):Characteristic=>({name,missing:'0',categories:options.map(label=>({label,frequency:''}))});

export default function RespondentProfile({chapters,title,disabled,original,insert}:{
  chapters:Record<string,any>;title:string;disabled:boolean;original:string;insert:(html:string)=>void;
}){
  const tool=instrumentFromProject({chapters,title,progress:{}});
  const supplied=tool?.questions.filter(q=>q.objective===0&&q.response==='single'&&q.options.length>=2)??[];
  const n=reviewedRecordCount(chapters);
  const [size,setSize]=useState('');
  const [groups,setGroups]=useState<Characteristic[]>(()=>supplied.length?supplied.map(q=>blank(q.text,q.options)):[blank()]);
  const [approved,confirm]=useState('');
  const [message,status]=useState('');
  const basis=JSON.stringify([n,size,groups,original,isSimulatedResponseData(chapters,title)]);
  function change(next:Characteristic[]){setGroups(next);confirm('');status('')}
  function update(i:number,patch:Partial<Characteristic>){
    change(groups.map((g,index)=>index===i?{...g,...patch}:g));
  }
  let preview:ReturnType<typeof buildRespondentProfile>|undefined;
  let error='';
  try{preview=buildRespondentProfile(chapters,title,n?String(n):size,groups)}
  catch(e){error=e instanceof Error?e.message:'Check the category counts.'}
  return <details className="min-w-0 border-y py-1 text-sm [overflow-wrap:anywhere]">
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-primary"><Table2 size={17}/>Build demographic table</summary>
    <fieldset disabled={disabled} className="min-w-0 space-y-3 pb-3">
      <p className="text-muted-foreground">Anonymous totals only. Use one category per record for each characteristic. No demographic data? State that limitation in section 4.1 instead.</p>
      {n?<p className="font-medium">{n} reviewed records{isSimulatedResponseData(chapters,title)?' · Simulation only':''}</p>:
        <label className="block">Records analysed<input className={input} inputMode="numeric" value={size} onChange={e=>{setSize(e.target.value);confirm('')}}/></label>}
      {groups.map((group,i)=>{
        const edit=(index:number,patch:Partial<Characteristic['categories'][number]>)=>update(i,{categories:group.categories.map((r,j)=>j===index?{...r,...patch}:r)});
        return <div className="space-y-2 border-t pt-3" key={i}>
          <div className="flex items-end gap-1">
            <label className="min-w-0 flex-1 font-medium">Characteristic {i+1}<input className={input} value={group.name} maxLength={100} placeholder="Year of study" onChange={e=>update(i,{name:e.target.value})}/></label>
            {groups.length>1&&<Button type="button" variant="ghost" size="icon" title="Remove characteristic" aria-label={'Remove characteristic '+(i+1)} onClick={()=>change(groups.filter((_,j)=>i!==j))}><X/></Button>}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_5rem_2.5rem] gap-1">
            <span>Category</span><span>Frequency</span><span/>
            {group.categories.map((r,j)=><div className="contents" key={j}>
              <input className={input} aria-label={'Characteristic '+(i+1)+' category '+(j+1)} maxLength={80} value={r.label} onChange={e=>edit(j,{label:e.target.value})}/>
              <input className={input} aria-label={'Characteristic '+(i+1)+' frequency '+(j+1)} inputMode="numeric" value={r.frequency} onChange={e=>edit(j,{frequency:e.target.value})}/>
              <Button type="button" variant="ghost" size="icon" title="Remove category" aria-label={'Remove category '+(j+1)} disabled={group.categories.length<=2} onClick={()=>update(i,{categories:group.categories.filter((_,k)=>j!==k)})}><X/></Button>
            </div>)}
            <label className="col-span-2 grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-1">Missing<input className={input} inputMode="numeric" value={group.missing} onChange={e=>update(i,{missing:e.target.value})}/></label>
          </div>
          <Button type="button" variant="outline" disabled={group.categories.length>=40} onClick={()=>update(i,{categories:[...group.categories,{label:'',frequency:''}]})}><Plus/>Add category</Button>
        </div>
      })}
      <Button type="button" variant="outline" disabled={groups.length>=20} onClick={()=>change([...groups,blank()])}><Plus/>Add characteristic</Button>
      {preview?<div className="space-y-2">
        <strong>Table 4.1 preview</strong>
        <div className="max-w-full overflow-x-auto"><table className="w-full text-left tabular-nums">
          <thead><tr>{preview.headers.map(h=><th className="border-b p-2" key={h}>{h}</th>)}</tr></thead>
          <tbody>{preview.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td className="border-b p-2" key={j}>{v}</td>)}</tr>)}</tbody>
        </table></div>
        <p>{preview.narrative}</p><p>{preview.note}</p>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={approved===basis} onChange={e=>confirm(e.target.checked?basis:'')}/>
          I checked the categories and counts against my records.{original?' Replace my current section 4.1 draft.':''}</label>
        <Button type="button" disabled={approved!==basis} onClick={()=>{if(preview&&approved===basis){insert(preview.html);confirm('');status('Table added to the draft. Review and save the section.')}}}>Use table in draft</Button>
      </div>:<p className="text-muted-foreground">{error}</p>}
      {message&&<p role="status">{message}</p>}
    </fieldset>
  </details>;
}
