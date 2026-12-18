import {prepareStudies,addStudies,citedStudies,evidencePrompt,checkedAttribution} from '@/lib/apaEvidence';
import {appendCitedReferences} from '@/lib/apaReferences';
import {StudyList} from '@/components/research/StudyFinder';
import type {ChapterSource} from '@/lib/chapterWorkspace';
import {checkManually,requireOpeningFit} from '@/lib/openingLength';
import {stripHtmlWithBreaks} from '@/lib/uhpabWritingEngine';
import {managedWriting} from '@/lib/studentWriting';
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {generateWriting,hasPersonalDeepSeek} from '@/lib/personalWritingProvider';
import {proposalGroups,notesPrompt,readNotesDraft} from '@/lib/proposalNotes';
import {generateResearchResponse} from '@/integrations/gemini';
import {SectionCorrection} from './SectionCorrection';
import {draftQuality} from '@/lib/draftQuality';
import type {StudentPlan} from '@/lib/studentPlan';

export function ProposalNotes({title,plan,refs,sources,disabled,apply,busy}:{
  title:string;plan:StudentPlan;refs:string;sources:unknown;disabled:boolean;
  apply:(section:string,items:{id:string;html:string}[],papers:ChapterSource[])=>void;busy:(state:boolean)=>void;
}){
  const [index,select]=useState(0),[notes,setNotes]=useState(''),[error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [lite,setLite]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [preview,setPreview]=useState<{papers:ChapterSource[];items:Array<{id:string;html:string;review:ReturnType<typeof draftQuality>}>;context:string}>();
  const group=proposalGroups[index];
  // Inserting one selection may change only those fields. All other context
  // must still match the original request before more items can be inserted.
  const snapshot=(inserted: ReturnType<typeof readNotesDraft> = [], added:ChapterSource[]=[])=>{
    const library=added.length?addStudies(Array.isArray(sources)?sources:[],added):sources;
    const bibliography=inserted.reduce((value,item)=>appendCitedReferences(value,item.html,Array.isArray(library)?library:[]),refs);
    return JSON.stringify([title,bibliography,library,plan.steps.map(s=>{
    const next=s.section===group.section && inserted.find(i=>i.id===s.component);
    return next?stripHtmlWithBreaks(next.html).replace(/&nbsp;|\u00a0/g,' ').trim():s.text;
  })]);};
  const ready=preview?.context===snapshot();
  const step=(id:string)=>plan.steps.find(s=>s.section===group.section&&s.component===id);
  const available=preview?.items.filter(x=>step(x.id)?.status==='Empty')||[];
  const chosen=available.filter(item=>selected.includes(item.id));
  const generate=async()=>{
    if(loading||disabled||preview)return;
    setLoading(true);busy(true);setError('');
    try{
      const known:ChapterSource[]=Array.isArray(sources)?sources:[];
      const base=notesPrompt(group,title,notes);
      const studies=['chapter1','chapter2'].includes(group.section)?await prepareStudies(title,group.section==='chapter2'?'body':'background',known):[];
      const pack=studies.length?evidencePrompt(studies,31800-base.length):null;
      const papers=pack?.included||[];
      const prompt=base+(pack?'\n'+pack.text:'');
      const raw=lite && !managedWriting && !hasPersonalDeepSeek()
        ? (await generateResearchResponse(prompt,[],{model:'gemini-3.1-flash-lite'})).text
        : await generateWriting(prompt);
      const items=readNotesDraft(group,raw,refs,pack?papers:known,title).map(item=>{
        if(pack&&(group.section==='chapter2'||['background','statementOfProblem'].includes(item.id)))checkedAttribution(item.html,papers);
        return {...item,review:draftQuality(group.section,item.id,item.html,notes,refs)};
      });
      const opening=group.section==='chapter2' && items.find(item=>item.id==='introduction');
      if(opening && await requireOpeningFit(opening.html)==='unknown') opening.review.issues.push(checkManually);
      setSelected(items.filter(item=>!item.review.issues.length).map(item=>item.id));
      setPreview({papers,items,context:snapshot()});
    }catch(e){
      setError(e instanceof SyntaxError?'The response was incomplete. No draft inserted.':e instanceof Error?e.message:'Draft unavailable.');
    }finally{setLoading(false);busy(false)}
  };
  return <details className="min-w-0 text-sm">
    <summary className="cursor-pointer font-medium text-primary">Draft from study notes</summary>
    <div className="my-3 max-w-3xl space-y-3">
      <label className="block">Proposal sections
        <select className="mt-1 block w-full rounded border p-2" disabled={loading||!!preview} value={index} onChange={e=>{select(Number(e.target.value));setError('')}}>
          {proposalGroups.map((g,i)=><option key={g.label} value={i}>{g.label}</option>)}
        </select>
      </label>
      <label className="block">Objectives, study decisions and evidence with author and year
        <textarea className="mt-1 block min-h-40 w-full rounded border p-3" maxLength={16000} disabled={!!preview||loading} value={notes} onChange={e=>setNotes(e.target.value)}/>
      </label>
      {['chapter1','chapter2'].includes(group.section)&&<p>Drafting can look up studies in Europe PMC using public topic terms. Review the abstracts and APA references before inserting the draft.</p>}
      <p>Your title, notes and selected evidence go to {managedWriting?'DeepSeek or Gemini':hasPersonalDeepSeek()?'DeepSeek':'Gemini'}. Exclude personal details. Notes and previews are temporary.</p>
      {!managedWriting && !hasPersonalDeepSeek() && <label className="block">Gemini model
        <select className="ml-2 max-w-full rounded border p-2" disabled={loading||!!preview} value={lite?'lite':'default'} onChange={e=>setLite(e.target.value==='lite')}>
          <option value="default">Default</option><option value="lite">3.1 Flash-Lite</option>
        </select>
      </label>}
      {!preview && <Button disabled={disabled||loading||!notes.trim()||!Object.keys(group.fields).some(id=>step(id)?.status==='Empty')} onClick={generate}>{loading?'Preparing draft...':'Generate section preview'}</Button>}
      {loading && <p role="status">Waiting for the writing service. Keep this page open. No request will be retried automatically.</p>}
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      {preview&&<>
        <StudyList studies={citedStudies(preview.papers,preview.items.map(i=>i.html).join(" "))}/>
        {!ready&&<p role="alert">Your manuscript has changed. Discard this preview before continuing.</p>}
        <p>Check facts, citations and calculations. Existing writing is kept. Inserted sections still need saving and review.</p>
        <p role="status" className="font-medium">{available.filter(i=>i.review.issues.length).length} of {available.length} sections flagged for review. Flagged sections start unchecked.</p>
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
          {item.id!=='introduction' && <SectionCorrection preview disabled={disabled||loading||!ready} busy={busy}
            context={{section:group.section,id:item.id,html:item.html,notes,refs,sources:preview.papers.length?preview.papers:sources}}
            apply={html=>{
              const review=draftQuality(group.section,item.id,html,notes,refs);
              setPreview({...preview,items:preview.items.map(x=>x.id===item.id?{...x,html,review}:x)});
              setSelected(ids=>ids.filter(id=>id!==item.id));
            }}/>}
          </div>})}
        <div className="flex flex-wrap gap-2"><Button disabled={!ready||disabled||!chosen.length} onClick={()=>{
          const rest=available.filter(item=>!selected.includes(item.id));
          const cited=citedStudies(preview.papers,chosen.map(i=>i.html).join(' '));
          apply(group.section,chosen.map(({id,html})=>({id,html})),cited);
          setSelected([]);
          setPreview(rest.length?{...preview,items:rest,context:snapshot(chosen,cited)}:undefined);
        }}>Insert into {chosen.length} empty {chosen.length === 1 ? 'section' : 'sections'}</Button>
        <Button variant="outline" disabled={disabled} onClick={()=>setPreview(undefined)}>Discard preview</Button></div>
      </>}
    </div>
  </details>
}
