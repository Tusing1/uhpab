import MethodReview from './MethodReview';
import {useState} from 'react';
import {BookOpenCheck, ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {comparisonChoices} from '@/lib/objectiveWriting';
import {reviewObjectives} from '@/lib/literatureNotes';
import {assembleReport,reportPrerequisites,reportRequest,fields,readReportText,needsReportWriting,type ReportText} from '@/lib/fullReport';
import {paragraphs,resultSentence} from '@/lib/researchSynthesis';
import {comparisonIssue,reportReadiness,simulationRequired,type Comparison,type ReportContext} from '@/lib/fullReport';
import {currentAnalysis} from '@/lib/responseAnalysis';
import {extractResearchCitations} from '@/lib/researchCitations';
import {useAuth} from '@/contexts/AuthContext';
import {studentWriting} from '@/lib/studentWriting';

type Draft=ReturnType<typeof assembleReport>;
type Props=ReportContext & {onNavigate?:(section:string,key:string)=>void;title:string;chapters:Record<string,any>;disabled:boolean;save:(draft:Draft)=>Promise<void>};
export default function FullReport(props:Props){
  const [open,toggle]=useState(false);
  return <details className="group/report rounded-lg border bg-card px-4 text-sm" onToggle={e=>{if(e.currentTarget.open)toggle(true)}}>
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-primary"><BookOpenCheck size={18}/>Draft full report<ChevronDown className="ml-auto" size={16}/></summary>
    {open&&<><MethodReview {...props}/><Builder {...props}/></>}
  </details>
}
function Builder({title,chapters,disabled,save,course,responseDataOrigin,onNavigate}:Props){
  const {user}=useAuth();
  const project={course:course||user?.className,responseDataOrigin};
  const simulated=simulationRequired(title,chapters,project);
  const [requested,setMode]=useState('');
  const mode=simulated?'simulation':requested;
  const [methods,setMethods]=useState('');
  const [selected,choose]=useState<Comparison[]>([]);
  const results=currentAnalysis(chapters);
  const readiness=reportReadiness(title,chapters);
  function jump(section:string,key:string,label:string){
    const style='inline-flex min-h-11 items-center text-left text-primary underline underline-offset-4';
    if(onNavigate||disabled||busy||edit)return <button type="button" className={style+' disabled:opacity-60'} disabled={busy||disabled||!!edit} onClick={()=>onNavigate?.(section,key)}>{label}</button>;
    return <a className={style} href={'?'+new URLSearchParams({section,component:key})}>{label}</a>;
  }
  const [approved,confirm]=useState('');
  const [preview,setPreview]=useState<{draft:Draft;basis:string;provider:string}|null>(null);
  const [edit,setEdit]=useState<{text:ReportText;basis:string;provider:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,status]=useState('');
  const missing=reportPrerequisites(chapters);
  const sources=comparisonChoices(chapters), objectives=reviewObjectives(chapters);
  const basis=JSON.stringify([project,title,chapters,mode,selected,methods]);
  const needsMethods=mode==='actual'&&!paragraphs(chapters.preliminaryPages?.abstract).length;
  const comparisons=objectives.map((objective,i)=>{
    const items=results.filter(f=>f.number===i+1);
    const choice=selected[i]||{code:'',sentence:'',measure:'',population:'',rationale:''};
    const lead=items.find(f=>f.code===choice.code);
    const source=sources.find(s=>s.sentence===choice.sentence);
    const issue=!lead?'Choose the main measure.':!source?'Choose a Chapter Two statement.':comparisonIssue(objective,lead.measure,choice);
    function update(change:Partial<Comparison>){
      choose(previous=>{const next=previous.slice();next.length=objectives.length;next[i]={...choice,...change};return next});
    }
    return {objective,items,choice,lead,source,issue,update};
  });
  const ready=!!mode&&(!needsMethods||methods.trim().length>=15)&&comparisons.every(c=>!c.issue);
  function validate(input:NonNullable<typeof edit>){
    try{
      const draft=assembleReport(title,chapters,mode==='simulation',selected,JSON.stringify(input.text),methods,project);
      setPreview({...input,draft});
      status(draft.changes.length?'':'All sections already contain text.');
    }catch(e){status((e instanceof Error?e.message:'Review the wording.')+' Nothing saved.')}
  }
  async function run(){
    setBusy(true);status('Preparing the report from reviewed results...');
    try{
      const response=await studentWriting(reportRequest(title,chapters,mode==='simulation',selected,project));
      const input={text:readReportText(response.text!,objectives.length),basis,provider:response.provider||'Writing service'};
      setEdit(input);
      validate(input);
    }catch(e){status((e instanceof Error?e.message:'Draft failed.')+' Nothing saved.')}
    finally{setBusy(false)}
  }
  return <section className="min-w-0 space-y-3 py-4 [overflow-wrap:anywhere]">
    <p>Fill empty sections only. Existing chapters, results, references and appendices stay in place. Check the methods against what actually happened before submission.</p>
    {disabled&&<p>Finish editing and save the current section first.</p>}
    <details className="border-y py-1">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Abstract &amp; Chapters Four and Five: {readiness.writing.filter(w=>w.written).length}/{readiness.writing.length} written · {readiness.writing.filter(w=>w.reviewed).length} reviewed</summary>
      {readiness.writing.map(({section,key,written,reviewed})=><div key={section+key} className="flex flex-wrap items-center justify-between gap-x-3 border-t">
        {jump(section,key,(section==='preliminaryPages'?'':section.slice(-1)+' · ')+key.replace(/([A-Z])/g,' $1').replace('implications To Nursing Practice','Professional implications'))}
        <span>{reviewed?'Reviewed':written?'Written':'Needs writing'}</span>
      </div>)}
    </details>
    <div className="flex flex-wrap gap-x-4">
      {/no demographic profile has been inferred/i.test(chapters.chapter4?.demographicCharacteristics || '') &&
        jump('chapter4','demographicCharacteristics','4.1 · Response totals only. Confirm whether demographics were collected.')}
      {readiness.evidence.map(({section,key,attached})=><span key={key}>{jump(section,key,(key==='similarityReport'?'Similarity report':'Ethics evidence')+(attached?' · Attachment recorded':' · No attachment'))}</span>)}
      {jump(readiness.approval.section,readiness.approval.key,'Awaiting supervisor approval')}
    </div>
    <p className="text-xs text-muted-foreground">Keep original evidence and signed approvals separately. A written section is not proof of approval. If uploads are unavailable, include the supporting files with your submission.</p>
    {missing.length?<div><strong>Complete first</strong><ul>{missing.map(m=>{
      const [section,key]=m.includes('.')?m.split('.'):m.startsWith('Reviewed')?['chapter4','objectiveFindings']:['chapter2','body'];
      return <li key={m}>{jump(section,key,m.replace('.',' · ').replace(/([a-z])([A-Z0-9])/g,'$1 $2'))}
        {m.startsWith('A Chapter')&&<> · {jump('references','content','References')}</>}</li>
    })}</ul></div>:!needsReportWriting(chapters)?
      <p role="status">Draft sections are filled. Check the review and evidence statuses before export.</p>:<>
      <fieldset disabled={busy||!!edit} className="min-w-0 space-y-3">
        <label className="block font-medium">Response type
          <select className="mt-1 block min-h-11 w-full rounded border bg-background px-2" value={mode} onChange={e=>setMode(e.target.value)}>
            <option value="">Select response type</option><option value="simulation">Simulated data only</option>
            {!simulated&&<option value="actual">Collected responses</option>}
          </select>
        </label>
        {needsMethods&&<label className="block">Verified methods for the abstract
          <textarea className="mt-1 block w-full rounded-md border bg-background p-3" rows={3} maxLength={400} value={methods}
            placeholder="Design, setting, actual sample and collection method" onChange={e=>setMethods(e.target.value)}/>
          <span className="text-xs text-muted-foreground">Added locally. Not sent to the writing provider.</span>
        </label>}
        <p>Professional implications: {project.course||'Health profession practice'} · UHPAB report guide</p>
        {comparisons.map(({objective,items,choice,lead,source,issue,update},i)=><fieldset key={i} className="min-w-0 space-y-2 border-t py-3">
          <legend className="font-semibold">Objective {i+1}: {objective}</legend>
          <label className="block">Main measure for the abstract and discussion
            <select className="block min-h-11 w-full rounded border bg-background px-2" value={lead?.code||''} onChange={e=>update({code:e.target.value,rationale:''})}>
              <option value="">Choose a reviewed measure</option>
              {items.map(f=><option key={f.code} value={f.code}>{f.code}: {f.measure}</option>)}
            </select>
          </label>
          <label className="block">Chapter Two evidence
            <select className="block min-h-11 w-full rounded border bg-background px-2" value={source?.sentence||''} onChange={e=>update({sentence:e.target.value,population:'',measure:'',rationale:''})}>
              <option value="">Choose a cited statement</option>
              {sources.map((s,j)=><option key={j} value={s.sentence}>{s.sentence}</option>)}
            </select>
          </label>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {lead&&<p className="min-w-0 border-l-2 border-primary pl-2">{lead.code}: {lead.measure} {resultSentence(lead)}</p>}
            {source&&<div className="min-w-0 space-y-2">
              <p>Source · {extractResearchCitations(source.sentence)[0].year}: {source.sentence}</p>
              <p className="text-xs text-muted-foreground">{source.reference}</p>
              {(['population','measure'] as const).map(k=><label key={k} className="block">Source {k}
                <input className="block min-h-11 w-full rounded border bg-background px-2" value={choice[k]} maxLength={160} onChange={e=>update({[k]:e.target.value})}/>
              </label>)}
            </div>}
          </div>
          {lead&&source&&<label className="block">Why are these measures comparable? Include a limitation.
            <textarea className="block w-full rounded border bg-background p-2" rows={3} maxLength={500} value={choice.rationale} onChange={e=>update({rationale:e.target.value})}/>
          </label>}
          {issue&&<p className="text-muted-foreground">{issue}</p>}
        </fieldset>)}
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" disabled={!ready} checked={approved===basis} onChange={e=>confirm(e.target.checked?basis:'')}/>I checked each comparison and agree to send the course, title, objectives, selected literature, comparison details and anonymous item summaries to the writing provider. One request.</label>
      </fieldset>
      {edit&&!preview?<div className="space-y-3">
        <strong>{edit.provider} · Review wording</strong>
        <p role="alert">{basis!==edit.basis?'Project changed. Discard this draft.':message}</p>
        <label className="block">Aim<textarea className="block w-full rounded border p-2" rows={3} value={edit.text.aim} onChange={e=>setEdit({...edit,text:{...edit.text,aim:e.target.value}})}/></label>
        {edit.text.objectives.map((item,i)=>fields.map(k=><label className="block capitalize" key={i+k}>{k} {i+1}
          <textarea rows={k==='discussion'?5:3} className="block w-full rounded border p-2 normal-case" value={item[k]} onChange={e=>{
            const items=edit.text.objectives.slice();items[i]={...item,[k]:e.target.value};setEdit({...edit,text:{...edit.text,objectives:items}});
          }}/>
        </label>))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={disabled||basis!==edit.basis} onClick={()=>validate(edit)}>Check edits for free</Button>
          <Button type="button" variant="outline" onClick={()=>{setEdit(null);confirm('');status('')}}>Discard draft</Button>
        </div>
      </div>:!preview?<Button type="button" disabled={busy||disabled||approved!==basis||!ready} onClick={run}>Generate report preview</Button>:<>
        <strong className="block">{preview.provider} · {preview.draft.changes.length} new sections</strong>
        {preview.draft.changes.map(({section,key,body})=><details key={section+key} className="border-b py-2">
          <summary className="cursor-pointer capitalize">{section.replace(/([a-z])([A-Z0-9])/g,'$1 $2')} · {key.replace(/([a-z])([A-Z])/g,'$1 $2')}</summary>
          {paragraphs(body).map((p,i)=><p key={i} className="my-2">{p}</p>)}
        </details>)}
        {basis!==preview.basis&&<p role="alert">The project changed. Discard this preview and start again.</p>}
        <div className="flex flex-wrap gap-2"><Button type="button" disabled={disabled||busy||basis!==preview.basis||!preview.draft.changes.length} onClick={async()=>{
          setBusy(true);
          try{await save(preview.draft);setPreview(null);setEdit(null);confirm('');status('Report saved. Open Title & export for Word and PDF.')}
          catch(e){status(e instanceof Error?e.message:'Could not save. Keep the preview open.')}
          finally{setBusy(false)}
        }}>Save report draft</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>{setPreview(null);status('')}}>Edit wording</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={()=>{setPreview(null);setEdit(null);status('');confirm('')}}>Discard preview</Button></div>
      </>}
    </>}
    {(!edit||preview)&&<p role="status">{message}</p>}
  </section>
}
