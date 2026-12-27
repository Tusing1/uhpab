import MethodReview from './MethodReview';
import {annualSummary} from '@/lib/annualComparison';
import {chapterFiveReview} from '@/lib/chapterFiveReview';
import {useMemo,useState} from 'react';
import {BookOpenCheck, ChevronDown} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {comparisonChoices} from '@/lib/objectiveWriting';
import {reviewObjectives} from '@/lib/literatureNotes';
import {assembleReport,reportPrerequisites,reportRequest,reportRevisionPrompt,fields,readReportText,needsReportWriting,type ReportText} from '@/lib/fullReport';
import {paragraphs,resultSentence,selectedSentence} from '@/lib/researchSynthesis';
import {comparisonFit,comparisonIssue,reportReadiness,simulationRequired,type Comparison,type ReportContext} from '@/lib/fullReport';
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
    {open&&<><MethodReview {...props}/>{props.chapters._publishedData===true?<PublishedReport {...props}/>:<Builder {...props}/>}</>}
  </details>
}
function PublishedReport({chapters,disabled,onNavigate,title,save}:Props){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  let summary:string[]=[];
  try { if(chapters._annualSeries)summary=annualSummary(chapters._annualSeries); }
  catch { /* The annual comparison editor explains invalid rows. */ }
  const steps=[
    ['chapter4','introduction','4.0 Introduction'],
    ['chapter4','demographicCharacteristics','4.1 Characteristics of the records'],
    ['chapter4','objectiveFindings','4.2 Findings and annual comparison'],
    ['chapter5','introduction','5.0 Introduction'],
    ['chapter5','discussionOfFindings','5.1 Discussion'],
    ['chapter5','recommendations','5.2 Recommendations'],
    ['chapter5','conclusions','5.3 Conclusions'],
    ['chapter5','implicationsToNursingPractice','5.4 Implications for practice'],
    ['preliminaryPages','abstract','Abstract'],
  ];
  const changes=summary.length?['demographicCharacteristics','objectiveFindings'].flatMap((key,i)=>{
    if(chapters.chapter4?.[key] || (!i && chapters.chapter4?.demographics) || (i && chapters.chapter4?.results))return [];
    const body=(i?summary.slice(1):summary.slice(0,1)).map(t=>'<p>'+t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</p>').join('');
    return [{section:'chapter4',key,body}];
  }):[];
  const apply=async()=>{
    if(disabled||busy||!changes.length)return;
    setBusy(true);setMessage('');
    try{
      const chapter4={...chapters.chapter4,...Object.fromEntries(changes.map(c=>[c.key,c.body]))};
      await save({title,chapters:{...chapters,chapter4},changes,notices:[]});
      setMessage('Saved. Review the figures and add the source, release and denominator.');
    }catch{setMessage('Could not save. Check the saved version before trying again.');}
    finally{setBusy(false);}
  };
  return <section className="space-y-3 border-t py-4">
    <h3 className="font-semibold">Published records</h3>
    {summary.length>0 && <div className="space-y-2">{summary.map((s,i)=><p className="break-words" key={i}>{s}</p>)}</div>}
    {changes.length>0 && <Button disabled={disabled||busy} onClick={apply}>{busy?'Saving...':'Save summary to empty sections'}</Button>}
    {message&&<p role="status">{message}</p>}
    <div className="grid gap-x-4 sm:grid-cols-2">{steps.map(([section,key,label])=>
      <button key={key} className="flex min-h-11 items-center justify-between gap-3 border-b py-2 text-left text-primary" disabled={disabled||busy||!onNavigate} onClick={()=>onNavigate?.(section,key)}>
        {label}<span className="text-xs text-muted-foreground">{paragraphs(chapters[section]?.[key]).length?'Draft':'Open'}</span>
      </button>)}</div>
  </section>;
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
  const chapterFive=useMemo(()=>chapterFiveReview(chapters),[chapters]);
  const links=useMemo(()=>chapterFive.evidenceLinks(),[chapterFive]);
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
    const choice:Comparison=selected[i]||{code:'',sentence:'',measure:'',population:'',rationale:''};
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
  async function run(revise=false){
    setBusy(true);status('Preparing the report from reviewed results...');
    try{
      const request=reportRequest(title,chapters,mode==='simulation',selected,project);
      const response=await studentWriting(revise?reportRevisionPrompt(request,message):request);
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
    {links.length>0&&<details className="border-b pb-2">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Evidence by objective · {links.filter(l=>l.findings.length&&l.studies.length).length}/{links.length} with matching results and sources</summary>
      <p className="text-muted-foreground">Exact wording matches only. Check paraphrases and the original studies yourself.</p>
      {links.map(({objective,findings,studies,action},i)=><section key={i} className="mt-3 space-y-2 border-t pt-3">
        <h4 className="font-semibold">{i+1}. {objective}</h4>
        <p className="font-medium">Chapter Four result in the discussion</p>
        {findings.length?findings.map((f,n)=><p key={n}>{f}</p>):jump('chapter4','objectiveFindings','Compare the discussion with the saved results')}
        <p className="font-medium">Chapter Two evidence in the discussion</p>
        {studies.length?studies.map((s,n)=><div key={n} className="border-l-2 pl-3"><p>{s.sentence}</p><p className="mt-1 text-muted-foreground">{s.reference}</p></div>):jump('chapter2','body','Check the cited statement and its reference')}
        {action&&<p><strong>Recommendation {i+1} (by order only): </strong>{action}</p>}
      </section>)}
      <div className="flex flex-wrap gap-x-4">{jump('chapter5','discussionOfFindings','5.1 · Review discussion')}{jump('chapter5','recommendations','5.2 · Confirm actions against findings')}</div>
    </details>}
    {(chapterFive.checks.length>0||chapterFive.actions.length>0)&&<details className="border-b pb-2">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Chapter Five · {chapterFive.checks.length+chapterFive.actions.length} {chapterFive.checks.length+chapterFive.actions.length===1?'point':'points'} to review</summary>
      {chapterFive.checks.length>0&&jump('chapter5','discussionOfFindings','5.1 · Review discussion')}
      {chapterFive.checks.map((text,i)=><p key={i} className="mb-2">{text}</p>)}
      {chapterFive.actions.length>0&&jump('chapter5','recommendations','5.2 · Review recommendations')}
      {chapterFive.actions.map((text,i)=><p key={i} className="mb-2">{text}</p>)}
    </details>}
    <div className="flex flex-wrap gap-x-4">
      {/no demographic profile has been inferred|no participant profile is available/i.test(chapters.chapter4?.demographicCharacteristics || '') &&
        jump('chapter4','demographicCharacteristics','4.1 · Add recorded demographics or explain their absence')}
      {readiness.evidence.map(({section,key,attached})=><span key={key}>{jump(section,key,(key==='similarityReport'?'Similarity report':'Ethics evidence')+(attached?' · Attachment recorded':' · No attachment'))}</span>)}
      {jump(readiness.approval.section,readiness.approval.key,'Awaiting supervisor approval')}
    </div>
    <p className="text-xs text-muted-foreground">Keep original evidence and signed approvals separately. A written section is not proof of approval. If uploads are unavailable, include the supporting files with your submission.</p>
    {!chapters.chapter2?.introduction && <p className="rounded-lg border bg-muted/40 p-3">
      {jump('chapter2','introduction','Write section 2.0')} with a finding about your study outcome. The report tool leaves this section for you to complete.
    </p>}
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
            <select className="block min-h-11 w-full rounded border bg-background px-2" value={lead?.code||''} onChange={e=>update({code:e.target.value,rationale:'',response:'',second:undefined})}>
              <option value="">Choose a reviewed measure</option>
              {items.map(f=><option key={f.code} value={f.code}>{f.code}: {f.measure}</option>)}
            </select>
          </label>
          {lead&&<>
            {lead.rows.length>0&&<label className="block">Response specified by the analysis plan
              <select className="mt-1 block min-h-11 w-full rounded border bg-background px-2" value={choice.response||''} onChange={e=>update({response:e.target.value})}>
                <option value="">Most frequent response or tie</option>
                {lead.rows.map(r=><option value={r.label} key={r.label}>{r.label} · {r.frequency}/{lead.valid} ({r.percentage}%)</option>)}
              </select>
            </label>}
            <p className="border-l-2 border-primary pl-3">{choice.response&&lead.rows.some(r=>r.label===choice.response)
              ?selectedSentence(lead,choice.response,mode==='simulation'):lead.code+': '+lead.measure+' '+resultSentence(lead)}</p>
            {[choice,choice.second].map((study,index)=>{
              if(!study)return null;
              const current=sources.find(s=>s.sentence===study.sentence);
              const fit=(sentence:string)=>comparisonFit(objective,lead?.measure||'',sentence);
              const available=sources.filter(s=>!index||extractResearchCitations(s.sentence)[0].key!==extractResearchCitations(choice.sentence)[0]?.key)
                .sort((a,b)=>fit(b.sentence).score-fit(a.sentence).score);
              const note=current&&fit(current.sentence).note;
              const edit=(patch:Partial<typeof study>)=>update(index?{second:{...study,...patch}}:patch);
              return <div key={index} className="min-w-0 space-y-2 border-l-2 pl-3">
                <label className="block font-medium">{index?'Second Chapter Two study':'Chapter Two evidence'}
                  <select className="mt-1 block min-h-11 w-full rounded border bg-background px-2 font-normal"
                    value={current?.sentence||''} onChange={e=>edit({sentence:e.target.value,measure:'',population:'',rationale:''})}>
                    <option value="">Choose a cited statement</option>
                    {available.map((s,j)=><option key={j} value={s.sentence}>{s.sentence}</option>)}
                  </select>
                </label>
                {current&&<>
                  <p>{current.sentence}</p>
                  {note&&<p className="text-sm text-amber-900" role="status">{note}</p>}
                  <p className="text-xs text-muted-foreground">Reference · {current.reference}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(['population','measure'] as const).map(k=><label key={k} className="block">Source {k}
                      <input className="mt-1 block min-h-11 w-full rounded border bg-background px-2" value={study[k]} maxLength={160} onChange={e=>edit({[k]:e.target.value})}/>
                    </label>)}
                  </div>
                  <label className="block">What is comparable, and what limits the comparison?
                    <textarea className="mt-1 block w-full rounded border bg-background p-2" rows={3} maxLength={500} value={study.rationale} onChange={e=>edit({rationale:e.target.value})}/>
                  </label>
                </>}
              </div>;
            })}
            {(source||choice.second)&&<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!choice.second}
              onChange={e=>update({second:e.target.checked?{sentence:'',measure:'',population:'',rationale:''}:undefined})}/>Compare a second study</label>}
          </>}
          {issue&&<p className="text-muted-foreground">{issue}</p>}
        </fieldset>)}
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" disabled={!ready} checked={approved===basis} onChange={e=>confirm(e.target.checked?basis:'')}/>I checked each comparison and agree to send the course, title, objectives, selected literature, comparison details and anonymous item summaries to the writing provider. One request.</label>
      </fieldset>
      {edit&&!preview?<div className="space-y-3">
        <strong>{edit.provider} · Review wording</strong>
        <p role="alert">{basis!==edit.basis?'Project changed. Discard this draft.':message}</p>
        <label className="block">Aim<textarea disabled={busy} className="block w-full rounded border p-2" rows={3} value={edit.text.aim} onChange={e=>setEdit({...edit,text:{...edit.text,aim:e.target.value}})}/></label>
        {edit.text.objectives.map((item,i)=>fields.map(k=><label className="block capitalize" key={i+k}>{k} {i+1}
          <textarea disabled={busy} rows={k==='discussion'?5:3} className="block w-full rounded border p-2 normal-case" value={item[k]} onChange={e=>{
            const items=edit.text.objectives.slice();items[i]={...item,[k]:e.target.value};setEdit({...edit,text:{...edit.text,objectives:items}});
          }}/>
        </label>))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={disabled||busy||basis!==edit.basis} onClick={()=>validate(edit)}>Check edits for free</Button>
          <Button type="button" variant="outline" disabled={disabled||busy||approved!==basis||!message||basis!==edit.basis||!ready} onClick={()=>run(true)}>Replace preview (1 request)</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={()=>{setEdit(null);confirm('');status('')}}>Discard draft</Button>
        </div>
      </div>:!preview?<Button type="button" disabled={busy||disabled||approved!==basis||!ready} onClick={()=>run()}>Generate report preview</Button>:<>
        <strong className="block">{preview.provider} · {preview.draft.changes.length} new sections</strong>
        {preview.draft.notices.map(note=><p key={note} className="text-sm text-amber-900">{note}</p>)}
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
