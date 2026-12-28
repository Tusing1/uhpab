import {useMemo,useState} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {getComponentContent} from '@/lib/studentContent';
import {savedSurveyDefinitions} from '@/lib/surveyStudy';
import {instrumentCountPreview} from '@/lib/manuscriptReadiness';
import {paragraphs} from '@/lib/researchSynthesis';
import {abbreviationEntries,instrumentDefinitions,budgetPage,schedulePage,termPage,type PreparedPage} from '@/lib/manuscriptReadiness';

type Props={chapters:Record<string,unknown>;proposal:boolean;disabled:boolean;insert:(page:PreparedPage)=>void;correctCount:()=>void};
const labels={definitions:'Operational definitions',acronyms:'Abbreviations',budget:'Budget (UGX)',workPlan:'Work plan'};
const fields={
  definitions:['Term','Meaning in this study'],acronyms:['Abbreviation','Full meaning'],
  budget:['Item','Quantity','Unit rate (UGX)','Purpose'],workPlan:['Activity','First month','Last month']
};
type Page=PreparedPage['id'];
function initial(chapters:Props['chapters'],id:Page){
  const entries=id==='acronyms'?abbreviationEntries(chapters):id==='definitions'?
    (chapters._surveyPlan?savedSurveyDefinitions(chapters):instrumentDefinitions(chapters)):[];
  return entries.length?entries.map(x=>[x.term,x.meaning]):[fields[id].map(()=>'')];
}
function prepare(id:Page,rows:string[][]){
  if(id==='budget')return budgetPage(rows.map(([item,quantity,rate,reason])=>({item,quantity,rate,reason})));
  if(id==='workPlan')return schedulePage(rows.map(([task,start,end])=>({task,start,end})));
  return termPage(id,rows.map(([term,meaning])=>({term,meaning})));
}
export function ManuscriptPages({chapters,proposal,disabled,insert,correctCount}:Props){
  const correction=useMemo(()=>instrumentCountPreview(chapters),[chapters]);
  const [id,setId]=useState<Page>('definitions');
  const [drafts,setDrafts]=useState<Partial<Record<Page,string[][]>>>({});
  const rows=useMemo(()=>drafts[id]??initial(chapters,id),[chapters,id,drafts]);
  const section=id==='budget'||id==='workPlan'?'appendices':'preliminaryPages';
  const filled=!!getComponentContent(chapters,section,id).trim();
  const change=(next:string[][])=>setDrafts({...drafts,[id]:next});
  let page:PreparedPage|undefined,reason='';
  try{page=prepare(id,rows)}catch(error){reason=error instanceof Error?error.message:'Check the entries.'}
  return <details className="min-w-0 text-sm">
    <summary className="cursor-pointer font-medium text-primary">Complete manuscript</summary>
    <fieldset disabled={disabled} className="my-3 min-w-0 max-w-4xl space-y-4">
      {correction&&<details>
        <summary className="cursor-pointer py-2 font-medium">Review questionnaire count</summary>
        <p className="my-2">{paragraphs(correction).join(' ')}</p>
        <Button type="button" variant="outline" onClick={correctCount}>Update instrument description</Button>
      </details>}
      <label className="block font-medium">Page
        <select className="mt-1 block min-h-11 w-full rounded border bg-background px-3 sm:max-w-sm" value={id} onChange={e=>setId(e.target.value as Page)}>
          {(Object.keys(labels) as Page[]).filter(k=>proposal||k==='acronyms'||k==='definitions').map(k=><option key={k} value={k}>{labels[k]}</option>)}
        </select>
      </label>
      {filled?<p role="status">Already written. Open {labels[id]} in the editor to make changes.</p>:<>
        {id==='definitions'&&<p>Check suggested terms against the questionnaire, including the recall period and how each response is measured.</p>}
        {id==='acronyms'&&<p>Confirm each meaning in context and remove any entries that are not abbreviations.</p>}
        {id==='workPlan'&&<p>Schedule permissions before data collection, and analysis before dissemination.</p>}
        {rows.map((row,i)=><div className="flex flex-wrap items-end gap-2 border-b pb-3" key={id+i}>
          {row.map((value,j)=><label className={'min-w-0 grow '+(j===0||fields[id].length>2?'basis-32':'basis-72')} key={j}>{fields[id][j]}
            <input className="mt-1 block min-h-11 w-full min-w-0 rounded border bg-background px-2" value={value}
              type={id==='workPlan'&&j?'month':'text'} inputMode={id==='budget'&&(j===1||j===2)?'numeric':undefined}
              onChange={e=>change(rows.map((r,n)=>i===n?r.map((v,k)=>k===j?e.target.value:v):r))}/>
          </label>)}
          <Button variant="ghost" type="button" size="icon" title="Remove row" aria-label={'Remove row '+(i+1)} onClick={()=>change(rows.filter((_,n)=>i!==n))}><Trash2 className="size-4"/></Button>
        </div>)}
        <Button type="button" variant="outline" onClick={()=>change([...rows,fields[id].map(()=>'')])}><Plus className="mr-1 size-4"/>Add row</Button>
        {page?<div className="prose min-w-0 max-w-full overflow-x-auto text-sm [overflow-wrap:anywhere] [&_td]:border [&_td]:p-2 [&_th]:p-2" dangerouslySetInnerHTML={{__html:page.html}}/>:<p role="status">{reason}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={!page} onClick={()=>{if(page)insert(page)}}>Insert draft</Button>
          <span className="text-muted-foreground">Only inserted pages are included when you save.</span>
        </div>
      </>}
    </fieldset>
  </details>;
}
