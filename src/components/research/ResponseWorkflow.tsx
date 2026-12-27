import {lazy, Suspense, useMemo, useState} from 'react';
const StatisticalStudio=lazy(()=>import('./StatisticalStudio'));
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { triggerBrowserDownload, sanitizeFileName } from '@/lib/download';
import { reviewObjectives } from '@/lib/literatureNotes';
import { responseBatch } from '@/lib/responseBatch';
import { exportFailure } from '@/lib/writingFailure';
import { analysisBasis, analysisState, currentAnalysis, canChart, isSimulatedResponseData, type Finding, type Presentation, type ResponseDataOrigin } from '@/lib/responseAnalysis';
import type { Dataset } from '@/lib/studyData';

type Chapters=Record<string,any>;
export type Publish=(items:Finding[],format:Presentation,origin:ResponseDataOrigin)=>void;
export function BatchReview({data,chapters,title,publish,append}:{data:Dataset;chapters:Chapters;title:string;publish:Publish;append?:(text:string)=>void}){
  const locked=isSimulatedResponseData(chapters,title);
  const [source,setSource]=useState<ResponseDataOrigin|''>('');
  const origin=locked?'simulated':source;
  const [missing,setMissing]=useState('');
  const [format,setFormat]=useState<Presentation>('table');
  const [approval,approve]=useState('');
  const [error,setError]=useState('');
  const batch=useMemo(()=>responseBatch(chapters,data,missing),[chapters,data,missing]);
  const signature=JSON.stringify([analysisBasis(chapters),missing,format,origin,batch.findings]);
  const codes=new Set(batch.findings.map(f=>f.number));
  const objectives=reviewObjectives(chapters);
  return <section className="space-y-3 border-y py-4">
    <h4 className="font-semibold">Analyse all linked questions</h4>
    <label className="block">Missing value for all columns (optional)
      <input className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3" maxLength={25} placeholder="Blank cells are already excluded" value={missing} onChange={e=>{setMissing(e.target.value);approve('')}}/>
    </label>
    {batch.errors.length>0 && <ul role="alert" className="list-disc pl-5 text-destructive">{batch.errors.map((v,i)=><li key={i}>{v}</li>)}</ul>}
    {batch.warnings.map((v,i)=><p className="text-amber-900" key={i}>{v}</p>)}
    {!!batch.findings.length && <>
      {locked ? <p className="font-medium text-warning-foreground">Simulated responses only. Use a separate project for collected responses.</p> :
        <label className="block">Response source
          <select required className="mt-1 block min-h-11 w-full rounded-md border bg-background px-2"
            value={source} onChange={e=>{setSource(e.target.value as ResponseDataOrigin);approve('')}}>
            <option value="">Choose the source of this batch</option>
            <option value="collected">Collected responses</option>
            <option value="simulated">Simulated responses</option>
          </select>
        </label>}
      {!locked && source==='simulated' && <p className="text-sm">Applying these results permanently marks this project and its copies as simulated.</p>}
      <p>{codes.size} of {objectives.length} objectives represented. {data.rows.length} response records.</p>
      {objectives.map((o,i)=><div className="border-l-2 border-primary/40 pl-3" key={i}>
        <strong>Objective {i+1}</strong> · {o}
        {!codes.has(i+1) && <p className="text-amber-900">No matching measure. This objective remains unanswered.</p>}
        {batch.findings.filter(f=>f.number===i+1).map(f=><div className="my-2" key={f.code}>
          <p className="font-medium">{f.code} · {f.measure}</p>
          <p>{f.summary}</p>
          {f.rows.map(r=><div key={r.label} className="flex justify-between gap-3"><span>{r.label}</span><span className="shrink-0 tabular-nums">{r.frequency} ({r.percentage}%)</span></div>)}
        </div>)}
      </div>)}
      {!chapters._dataQuestions.some((q:{paper?:unknown})=>q.paper)&&<Suspense fallback={<p role="status">Loading statistics...</p>}>
        <StatisticalStudio key={JSON.stringify([analysisBasis(chapters),missing])} questions={chapters._dataQuestions} data={data} missing={missing} append={append}/>
      </Suspense>}
      {batch.findings.some(canChart) && <label className="block">Display for eligible categories
        <select className="mt-1 block min-h-11 w-full rounded-md border bg-background px-2" value={format} onChange={e=>{setFormat(e.target.value as Presentation);approve('')}}>
          <option value="table">Tables only</option><option value="bar">Tables and bar graphs</option><option value="pie">Tables and pie charts</option>
        </select>
      </label>}
      {chapters._responseAnalysis && <p className="text-amber-900">This replaces the previous batch of tables and figures. Manual results and chapter text stay unchanged. Recheck earlier conclusions and table numbers.</p>}
      <label className="flex items-start gap-2"><input className="mt-1 h-4 w-4 shrink-0" type="checkbox" checked={approval===signature}
        onChange={e=>approve(e.target.checked?signature:'')}/>I checked the coding, totals, missing values and objective links. These summaries contain no identifying details.</label>
      <Button type="button" disabled={!origin||approval!==signature} onClick={()=>{
        if(!origin)return;
        try{publish(batch.findings,format,origin);approve('');setError('')}catch(e){setError(e instanceof Error?e.message:'Check the summaries.')}
      }}>Apply reviewed results</Button>
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}

export function ResultsJourney({chapters,title,disabled,open,unsaved,expanded}:{chapters:Chapters;title:string;disabled:boolean;unsaved:boolean;expanded?:boolean;open:(s:string,id:string)=>void}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [confirmed,confirm]=useState('');
  const simulated=isSimulatedResponseData(chapters,title);
  const snapshot=JSON.stringify([title,simulated,chapters._responseAnalysis?.register,chapters.chapter4,chapters.chapter5]);
  const results=currentAnalysis(chapters);
  const objectives=reviewObjectives(chapters);
  const stale=analysisState(chapters)==='stale';
  const five=['introduction','discussionOfFindings','recommendations','conclusions','implicationsToNursingPractice']
    .filter(key=>typeof chapters.chapter5?.[key]==='string'&&chapters.chapter5[key].replace(/<[^>]*>|&nbsp;/g,'').trim());
  async function exportFindings(format:'docx'|'pdf',discussion=false){
    setBusy(true);setMessage('Preparing report extract...');
    try{
      const {buildTemplateDocx}=await import('@/lib/api');
      const doc=await buildTemplateDocx('report',{title,chapters},discussion?{chapterKey:'chapter5',sectionIds:five}:{chapterKey:'chapter4',sectionIds:['objectiveFindings']});
      let file=doc;
      if(format==='pdf'){
        const fonts=await import('@/lib/manuscriptPdfFonts');
        if(!fonts.manuscriptFontsReady())await fonts.configureBundledFonts();
        const {createManuscriptPdf}=await import('@/lib/manuscriptPdf');
        file=await createManuscriptPdf(doc,title,setMessage,undefined,true);
      }
      const url=URL.createObjectURL(file);
      triggerBrowserDownload(url,sanitizeFileName(title).slice(0,85)+(discussion?'-chapter-five.':'-findings.')+format);
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setMessage('Download requested. Check Downloads for the report extract.');
    }catch(e){setMessage(exportFailure(e,'Could not export findings.'))}
    finally{setBusy(false)}
  }
  async function download(){
    setBusy(true);setMessage('Preparing report defence...');
    try {
      const {buildReportDefence}=await import('@/lib/reportDefence');
      const file=await buildReportDefence(title,chapters);
      const url=URL.createObjectURL(file);
      triggerBrowserDownload(url,sanitizeFileName(title).slice(0,85)+'-report-defence.pptx');
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setMessage('Download requested. Check Downloads for the report defence.');
    }catch(error){setMessage(exportFailure(error,'Unable to prepare the report presentation.'))}
    finally{setBusy(false)}
  }
  return <details open={expanded} className="min-w-0 text-sm [overflow-wrap:anywhere]">
    <summary className="cursor-pointer font-medium text-primary">Results and report defence{simulated?' · Simulated data only':''}{stale?' · Review required':''}</summary>
    <div className="space-y-3 py-2">
      {stale && <p role="alert">Study details or registered results changed. Recheck your response file in Chapter Four before using these findings.</p>}
      {objectives.map((o,i)=>{
        const measures=results.filter(f=>f.number===i+1);
        return <div className="border-l-2 border-primary/40 pl-3" key={i}>
          <p className="font-semibold">Objective {i+1} · {measures.length ? measures.length+' reviewed measures':'No reviewed responses'}</p>
          <p>{o}</p>
          {measures.map(f=><p className="mt-1" key={f.code}>{f.code}: {f.measure} {f.summary}</p>)}
        </div>
      })}
      <div className="flex flex-wrap gap-2">
        {[
          ['chapter3','researchInstruments','Questions'],
          ['chapter4','objectiveFindings','Findings'],
          ['chapter5','discussionOfFindings','Discussion'],
          ['chapter5','recommendations','Recommendations'],
          ['chapter5','conclusions','Conclusions'],
          ['chapter5','implicationsToNursingPractice','Professional implications'],
        ].map(([s,id,label])=><Button key={id} type="button" disabled={disabled||busy} variant="outline" onClick={()=>open(s,id)}>{label}</Button>)}
      </div>
      {!results.length ? <p>In Chapter Four, open Analyse responses and apply a reviewed batch to prepare slides.</p> : <>
        {unsaved && <p role="status">Save the current draft before downloading findings or slides.</p>}
        <h4 className="font-semibold">4.2 Findings by objective</h4>
        {!chapters.chapter4?.objectiveFindings?.trim() ? <p>Write the findings by objective before downloading this section.</p> :
          <div className="flex flex-wrap gap-2">
            {(['docx','pdf'] as const).map(format=><Button key={format} type="button" variant="outline" disabled={disabled||busy||unsaved} onClick={()=>exportFindings(format)}>
              <Download size={16} className="mr-2"/>Findings {format.toUpperCase()}
            </Button>)}
          </div>}
        {!!five.length&&<>
          <h4 className="font-semibold">Chapter Five · {five.length} of 5 sections written</h4>
          <p>Only sections with text are included.</p>
          <div className="flex flex-wrap gap-2">{(['docx','pdf'] as const).map(format=>
            <Button key={format} type="button" variant="outline" disabled={disabled||busy||unsaved} onClick={()=>exportFindings(format,true)}>
              <Download size={16} className="mr-2"/>Chapter Five {format.toUpperCase()}
            </Button>)}</div>
        </>}
        <label className="flex items-start gap-2"><input type="checkbox" disabled={unsaved} className="mt-1 shrink-0"
          checked={confirmed===snapshot} onChange={e=>confirm(e.target.checked?snapshot:'')}/>
          I checked these summaries against the saved Chapter Five text. Slides include the measures above and available discussion, conclusions and recommendations.</label>
        <Button type="button" className="h-auto min-h-11 max-w-full gap-2 whitespace-normal" disabled={disabled||unsaved||busy||confirmed!==snapshot} onClick={download}>
          {busy?<Loader2 className="animate-spin" size={16}/>:<Download size={16}/>} {busy?'Preparing slides':'Download report defence'}
        </Button></>}
      {message && <p role="alert">{message}</p>}
    </div>
  </details>;
}
