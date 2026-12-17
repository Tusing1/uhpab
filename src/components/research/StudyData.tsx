import { useEffect, useRef, useState, useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { clean, csv, interpretation, optionText, parseSurvey, questionIndex, summarise, validateQuestion, type Question, type Dataset, type Summary } from '@/lib/studyData';
import { reviewObjectives } from '@/lib/literatureNotes';
import InstrumentBridge from './InstrumentBridge';
import {CollectionPlan} from './CollectionPlan';
import {DirectEntry} from './DirectEntry';
import {gateSignature} from '@/lib/studyData';
import {bridgeQuestionError} from '@/lib/instrumentBridge';
import { BatchReview, type Publish } from './ResponseWorkflow';

type Props={
  openInstrument?:()=>void;
  title:string; type:'proposal'|'report'; publish:Publish;
  chapters:Record<string,any>; disabled:boolean; section:string; component:string;
  save:(items:Question[])=>void; append:(text:string)=>void;
  register:(title:string,key:string,chart:string,summary:Summary,objective:string)=>void;
};
const field='block w-full min-h-11 min-w-0 rounded-md border bg-background p-2 text-base';
const btn='min-h-11 rounded-md border px-3 py-2 font-medium text-primary disabled:opacity-50';
const primary=btn+' bg-primary text-primary-foreground';
function download(name:string,rows:(string|number)[][]){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv(rows)],{type:'text/csv;charset=utf-8'}));
  a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function Workspace({chapters,disabled,section,component,save,append,register,publish,title:topic,type}:Props){
  const questions:Question[]=Array.isArray(chapters._dataQuestions)?chapters._dataQuestions:[];
  const objectives=reviewObjectives(chapters);
  const [editing,edit]=useState('');
  const [gate,setGate]=useState(''),[answer,setAnswer]=useState('');
  const [domain,setDomain]=useState(''),[points,setPoints]=useState('');
  const parent=questions.find(q=>q.code===gate);
  function resetQuestion(){edit('');setPrompt('');setOptions('');setCode('');setKind('category');setGate('');setAnswer('');setDomain('');setPoints('')}
  const [idx,pick]=useState(0);
  const [code,setCode]=useState(''),[prompt,setPrompt]=useState(''),[options,setOptions]=useState('');
  const [kind,setKind]=useState('category'),[column,choose]=useState(0),[missing,setMissing]=useState('');
  const [text,write]=useState(''),[data,set]=useState<Dataset>(),[title,name]=useState('');
  const [chart,display]=useState('table'),[message,tell]=useState(''),[busy,wait]=useState(false);
  const [approved,approve]=useState(false);

  const analysing=section==='chapter4';
  const [manual,setManual]=useState(false);
  const objective=objectives[idx]||'';
  const question=questions.find(q=>clean(q.code)===clean(data?.headers[column]||''));
  const numeric=kind==='number';
  const multiple=kind==='multiple';
  const summary=useMemo(()=>data?summarise(data,column,numeric,missing,question?.options):null,[data,column,numeric,missing,question]);
  const stale=questions.some(q=>validateQuestion(q,questions.filter(x=>x!==q),objectives));
  function select(d:Dataset,n:number){
    const q=questions.find(x=>clean(x.code)===clean(d.headers[n]));
    choose(n);setKind(q&&!q.options.length?'number':'category');pick(q?questionIndex(q,objectives):0);
    name(q?.prompt||d.headers[n]);setMissing('');display('table');approve(false);tell('');
  }
  function load(d:Dataset){
    const n=d.headers.findIndex(h=>clean(h)!=='record_id');
    if(n<0)throw Error('Add an answer column alongside record_id.');
    set(d);select(d,n);write('');
  }
  async function importFile(f:File){
    set(undefined);tell('');wait(true);write('');
    try{
      if(f.size>2000000)throw Error('Use a file below 2 MB.');
      if(/\.xlsx$/i.test(f.name))load((await import('@/lib/surveyWorkbook')).workbook(new Uint8Array(await f.arrayBuffer())));
      else if(/\.(csv|tsv)$/i.test(f.name))load(parseSurvey(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())));
      else throw Error('Use UTF-8 CSV, TSV or .xlsx.');
    }catch(e){tell(e instanceof Error?e.message:'Check your file.')}finally{wait(false)}
  }
  const validTitle=title.trim()&&!/[<>]/.test(title);
  const note=summary?interpretation(summary):'';
  const categories=summary?.rows||[];
  const unsafe=categories.some(r=>r.label.length>100||/[<>]/.test(r.label));
  const canChart=categories.length<=10 && categories.every(r=>r.label.length<=38);
  const conflict=!!missing.trim() && question?.options.some((label,i)=>clean(label)===clean(missing)||String(i+1)===clean(missing));
  const ready=(!question||questionIndex(question,objectives)===idx) && !conflict && approved && !!objective && !!validTitle && !!note && !unsafe && categories.length<=30;
  const objectiveField=<label className="block">Study objective
    <select className={field} value={idx} disabled={!!question} onChange={e=>pick(+e.target.value)}>
      {idx<0 && <option value={-1}>Objective changed</option>}
      {objectives.map((o,i)=><option key={i} value={i}>Objective {i+1}</option>)}
    </select><span>{objective||'Check your Chapter One objectives and question links.'}</span>
  </label>;
  return <fieldset disabled={disabled||busy} className="min-w-0 space-y-3 rounded-xl border p-3 leading-6" onChange={e=>{if((e.target as HTMLInputElement).type!=='checkbox'){approve(false);tell('')}}}>
    {!analysing && <>
      {!editing&&typeof chapters.appendices?.tools==='string'&&<CollectionPlan key={JSON.stringify([chapters.appendices.tools,objectives,questions])} html={chapters.appendices.tools} objectives={objectives} existing={questions} save={save}/>}
      <InstrumentBridge chapters={chapters} disabled={disabled||!!editing} title={topic} type={type} save={save}/>
      <p>Write one neutral question per measure. Include a time period or unit where needed. Pilot the wording before collection.</p>
      {objectiveField}
      <label className="block">Column code<input id="study-column-code" className={field} value={code} placeholder="Q1" maxLength={30} onChange={e=>setCode(e.target.value)}/></label>
      <label className="block">Question<textarea value={prompt} className={field} maxLength={240} onChange={e=>setPrompt(e.target.value)}/></label>
      <label className="block">Answer type<select className={field} value={kind} onChange={e=>{setKind(e.target.value);setDomain('');setPoints('')}}><option value="category">Single choice</option><option value="number">Numeric measurement</option>{!editing&&<option value="multiple">Multiple responses</option>}</select></label>
      {!numeric && <label className="block">Answer labels, one per line<textarea value={options} className={field} maxLength={600} placeholder={'Yes\nNo'} onChange={e=>setOptions(e.target.value)}/></label>}
      {multiple&&<p>Each option becomes a separate column ({code||'Q'}_1, {code||'Q'}_2...). Code Yes as 1 and No as 2. A blank is not a No.</p>}
      <label className="block">Ask this question
        <select className={field} value={gate} onChange={e=>{setGate(e.target.value);setAnswer('')}}>
          <option value="">For everyone</option>
          {questions.slice(0,editing?questions.findIndex(q=>q.code===editing):questions.length).filter(q=>!q.askIf&&!q.paper&&q.options.length).map(q=><option key={q.code} value={q.code}>After {q.code}: {q.prompt}</option>)}
        </select>
      </label>
      {gate&&<label className="block">Only when {gate} equals
        <select className={field} value={answer} onChange={e=>setAnswer(e.target.value)}><option value="">Select the eligible answer</option>
          {parent?.options.map(o=><option key={o}>{o}</option>)}</select>
      </label>}
      {!numeric&&!multiple&&<label className="block">Scoring domain
        <select className={field} value={domain} onChange={e=>{setDomain(e.target.value);setPoints('')}}>
          <option value="">Not scored</option>{['Knowledge','Attitude','Practice'].map(d=><option key={d}>{d}</option>)}
        </select>
      </label>}
      {domain&&<label className="block">Points in answer order (comma-separated)
        <input className={field} value={points} placeholder="1, 0" onChange={e=>setPoints(e.target.value)}/>
        Use the approved key. For reverse scoring, enter points in descending order. Scores are not printed on the participant form.
      </label>}
      <button className={primary} type="button" onClick={()=>{
        const labels=options.split('\n').map(s=>s.trim()).filter(Boolean);
        if(!numeric&&(labels.length<2||new Set(labels.map(clean)).size!==labels.length)){tell('Provide at least two distinct answer labels.');return}
        if(gate&&(!parent||!parent.options.includes(answer))){tell('Choose an eligible answer or ask everyone.');return}
        if(domain&&!/^\s*\d+\s*(,\s*\d+\s*)+$/.test(points)){tell('Enter one whole number per answer, separated by commas.');return}
        const q:Question={code:code.trim(),objective,prompt:prompt.trim(),options:numeric?[]:labels,
          ...(parent?{askIf:{code:gate,answer,signature:gateSignature(parent)}}:{}),
          ...(domain?{score:{domain:domain as NonNullable<Question['score']>['domain'],points:points.split(',').map(Number)}}:{})};
        if(!q.code||!q.prompt){tell('Enter a column code and question.');return}
        const additions=multiple?labels.map((o,i)=>({...q,code:q.code+'_'+(i+1),prompt:q.prompt+' / '+o,options:['Yes','No']})):[q];
        const next=editing?questions.map(x=>x.code===editing?q:x):[...questions,...additions];
        if(next.length>79){tell('Use up to 79 columns.');return}
        for(const item of additions){
          const error=bridgeQuestionError(item,next.filter(x=>x!==item),objectives);
          if(error){tell(error);return}
        }
        if(editing&&questions.some(x=>x.askIf?.code===editing&&(q.code!==editing||q.askIf||gateSignature(q)!==x.askIf.signature))){
          tell('Remove dependent skip rules before changing this question.');return;
        }
        if(editing && !window.confirm('Update this question? Check existing response codes and appendix wording before reusing them.'))return;
        save(next);resetQuestion();tell('Question saved in this draft. Save the project to keep it.');
      }}>{editing?'Update question':'Add question'}</button>
      {editing && <button type="button" className={btn} onClick={resetQuestion}>Cancel edit</button>}
      <p>{objectives.filter((_,i)=>questions.some(q=>questionIndex(q,objectives)===i)).length} of {objectives.length} objectives covered</p>
      {questions.map((q,i)=><div className="rounded-md bg-muted p-2" key={q.code}>
        <strong>{q.code} · {questionIndex(q,objectives)<0?'Review link':'Objective '+(questionIndex(q,objectives)+1)}</strong>
        <p>{q.prompt}</p><p>{optionText(q)}</p>
        {q.score&&<p>{q.score.domain} points: {q.score.points.join(', ')}</p>}
        {!q.paper&&<button type="button" className={btn} disabled={!!editing} onClick={()=>{
          edit(q.code);pick(questionIndex(q,objectives));setCode(q.code);setPrompt(q.prompt);setOptions(q.options.join('\n'));setKind(q.options.length?'category':'number');
          setGate(q.askIf?.code||'');setAnswer(q.askIf?.answer||'');setDomain(q.score?.domain||'');setPoints(q.score?.points.join(', ')||'');
          tell('Edit the question above.');document.getElementById('study-column-code')?.focus();
        }}>Edit {q.code}</button>}
        <button type="button" className={btn} disabled={!!editing} onClick={()=>{if(questions.some(x=>x.askIf?.code===q.code)){tell('Remove dependent skip rules first.');return}if(window.confirm('Remove this question from the codebook? Existing documents will stay unchanged.'))save(questions.filter((_,n)=>n!==i))}}>Remove {q.code}</button>
      </div>)}
      {component==='tools' && !!questions.length && <button type="button" disabled={stale||!!editing} className={btn} onClick={()=>{append(questions.map(q=>q.code+'. '+q.prompt+' — '+optionText(q)).join('\n'));tell('Appended to the draft. Review before saving.')}}>Append questionnaire to tools</button>}
    </>}
    {!!questions.length && <details><summary className="cursor-pointer font-medium">Collection files ({questions.length} questions)</summary>
      <p>Use one anonymous record_id per response. Enter the listed codes, leave missing answers blank and keep these headers.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={stale} onClick={()=>download('responses',[['record_id',...questions.map(q=>q.code)]])}>Blank CSV</button>
        <button type="button" className={btn} onClick={()=>download('codebook',[['Code','Objective','Question','Coding','Domain','Points'],...questions.map(q=>[q.code,q.objective,q.prompt,optionText(q),q.score?.domain||'',q.score?.points.join(', ')||''])])}>Codebook</button>
      </div>
    </details>}
    {analysing && <>
      {!questions.length && <p>For batch results, link your questions in Chapter Three under Research instruments first.</p>}
      <p>Use anonymous responses only. Remove names, contact details and identifying text first. Rows stay in this tab until cleared or you leave this section. Only summaries you add go into the project.</p>
      {!data&&questions.length>0&&<div className="flex flex-wrap gap-2">
        <button type="button" className={manual?primary:btn} aria-pressed={manual} disabled={stale||questions.length>79} onClick={()=>setManual(true)}>Enter questionnaires</button>
        <button type="button" className={!manual?primary:btn} aria-pressed={!manual} onClick={()=>setManual(false)}>Import or paste</button>
      </div>}
      {stale&&<p role="alert">Review the linked questions and objectives in Chapter Three before entering responses.</p>}
      {!stale&&questions.length>0&&questions.length<=79&&<div hidden={!manual||!!data}>
        <DirectEntry key={JSON.stringify(questions)} chapters={chapters} title={topic} publish={publish} backup={grid=>download('anonymous-responses',grid)}/>
      </div>}
      {!data&&(!manual||stale||!questions.length||questions.length>79) && <>
        <label className="block">CSV, TSV or single-sheet Excel (.xlsx)
          <input className={field+' text-sm'} type="file" accept=".csv,.tsv,.xlsx" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importFile(f)}}/>
        </label>
        <label className="block">Or enter responses with a header row
          <textarea className={field+' font-mono'} rows={4} maxLength={2000000} placeholder={'record_id,Q1,Q2\nA01,1,24\nA02,2,32'} value={text} onChange={e=>write(e.target.value)}/>
        </label>
        <button type="button" disabled={!text.trim()} className={btn} onClick={()=>{try{load(parseSurvey(text))}catch(e){tell((e as Error).message)}}}>Check responses</button>
      </>}
      {data && summary && <>
        <div className="flex flex-wrap items-center justify-between gap-2"><strong>{data.rows.length} records · {data.headers.length} columns</strong>
          <button type="button" className={btn} onClick={()=>{set(undefined);name('');setMissing('');approve(false);tell('')}}>Clear data</button></div>
        <p>{data.trimmed} cells trimmed. {data.headers.map(clean).includes('record_id')?'Record codes are unique.':'No record_id column. Check for duplicate responses manually.'}</p>
        {!!questions.length && <BatchReview data={data} chapters={chapters} title={topic} append={component==='objectiveFindings'?append:undefined} publish={(findings,format,origin)=>{
          publish(findings,format,origin);set(undefined);approve(false);setMissing('');tell('Reviewed results added. Save your project, then use these findings in Chapter Four.');
        }}/>}
        <details className="space-y-3 border-t pt-2" open={!questions.length}>
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary">Analyse one column separately</summary>
        <label className="block">Answer column<select className={field} value={column} onChange={e=>select(data,+e.target.value)}>
          {data.headers.map((h,i)=>clean(h)!=='record_id'&&<option key={i} value={i}>{h}</option>)}
        </select></label>
        {question && <p>{optionText(question)}</p>}
        {question?.askIf||question?.paper ? <p>Use Analyse all linked questions to account for skips and excluded codes.</p> : <>
        {question && idx<0 && <p role="alert">Edit this question in Chapter Three to reconnect it to the correct objective.</p>}
        {objectiveField}
        <label className="block">Analysis<select className={field} value={kind} disabled={!!question} onChange={e=>setKind(e.target.value)}>
          <option value="category">Categories · counts and percentages</option><option value="number">Measurement · mean, median and spread</option>
        </select></label>
        <label className="block">Additional missing code (optional)<input className={field} value={missing} onChange={e=>setMissing(e.target.value)}/></label>
        {conflict && <p role="alert">That missing code is a defined answer. Choose a different code.</p>}
        <p>Blank cells and the missing code are excluded. Labels differing only in case are grouped. Use measurement mode only for quantities.</p>
        <div className="rounded-lg bg-muted p-3" role="status">
          <strong>{summary.valid} valid · {summary.missing} missing · {summary.invalid.length} invalid</strong>
          {!!summary.invalid.length?<p>Check data rows {summary.invalid.slice(0,10).join(', ')}. Correct the original and reimport.</p>:
            !summary.valid?<p>No valid responses.</p>:unsafe||categories.length>30?<p>Use short, non-identifying categories (up to 30), or choose measurement mode.</p>:
            <><p>{note||'Check labels for totals or duplicates.'}</p>
              {categories.map(r=><div key={r.label} className="my-2"><p>{r.label} · {r.frequency} ({r.percentage}%)</p>
                <div className="h-2 rounded bg-background"><div className="h-2 rounded bg-teal-600" style={{width:r.percentage+'%'}}/></div></div>)}</>}
        </div>
        {note && !unsafe && categories.length<=30 && <>
          <label className="block">Result title and units<input className={field} maxLength={240} value={title} onChange={e=>name(e.target.value)}/></label>
          {categories.length>1 && <label className="block">Presentation<select className={field} value={canChart?chart:'table'} onChange={e=>display(e.target.value)}>
            <option value="table">Table</option>{canChart&&<><option value="table-bar">Table and bar graph</option><option value="table-pie">Table and pie chart</option></>}
          </select></label>}
          <label className="block"><input type="checkbox" checked={approved} onChange={e=>{e.stopPropagation();approve(e.target.checked)}}/> I checked the coding, denominator and objective. The summary contains no identifying details.</label>
          <button type="button" className={btn} disabled={!ready} onClick={()=>download('summary',[
            ['Objective',objective],['Measure',title],['Valid',summary.valid],['Missing',summary.missing],
            ...(summary.stats?[['Mean',summary.stats.mean],['Median',summary.stats.median],['Minimum',summary.stats.min],['Maximum',summary.stats.max],['Sample SD',summary.stats.sd??'Unavailable']]:
            [['Category','Count','Percent of valid responses'],...categories.map(r=>[r.label,r.frequency,r.percentage])])
          ])}>Download summary CSV</button>
          {categories.length>1 && <button type="button" className={btn} disabled={!ready} onClick={()=>{register(title.trim(),'objective'+(idx+1),canChart?chart:'table',summary,objective);approve(false);tell('Added to the results register. Save the project to keep it.')}}>Add to results register</button>}
          <button type="button" className={primary} disabled={!ready} onClick={()=>{append('Objective '+(idx+1)+' — '+title.trim()+'. '+note);approve(false);tell('Summary appended to this draft. Review before saving.')}}>Append summary to this section</button>
        </>}
        </>}
        </details>
      </>}
    </>}
    <p role="status">{busy?'Reading file…':message}</p>
  </fieldset>;
}
export default function StudyData(props:Props){
  const { projectId } = useParams();
  const { hash } = useLocation();
  const responses = props.type === 'report' && props.section === 'chapter4';
  const fromDefence = responses && props.component === 'objectiveFindings' && hash === '#analyse-responses';
  const panel = useRef<HTMLDetailsElement>(null);
  const [opened,show]=useState(fromDefence);
  useEffect(() => {
    if (!fromDefence || !panel.current) return;
    panel.current.open = true;
    const frame = requestAnimationFrame(() => {
      panel.current?.querySelector('summary')?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [fromDefence]);
  return <details ref={panel} id={responses ? 'analyse-responses' : undefined} className="max-w-full scroll-mt-24 text-sm [overflow-wrap:anywhere]" onToggle={e=>{if(e.currentTarget.open)show(true)}}>
    <summary className="cursor-pointer font-medium text-primary">{props.section==='chapter4'?'Analyse responses':'Build questionnaire'}</summary>
    {responses && projectId && <div className="mb-3 flex flex-wrap items-center gap-x-4">
      <Link className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline"
        to={'/defence-slides?' + new URLSearchParams({ report: projectId })}>
        <ArrowLeft aria-hidden="true" size={16} />{fromDefence ? 'Back to report defence' : 'Report defence'}
      </Link>
      <span className="text-muted-foreground">Save reviewed results before returning to slides.</span>
    </div>}
    {opened && props.section==='chapter4' && props.openInstrument && !props.chapters._dataQuestions?.length &&
      <div className="my-2 border-l-2 border-primary pl-3">
        <p>For a response file, link its columns to questions first. For manual totals, use Enter category counts manually.</p>
        <button type="button" className={btn} disabled={props.disabled} onClick={props.openInstrument}>Set up questions in Chapter Three</button>
      </div>}
    {opened&&<Workspace {...props}/>}
  </details>;
}
