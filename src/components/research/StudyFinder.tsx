import {useEffect, useMemo, useRef, useState} from 'react';
import {BookOpenCheck, ExternalLink, Search} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {searchStudies, topicPhrases} from '@/lib/publicStudies';
import {overlap, workId} from '@/lib/apaEvidence';
import {extractResearchCitations} from '@/lib/researchCitations';
import type {ChapterSource} from '@/lib/chapterWorkspace';

export function StudyDetails({study:s}:{study:ChapterSource}){
  return <div className="min-w-0 space-y-2 text-sm leading-6 [overflow-wrap:anywhere]">
    <p className="font-semibold">{s.citationText} {s.title}</p>
    <p className="border-l-2 border-primary/40 pl-3"><span className="font-medium">{s.pmid?'Abstract excerpt':'Saved finding'} · </span>{s.notes}</p>
    <details><summary className="cursor-pointer font-medium text-primary py-2">APA reference</summary><p className="pl-4 -indent-4">{s.apaReference}</p></details>
    {s.pmid&&/^\d+$/.test(s.pmid)?<a className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline" href={'https://pubmed.ncbi.nlm.nih.gov/'+s.pmid+'/'} target="_blank" rel="noopener noreferrer">Read on PubMed <ExternalLink size={14}/></a>:
      /^https:\/\//i.test(s.url)&&<a className="text-primary underline" href={s.url} target="_blank" rel="noopener noreferrer">Read source</a>}
  </div>;
}
export function StudyList({studies}:{studies?:ChapterSource[]}){
  return studies?.length?<details className="min-w-0 rounded-xl border bg-background p-3 text-sm">
    <summary className="cursor-pointer font-medium text-primary">Check the findings and APA references ({studies.length})</summary>
    <div className="divide-y">{studies.map(s=><div key={s.id} className="py-3"><StudyDetails study={s}/></div>)}</div>
  </details>:null;
}
const marker=/\[\s*(?:citation|reference|source)\s+(?:needed|required)\s*\]/i;
// Keep offsets in the exact current HTML. Never reconstruct a paragraph or replace a duplicate globally.
export function reviewClaims(html:string){
  const claims:{text:string;start:number;end:number;marked:boolean}[]=[];
  for(const m of html.matchAll(/(?:^|>)([^<>]+)(?=<|$)/g)){
    const text=m[1];
    const offset=m.index!+m[0].length-text.length;
    for(const part of text.matchAll(/.*?(?:[.!?](?=\s+|$)|$)/g)){
      const sentence=part[0].trim();
      if(!sentence)continue;
      const marked=sentence.match(marker);
      if(!marked&&/\bet al\.$/i.test(sentence))continue;
      if(!marked&&(sentence.split(/\s+/).length<7||extractResearchCitations(sentence).length||!/[.!?]$/.test(sentence)))continue;
      const start=offset+part.index!+part[0].indexOf(sentence)+(marked?marked.index!:sentence.length-1);
      claims.push({text:sentence.replace(/&amp;/g,'&').replace(/&nbsp;/g,' '),start,end:start+(marked?marked[0].length:0),marked:!!marked});
    }
  }
  return claims.sort((a,b)=>Number(b.marked)-Number(a.marked));
}
export function StudyFinder({title,html,saved,disabled,apply}:{title:string;html:string;saved:ChapterSource[];disabled:boolean;apply:(s:ChapterSource,html?:string)=>void}){
  const terms=topicPhrases(title);
  const [query,setQuery]=useState(terms[0]||'');
  const [found,setFound]=useState<ChapterSource[]>([]);
  const [message,notify]=useState('');
  const [active,pick]=useState(0);
  const [busy,setBusy]=useState(false);
  const [confirm,choose]=useState('');
  const request=useRef<AbortController>();
  const claims=useMemo(()=>reviewClaims(html),[html]);
  const claim=claims[active];
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{pick(0);choose('')},[html]);
  async function search(){
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);setFound([]);notify('');choose('');
    try{
      const results=await searchStudies(query.trim()===terms[0]?terms:[query.trim()],fetch,controller.signal);
      if(!controller.signal.aborted){
        setFound(results);
        notify(results.length?'Check the study group, actual finding and figures before citing.':'No suitable abstract found. Try a shorter term or add your own source.');
      }
    }catch(e){if(!controller.signal.aborted)notify((e as Error).message)}
    finally{if(!controller.signal.aborted)setBusy(false)}
  }
  const candidates=claim?[...found].sort((a,b)=>overlap(claim.text,b.notes)-overlap(claim.text,a.notes)):found;
  const count=claims.filter(c=>c.marked).length;
  return <details className="my-2 w-full min-w-0 rounded-xl border border-primary/20 bg-primary/[.03] px-4 text-sm">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary"><BookOpenCheck className="mr-2 inline" size={17}/>Find supporting studies {count>0?' · '+count+' missing '+(count===1?'citation':'citations'):'· APA'}</summary>
    <div className="max-w-3xl space-y-3 pb-4">
      <p>{terms.length?'Drafting searches for “'+terms[0]+'” when more evidence is needed.':'Choose a topic below and save a finding before drafting.'} Only public search terms go to Europe PMC. Leave out names and facility details.</p>
      {claims.length>0&&<div className="space-y-2 rounded-lg border bg-background p-3">
        <label className="block font-medium">Check a sentence
          <select className="mt-2 block min-h-11 w-full min-w-0 max-w-full rounded border bg-background p-2" value={active} disabled={disabled} onChange={e=>{pick(Number(e.target.value));choose('')}}>
            {claims.map((c,i)=><option key={c.start} value={i}>{c.marked?'Missing citation':'Check'} · {c.text.slice(0,60)}</option>)}
          </select>
        </label>
        <p className="break-words leading-6">{claim?.text}</p>
        <p className="text-xs text-muted-foreground">Suggestions share words with the sentence. Only cite a paper if it supports the whole claim.</p>
      </div>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();if(!busy&&!disabled&&query.trim())void search()}}>
        <label className="min-w-0 flex-1 basis-48 font-medium">Public topic
          <Input className="mt-1" value={query} maxLength={80} placeholder="e.g. hand hygiene" onChange={e=>{setQuery(e.target.value);setFound([]);notify('')}} disabled={disabled||busy}/>
        </label>
        <Button type="submit" className="min-h-11" disabled={disabled||busy||!query.trim()}><Search size={16} className="mr-2"/>{busy?'Searching…':'Find studies'}</Button>
      </form>
      <p role="status">{message}</p>
      {!!found.length&&<div className="max-h-[60dvh] divide-y overflow-y-auto rounded-xl border bg-background px-3">
        {candidates.map(s=>{
          const existing=saved.find(v=>v.id===s.id||v.apaReference&&workId(s)===workId(v));
          const clash=saved.some(v=>v.citationText===s.citationText&&v!==existing);
          const numbers=(text:string):string[]=>text.match(/\d+(?:[.,]\d+)*%?/g)||[];
          const mismatch=claim&&numbers(claim.text).some(n=>!numbers(s.notes).includes(n));
          return <article className="space-y-2 py-4" key={s.id}>
            <StudyDetails study={s}/>
            {clash?<p>Another study has the same author and year. Resolve the two references in Sources first.</p>:
            <div className="flex flex-wrap items-center gap-2">
              <Button className="min-h-11" type="button" variant="outline" disabled={disabled||!!existing} onClick={()=>{apply(s);notify('Study added. Save your work to keep it.')}}>{existing?'In your sources':'Use for drafting'}</Button>
              {mismatch&&<p className="text-sm">A figure in this sentence is missing from the finding. Check the original paper.</p>}
              {claim&&!mismatch&&<Button type="button" className="min-h-11"  disabled={disabled} variant={confirm===s.id?'default':'outline'} onClick={()=>{
                if(confirm!==s.id){choose(s.id);return}
                const before=html.slice(0,claim.start);
                const citation=(existing||s).citationText.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
                apply(existing||s,before+(/\s$/.test(before)?'':' ')+citation+html.slice(claim.end));
                choose('');notify('Citation inserted. Save the section to keep the APA reference.');
              }}>{confirm===s.id?'I checked the finding. Insert':'Cite this sentence'}</Button>}
            </div>}
          </article>
        })}
      </div>}
    </div>
  </details>;
}
