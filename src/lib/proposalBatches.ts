import type {ChapterSource} from './chapterWorkspace';
import {checkedAttribution,citedStudies} from './apaEvidence';
import {notesPrompt,proposalGroups,readNotesDraft,type NotesGroup} from './proposalNotes';
import {readResearchList} from './researchFormulation';
import {evidenceRequest,evidenceSection} from './evidenceParagraphs';

export type ProposalBatch={title:string;group:NotesGroup;prompt:string;papers:ChapterSource[];part:number;total:number};
export function proposalBatches(index:number,title:string,notes:string,objectives:string,papers:ChapterSource[]):ProposalBatch[]{
  const group=proposalGroups[index];
  const goals=readResearchList(objectives).filter(s=>/^to\s/i.test(s));
  if(index===0)return [{title,group,...evidenceRequest('chapter1',title,notes,goals,papers,0),part:0,total:1}];
  if(index!==1)return [{title,group,prompt:notesPrompt(group,title,notes),papers,part:0,total:1}];
  if(goals.length<2||goals.length>3)throw Error('Save two or three specific objectives before drafting the literature review.');
  // Share each paper with only one theme. Prefer the objective with the closest vocabulary.
  const buckets=goals.map(()=>[] as ChapterSource[]);
  const words=goals.map(goal=>new Set(goal.toLowerCase().match(/[a-z]{4,}/g)));
  for(const study of papers){
    const tokens=new Set((study.title+' '+study.notes).toLowerCase().match(/[a-z]{4,}/g));
    const scores=words.map((set,i)=>[...set].filter(w=>tokens.has(w)&&words.some(other=>!other.has(w))).length-buckets[i].length/2);
    const order=goals.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a]);
    const target=order.find(i=>buckets[i].length<Math.ceil(papers.length/goals.length))!;
    buckets[target].push(study);
  }
  return goals.map((_,part)=>{
    const fields:Record<string,string>=part===0?{introduction:'',body:''}:{body:''};
    return {title,group:{section:'chapter2',fields},...evidenceRequest('chapter2',title,notes,goals,buckets[part],part),part,total:goals.length};
  });
}

// A valid JSON envelope can contain independently usable sibling sections.
// Never infer text from a truncated envelope, or accept an unexpected field.
export function reviewBatch(batch:ProposalBatch,raw:string,refs:string,title:string,protocol:string){
  const {group,papers}=batch;
  const response=JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
  const parsed=response?.fields??response;
  if(parsed?.title===title&&!('title' in group.fields))delete parsed.title;
  if(parsed?._note===null)delete parsed._note;
  if(parsed?.['']==='')delete parsed[''];
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Object.keys(parsed).some(k=>!Object.prototype.hasOwnProperty.call(group.fields,k)))
    throw Error('Unexpected response fields. No draft inserted.');
  const items:{id:string;html:string}[]=[],problems:string[]=[];
  for(const [id,instruction] of Object.entries(group.fields)){
    try{
      let html=group.section==='chapter2'||group.section==='chapter1'&&id!=='introduction'?evidenceSection(id,parsed[id],papers,batch.part,problems):parsed[id];
      if(group.section==='appendices'&&typeof html==='string')html=html.replace(/<(\/?)h4>/gi,'<$1h3>');
      if(id==='statementOfProblem'&&!citedStudies(papers,html).length&&Array.isArray(parsed.background)){
        // No new attribution: a replacement is a separate finding by the same
        // authors, not the rejected paragraph with a citation attached.
        const cited=new Set(parsed[id].map((r:any)=>r?.source).filter((n:unknown)=>Number.isInteger(n)&&Number(n)>0));
        for(const row of parsed.background){
          if(!cited.has(row?.source)||!row?.finding)continue;
          try{
            const contextual=evidenceSection(id,[{source:row.source,finding:row.finding}],papers,batch.part,[]);
            if(!items.find(i=>i.id==='background')?.html.includes(contextual.slice(3,-4)))continue;
            html=contextual+'<p>This finding provides context but does not establish the local magnitude of the problem.</p>'+html;
            problems.push(id+': a background finding from the same paper is shown for context. Check relevance and add direct evidence of the problem.');
            break;
          }catch{continue}
        }
      }
      const [item]=readNotesDraft({section:group.section,fields:{[id]:instruction}},JSON.stringify({[id]:html}),refs,papers,title,protocol);
      if(group.section==='chapter2'||['background','statementOfProblem'].includes(id))checkedAttribution(item.html,papers);
      if(id==='body'&&!item.html.includes('<h3>2.1.'+(batch.part+1)+' '))throw Error('Check objective heading '+(batch.part+1)+'.');
      items.push(item);
    }catch(e){
      problems.push(id+': '+(e instanceof Error?e.message:'Check this section.'));
      if(id==='introduction'&&group.section==='chapter2'&&Array.isArray(parsed.body?.paragraphs)){
        // Rebuild the opening only from another fully checked finding on this theme.
        const topic=title.split(/\s+(?:among|at a selected)\s+/i)[0];
        for(const row of parsed.body.paragraphs){
          if(!row||typeof row.finding!=='string'||/\d/.test(row.finding))continue;
          try{
            const lead='The review examines '+topic[0].toLowerCase()+topic.slice(1).replace(/[.?!]+$/,'')+'.';
            const intro=evidenceSection(id,{...row,lead,analysis:'The findings are organised by study objective, with attention to the populations studied and the measures used.'},papers,batch.part,[]);
            const [item]=readNotesDraft({section:group.section,fields:{introduction:instruction}},JSON.stringify({introduction:intro}),refs,papers,title,protocol);
            checkedAttribution(item.html,papers);
            items.push(item);
            problems.push('introduction: an alternative finding from this theme was used. Review the opening.');
            break;
          }catch{continue}
        }
      }
    }
  }
  return {items,problems};
}

export function literatureCoverage(html:string,papers:ChapterSource[]){
  const count=citedStudies(papers,html).length;
  return count<20?'Only '+count+' distinct matched works detected in this body. Check the 20 in-text citations and at least 20 distinct cited references in the full document. Do not add unrelated studies.':'';
}
