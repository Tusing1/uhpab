import type {ChapterSource} from './chapterWorkspace';
import {citedStudies,workId} from './apaEvidence';
import {parseResearchReferences} from './researchCitations';
import {referenceParagraph} from './projectReferences';
import {stripHtmlWithBreaks} from './uhpabWritingEngine';

const normal=(value:string)=>stripHtmlWithBreaks(value).replace(/\s+/g,' ').trim().toLowerCase();
function formattedStudy(s:ChapterSource){
  const ref=referenceParagraph(s.apaReference);
  if(!s.journal)return ref;
  const italic=(s.journal+(s.volume?', '+s.volume:'')).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const at=ref.lastIndexOf(italic);
  return at<0?ref:ref.slice(0,at)+'<em>'+italic+'</em>'+ref.slice(at+italic.length);
}
export function appendCitedReferences(existing:string,html:string,studies:ChapterSource[]){
  const current=stripHtmlWithBreaks(existing);
  const papers=parseResearchReferences(current);
  const additions=citedStudies(studies,html).filter(s=>{
    const id=workId(s);
    return !papers.some(p=>normal(p.text)===normal(s.apaReference)||(/^10\.\d+\//.test(id)&&workId({...s,apaReference:p.text})===id));
  }).sort((a,b)=>a.apaReference.localeCompare(b.apaReference));
  if(!additions.length)return existing;
  // Preserve handwritten or mixed bibliography markup verbatim. Only alphabetise managed paragraphs.
  const parts=existing.match(/<p style="padding-left:0\.5in; text-indent:-0\.5in; margin:0; line-height:2;">[\s\S]*?<\/p>/gi)||[];
  const added=additions.map(formattedStudy);
  if(parts.join('')===existing)return [...parts,...added].sort((a,b)=>normal(a).localeCompare(normal(b))).join('');
  return existing+'\n\n'+added.join('');
}
