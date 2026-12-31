import {prepareStudies,addStudies,citedStudies} from '@/lib/apaEvidence';
import {planEvidenceRepair,repairAllowance,repairPreview} from '@/lib/evidenceRepair';
import {proposalBatches,reviewBatch,literatureCoverage,withReviewProgress,type ProposalBatch} from '@/lib/proposalBatches';
import {appendCitedReferences} from '@/lib/apaReferences';
import {StudyList} from '@/components/research/StudyFinder';
import type {ChapterSource} from '@/lib/chapterWorkspace';
import {checkManually,requireOpeningFit} from '@/lib/openingLength';
import {stripHtmlWithBreaks} from '@/lib/uhpabWritingEngine';
import {managedWriting,studentWriting} from '@/lib/studentWriting';
import {getKeyOwner,getKeyRevision} from '@/lib/aiKeys';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {generateWriting,hasPersonalDeepSeek} from '@/lib/personalWritingProvider';
import {proposalGroups,readNotesDraft} from '@/lib/proposalNotes';
import {generateResearchResponse} from '@/integrations/gemini';
import {SectionCorrection} from './SectionCorrection';
import {draftQuality,variableTableIssues} from '@/lib/draftQuality';
import type {StudentPlan} from '@/lib/studentPlan';

export function ProposalNotes({title,plan,refs,sources,disabled,apply,busy,published=false}:{
  published?:boolean;
  title:string;plan:StudentPlan;refs:string;sources:unknown;disabled:boolean;
  apply:(section:string,items:{id:string;html:string}[],papers:ChapterSource[])=>void;busy:(state:boolean)=>void;
}){
  const [index,select]=useState(0),[notes,setNotes]=useState(''),[error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [provider,setProvider]=useState('');
  const [lite,setLite]=useState(false);
  const [automatic,setAutomatic]=useState(false);
  const [progress,setProgress]=useState('');
  const active=useRef(true);
  useEffect(()=>{active.current=true;return ()=>{active.current=false}},[]);
  const [selected,setSelected]=useState<string[]>([]);
  const [preview,setPreview]=useState<{papers:ChapterSource[];items:Array<{id:string;html:string;review:ReturnType<typeof draftQuality>}>;context:string}>();
  const group=proposalGroups[index];
  const [series,setSeries]=useState<{context:string;tasks:ProposalBatch[];parts:string[];opening?:string;notice:string}>();
  // Inserting one selection may change only those fields. All other context
  // must still match the original request before more items can be inserted.
  const snapshot=(inserted: ReturnType<typeof readNotesDraft> = [], added:ChapterSource[]=[])=>{
    const library=added.length?addStudies(Array.isArray(sources)?sources:[],added):sources;
    const bibliography=inserted.reduce((value,item)=>appendCitedReferences(value,item.html,Array.isArray(library)?library:[]),refs);
    return JSON.stringify([title,published,bibliography,library,plan.steps.map(s=>{
    const next=s.section===group.section && inserted.find(i=>i.id===s.component);
    return next?stripHtmlWithBreaks(next.html).replace(/&nbsp;|\u00a0/g,' ').trim():s.text;
  })]);};
  const ready=preview?.context===snapshot();
  const step=(id:string)=>plan.steps.find(s=>s.section===group.section&&s.component===id);
  const available=preview?.items.filter(x=>step(x.id)?.status==='Empty')||[];
  const compareOnly=!Object.keys(group.fields).some(id=>step(id)?.status==='Empty');
  const chosen=available.filter(item=>selected.includes(item.id));
  const [repair,setRepair]=useState<{context:string;raw:string;tasks:ProposalBatch[];plan:NonNullable<ReturnType<typeof planEvidenceRepair>>}>();
  const generate=async(correct=false)=>{
    if(loading||disabled||preview||(repair&&repair.context!==snapshot())||(series&&series.context!==snapshot()))return;
    setLoading(true);busy(true);setError('');setProgress('');
    const owner=getKeyOwner(),revision=getKeyRevision();
    const current=()=>active.current&&owner===getKeyOwner()&&revision===getKeyRevision();
    try{
      const known:ChapterSource[]=Array.isArray(sources)?sources:[];
      const literature=group.section==='chapter2';
      const objectives=plan.steps.find(s=>s.section==='chapter1'&&s.component==='specificObjectives')?.text||'';
      const tasks=repair?.tasks??series?.tasks??proposalBatches(index,title,notes,objectives,
        literature||group.section==='chapter1'?await prepareStudies(title,literature?'body':'background',known):known,published);
      const parts=series?.parts??[];
      const papers=tasks.flatMap(b=>b.papers);
      const task=withReviewProgress(tasks[parts.length],parts.join(''),papers);
      const prompt=repair?.plan.prompt??task.prompt;
      const ask=async()=>{
        if(managedWriting){
          const answer=await studentWriting(prompt);
          if(current())setProvider(answer.provider||'');
          return answer.text!;
        }
        return lite && !hasPersonalDeepSeek()
          ? (await generateResearchResponse(prompt,[],{model:'gemini-3.1-flash-lite'})).text
          : await generateWriting(prompt);
      };
      let raw:string,notice='';
      if(!repair&&managedWriting&&automatic&&index<2){
        if(!current())return;
        const draft=await studentWriting(prompt);
        if(current())setProvider(draft.provider||'');
        // Preserve one request per later section, one per remaining theme and one report.
        const laterSections=proposalGroups.length-index-1;
        const laterThemes=tasks.length-parts.length-1;
        const extraThemes=index===0?2:0;
        const reserve=laterSections+laterThemes+extraThemes+1;
        const limit=repairAllowance(draft.remaining,reserve);
        let attempt=0,last=Date.now();
        const checked=await repairPreview(task,draft.text!,limit,async correction=>{
          setProgress('Checking evidence and length: correction '+(++attempt)+' of up to '+limit+'.');
          await new Promise(resolve=>setTimeout(resolve,Math.max(0,last+10500-Date.now())));
          if(!current())throw Error('Draft closed.');
          const usage=await studentWriting();
          if(!current()||usage.day!==draft.day||!repairAllowance(usage.remaining,reserve))
            throw Error('Remaining requests kept for the next sections. Review the current draft.');
          const answer=await studentWriting(correction);
          last=Date.now();
          return answer.text!;
        });
        if(!current())return;
        raw=checked.raw;
        notice=checked.notice;
        if(!limit&&planEvidenceRepair(task,raw,true))notice='Automatic repair skipped to keep requests for later sections.';
      }else raw=repair?(correct?repair.plan.merge(await ask()):repair.raw):await ask();
      if(!repair&&!(managedWriting&&automatic&&index<2)){
        const plan=planEvidenceRepair(task,raw);
        if(plan){setRepair({context:snapshot(),tasks,plan,raw});return;}
      }
      const result=reviewBatch(task,raw,refs,title,notes+'\n'+objectives);
      setRepair(undefined);
      const problems=[series?.notice,notice,...result.problems].filter(Boolean);
      const sections=result.items.filter(item=>!literature||item.id!=='body');
      if(literature){
        const body=result.items.find(x=>x.id==='body');
        const opening=series?.opening||sections.find(x=>x.id==='introduction')?.html;
        if(body&&parts.length+1<tasks.length){
          setSeries({tasks,parts:[...parts,body.html],opening,notice:problems.join(' '),context:snapshot()});
          return;
        }
        if(series&&!body){setError(problems.join(' '));return;}
        if(series?.opening)sections.unshift({id:'introduction',html:series.opening});
        if(body)sections.push({id:'body',html:[...parts,body.html].join('')});
        setSeries(undefined);
      }
      const items=[];
      for(const item of sections){
        const review=draftQuality(group.section,item.id,item.html,notes,refs);
        if(item.id==='studyVariables'&&!published)review.issues.push(...variableTableIssues(item.html,objectives));
        if(result.problems.some(message=>message.startsWith(item.id+':')))
          review.issues.push('Check the flagged evidence and completeness before inserting.');
        else if(notice&&['background','statementOfProblem','body','introduction'].includes(item.id))
          review.issues.push('Automatic checks were interrupted or skipped. Review this section before inserting.');
        if(literature&&item.id==='introduction'){
          try{if(await requireOpeningFit(item.html)==='unknown')review.issues.push(checkManually)}
          catch(e){problems.push(e instanceof Error?e.message:'Check the length of 2.0.');continue}
        }
        if(literature&&item.id==='body'){
          if(problems.length)review.issues.push('Check any withheld paragraphs and revise the synthesis before using this theme.');
          const warning=literatureCoverage(item.html,papers,title);
          if(warning)review.issues.push(warning);
        }
        items.push({...item,review});
      }
      setError(problems.join(' '));
      if(!items.length)return;
      setSelected(items.filter(item=>step(item.id)?.status==='Empty'&&!item.review.issues.length).map(item=>item.id));
      setPreview({papers,items,context:snapshot()});
    }catch(e){
      setError(e instanceof SyntaxError?'The response was incomplete. No draft inserted.':e instanceof Error?e.message:'Draft unavailable.');
    }finally{setLoading(false);busy(false);setProgress('')}
  };
  return <details className="min-w-0 text-sm">
    <summary className="cursor-pointer font-medium text-primary">Draft from study notes</summary>
    <div className="my-3 max-w-3xl space-y-3">
      <label className="block">Proposal sections
        <select aria-label="Proposal sections" className="mt-1 block w-full rounded border p-2" disabled={loading||!!preview||!!repair||!!series} value={index} onChange={e=>{select(Number(e.target.value));setError('')}}>
          {proposalGroups.map((g,i)=><option key={g.label} value={i}>{g.label}</option>)}
        </select>
      </label>
      {published && <p className="font-medium">Secondary analysis of published records</p>}
      <label className="block">Objectives, study decisions and evidence with author and year
        <textarea className="mt-1 block min-h-40 w-full rounded border p-3" maxLength={16000} disabled={!!preview||!!repair||loading||!!series} value={notes} onChange={e=>setNotes(e.target.value)}/>
      </label>
      {['chapter1','chapter2'].includes(group.section)&&<p>Drafting can look up studies in Europe PMC using public topic terms. Review the abstracts and APA references before inserting the draft.</p>}
      <p>Your title, notes, saved objectives and selected evidence go to {managedWriting?'DeepSeek or Gemini':hasPersonalDeepSeek()?'DeepSeek':'Gemini'}. Exclude personal details. Notes and previews are temporary.</p>
      {managedWriting&&index<2&&!preview&&!repair&&<label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={automatic} disabled={loading} onChange={e=>setAutomatic(e.target.checked)}/>
        <span>Check evidence and section length automatically
          <span className="block text-muted-foreground">Up to 2 extra requests per preview. Review changes before inserting.</span>
        </span>
      </label>}
      {!managedWriting && !hasPersonalDeepSeek() && <label className="block">Gemini model
        <select className="ml-2 max-w-full rounded border p-2" disabled={loading||!!preview} value={lite?'lite':'default'} onChange={e=>setLite(e.target.value==='lite')}>
          <option value="default">Default</option><option value="lite">3.1 Flash-Lite</option>
        </select>
      </label>}
      {!preview&&group.section==='chapter2'&&<p>Each objective uses one request. Review the combined draft before inserting it.</p>}
      {series&&<>
        <p role="status">{series.parts.length} of {series.tasks.length} themes ready in this tab. {series.notice}</p>
        {series.parts.map((html,i)=><details key={i}><summary>Preview theme {i+1}</summary><div className="prose max-h-72 overflow-auto" dangerouslySetInnerHTML={{__html:html}}/></details>)}
        {series.context!==snapshot()&&<p role="alert">The manuscript changed. Start a new preview.</p>}
        <Button variant="outline" disabled={loading||!!repair} onClick={()=>{setSeries(undefined);setError('')}}>Discard themes</Button>
      </>}
      {repair&&<div className="space-y-2 border-l-2 border-amber-500 pl-3">
        <p role="status">Paragraphs to check: {repair.plan.count}. Only flagged paragraphs and their study notes will be sent for correction.</p>
        {repair.context===snapshot()?<div className="flex flex-wrap gap-2">
          <Button disabled={loading||disabled} onClick={()=>generate(true)}>Check corrections (1 request)</Button>
          <Button variant="outline" disabled={loading||disabled} onClick={()=>generate(false)}>Keep valid sections only</Button>
        </div>:<p>The manuscript changed. Discard the pending correction.</p>}
        <Button variant="ghost" disabled={loading} onClick={()=>{setRepair(undefined);setError('')}}>Discard request</Button>
      </div>}
      {compareOnly && !preview && <p>These sections already contain writing. A new preview cannot replace it.</p>}
      {!preview && !repair && <Button disabled={disabled||loading||!notes.trim()||!!series&&series.context!==snapshot()} onClick={()=>generate()}>{loading?'Preparing draft...':series?'Draft objective '+(series.parts.length+1):compareOnly?'Preview alternative wording':'Generate section preview'}</Button>}
      {loading && <p role="status">{progress||'Preparing your preview. Keep this page open.'}</p>}
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      {preview&&<>
        {provider && <p role="status">Draft provider: {provider}</p>}
        <StudyList studies={citedStudies(preview.papers,preview.items.map(i=>i.html).join(" "))}/>
        {!ready&&<p role="alert">Your manuscript has changed. Discard this preview before continuing.</p>}
        {preview.items.filter(item=>step(item.id)?.status!=='Empty').map(item=>
          <details key={item.id} className="border-t [overflow-wrap:anywhere]">
            <summary className="cursor-pointer py-3 font-medium">Compare {step(item.id)?.label||item.id}</summary>
            <p className="font-semibold">Current writing</p>
            <p className="my-2 max-h-60 overflow-auto whitespace-pre-line">{step(item.id)?.text}</p>
            <p className="font-semibold">Alternative · {item.review.words} words · Not saved</p>
            {item.review.issues.map(issue=><p key={issue} className="my-2 border-l-2 border-amber-500 pl-2">{issue}</p>)}
            <div className="prose max-h-80 overflow-auto" dangerouslySetInnerHTML={{__html:item.html}}/>
          </details>)}
        {!!available.length && <p>Check facts, citations and calculations. Existing writing is kept. Inserted sections still need saving and review.</p>}
        {!!available.length && <p role="status" className="font-medium">{available.filter(i=>i.review.issues.length).length} of {available.length} sections flagged for review. Flagged sections start unchecked.</p>}
        {available.map(item=>{
          const {words,characters,issues}=item.review;
          return <div key={item.id} className="space-y-2 border-t py-2">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={selected.includes(item.id)} onChange={e=>setSelected(e.target.checked?[...selected,item.id]:selected.filter(id=>id!==item.id))}/>
            {step(item.id)?.label}
          </label>
          {issues.map(issue=><p className="border-l-2 border-amber-500 pl-2" key={issue}>{issue}</p>)}

          <details><summary className="cursor-pointer py-2 font-medium">Preview · {words} words · {characters} characters of prose</summary>
          <div className="prose max-h-80 overflow-auto" dangerouslySetInnerHTML={{__html:item.html}}/></details>
          <SectionCorrection preview disabled={disabled||loading||!ready} busy={busy}
            context={{section:group.section,id:item.id,html:item.html,notes,refs,sources:preview.papers.length?preview.papers:sources}}
            apply={html=>{
              const review=draftQuality(group.section,item.id,html,notes,refs);
              review.issues=[...new Set([...item.review.issues,...review.issues])];
              setPreview({...preview,items:preview.items.map(x=>x.id===item.id?{...x,html,review}:x)});
              setSelected(ids=>ids.filter(id=>id!==item.id));
            }}/>
          </div>})}
        <div className="flex flex-wrap gap-2">{!!available.length && <Button disabled={!ready||disabled||!chosen.length} onClick={()=>{
          const rest=available.filter(item=>!selected.includes(item.id));
          const cited=citedStudies(preview.papers,chosen.map(i=>i.html).join(' '));
          apply(group.section,chosen.map(({id,html})=>({id,html})),cited);
          setSelected([]);
          setPreview(rest.length?{...preview,items:rest,context:snapshot(chosen,cited)}:undefined);
        }}>Insert into {chosen.length} empty {chosen.length === 1 ? 'section' : 'sections'}</Button>}
        <Button variant="outline" disabled={disabled} onClick={()=>setPreview(undefined)}>Discard preview</Button></div>
      </>}
    </div>
  </details>
}
