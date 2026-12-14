import {useMemo,useRef,useState} from 'react';
import {Download,ChartNoAxesColumn} from 'lucide-react';
import {triggerBrowserDownload} from '@/lib/download';
import {analyse,type Mode,type Output} from '@/lib/surveyStatistics';
import {csv,type Question,type Dataset} from '@/lib/studyData';

const input='mt-1 min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base';
const button='inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 py-2 text-primary disabled:opacity-50';
function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob);
  triggerBrowserDownload(url,name);
  window.setTimeout(()=>URL.revokeObjectURL(url),60000);
}

function Results({result,append}:{result:Output;append?:(s:string)=>void}){
  const graph=useRef<SVGSVGElement>(null);
  const [reviewed,setReviewed]=useState(false);
  const [added,setAdded]=useState(false);
  const bars=result.bars;
  const height=64+bars.length*36;
  const [page,show]=useState(0);
  return <div className="min-w-0 space-y-3">
    <h5 className="font-semibold">{result.title}</h5>
    <p>{result.summary}</p>
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Analysis table">
      <table className="w-full text-left text-sm tabular-nums">
        <thead><tr>{result.headers.map((v,i)=><th key={i} className="min-w-24 bg-muted p-2" scope="col">{v}</th>)}</tr></thead>
        <tbody>{result.cells.slice(page*15,page*15+15).map((row,i)=><tr key={i} className="border-b">
          {row.map((v,j)=><td className="p-2" key={j}>{v}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {result.cells.length>15&&<div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} disabled={!page} onClick={()=>show(page-1)}>Previous</button>
      {page+1} / {Math.ceil(result.cells.length/15)}
      <button type="button" className={button} disabled={(page+1)*15>=result.cells.length} onClick={()=>show(page+1)}>Next</button>
    </div>}
    {bars.length<=24&&<div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Percentage chart">
      <svg ref={graph} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={result.title+' percentages'}
        viewBox={'0 0 640 '+height} style={{width:'100%',minWidth:490}} fontFamily="Arial, sans-serif" fill="#162e39">
        <rect width="640" height={height} fill="white"/>
        <text x="12" y="25" fontSize="16" fontWeight="bold">{result.title} (%)</text>
        {bars.map((b,i)=><g key={i} transform={'translate(0 '+(42+36*i)+')'}>
          <title>{b.label}</title>
          <text x="12" y="16" fontSize="14">{b.label.length>24?b.label.slice(0,21)+'...':b.label}</text>
          <rect x="222" width="335" height="19" fill="#eef3f5"/>
          <rect x="222" width={335*b.percent/100} height="19" fill="#116d70"/>
          <text x="625" y="16" textAnchor="end" fontSize="14">{b.percent}%</text>
        </g>)}
      </svg>
    </div>}
    {result.notes.map((v,i)=><p key={i} className="text-muted-foreground">{v}</p>)}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={()=>download(new Blob([csv([[result.title],[result.summary],result.headers,...result.cells,...result.notes.map(n=>[n])])],{type:'text/csv;charset=utf-8'}),'analysis.csv')}><Download size={16}/>Summary CSV</button>
      {bars.length<=24&&<button type="button" className={button} onClick={()=>{
        if(graph.current)download(new Blob([new XMLSerializer().serializeToString(graph.current)],{type:'image/svg+xml'}),'analysis.svg');
      }}><Download size={16}/>Chart SVG</button>}
    </div>
    {append?<><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={reviewed} disabled={added} onChange={e=>setReviewed(e.target.checked)}/>
      I checked the selected items, coding, exclusions and interpretation. This summary contains no identifiers.</label>
      <button type="button" className={button} disabled={!reviewed||added} onClick={()=>{append(result.summary);setAdded(true)}}>{added?'Added to draft':'Append analysis to findings'}</button>
      <p className="text-muted-foreground">This adds text only. Save the draft and recheck it if your data change.</p></>:
      <p>To append an analysis, open Objective findings and load the responses there.</p>}
  </div>;
}

export default function StatisticalStudio({questions,data,missing,append}:{
  questions:Question[];data:Dataset;missing:string;append?:(text:string)=>void
}){
  const [mode,change]=useState<Mode>('Cross-tabulation');
  const [selected,pick]=useState<string[]>([]);
  const [independent,confirm]=useState(false);
  const cross=mode==='Cross-tabulation',multi=mode==='Multiple responses';
  const eligible=questions.filter(q=>cross?q.options.length>1:multi?q.options.map(s=>s.toLowerCase()).join('/')==='yes/no':q.score?.domain===mode);
  const items=cross||multi?selected.flatMap(code=>eligible.filter(q=>q.code===code)):eligible;
  const signature=JSON.stringify([mode,selected,independent]);
  const result=useMemo(()=>{
    if(items.length<2)return null;
    try{return analyse(mode,items,data,missing,independent)}
    catch(e){return e instanceof Error?e.message:'Check your response coding.'}
  },[questions,data,missing,mode,selected,independent]);
  return <details className="min-w-0 space-y-3 border-y py-2">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold text-primary"><ChartNoAxesColumn className="mr-2 inline" size={18}/>Statistical analysis</summary>
    <p>Use before applying the batch. Only complete responses for the selected items are included.</p>
    <label className="block">Analysis method<select className={input} value={mode} onChange={e=>{change(e.target.value as Mode);pick([]);confirm(false)}}>
      <option>Cross-tabulation</option><option>Multiple responses</option>
      <option value="Knowledge">Knowledge score</option><option value="Attitude">Attitude score</option><option value="Practice">Practice score</option>
    </select></label>
    {cross?<p>Select the row variable first, then the column variable. Bars compare the first column category across rows.</p>:
      multi?<p>Select the Yes/No columns from one multiple-response question. Percentages use respondents, not selections.</p>:
      <p>All scored {mode.toLowerCase()} items are summed. Check each key against your approved instrument. No cut-off is assumed.</p>}
    {eligible.length<2&&<p role="status">At least two eligible questions are needed. Check the question types and scoring in Chapter Three.</p>}
    {eligible.map(q=><label key={q.code} className="flex min-h-11 items-start gap-2">
      {(cross||multi)&&<input type="checkbox" className="mt-1 size-4 shrink-0" checked={selected.includes(q.code)}
        disabled={cross&&selected.length===2&&!selected.includes(q.code)} onChange={e=>{confirm(false);pick(e.target.checked?[...selected,q.code]:selected.filter(v=>v!==q.code))}}/>}
      <span>{q.code}: {q.prompt}{!cross&&!multi&&' · '+q.options.map((o,i)=>o+' = '+q.score!.points[i]).join('; ')}</span>
    </label>)}
    {cross&&items.length===2&&<label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={independent} onChange={e=>confirm(e.target.checked)}/>
      Run a test of association. My analysis plan supports this comparison and the records are independent, unweighted and not clustered.</label>}
    {typeof result==='string'?<p role="alert">{result}</p>:result&&<Results key={signature} result={result} append={append}/>}
  </details>;
}
