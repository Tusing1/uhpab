import {recruitmentChecks} from './proposalSafeguards';
import type {ChapterSource} from './chapterWorkspace';
import {checkedAttribution,citedStudies,timingTopic,timingRate} from './apaEvidence';
import {notesPrompt,proposalGroups,readNotesDraft,type NotesGroup} from './proposalNotes';
import {readResearchList} from './researchFormulation';
import {evidenceRequest,evidenceSection,synthesisIssues} from './evidenceParagraphs';
import {contextualStudy} from './evidenceRepair';
import {manuscriptProseMetrics} from './manuscriptContent';
import {reviewBudget} from './manuscriptPrecision';

export type ProposalBatch={title:string;group:NotesGroup;prompt:string;papers:ChapterSource[];part:number;total:number;
  previous?:{words:number;works:number};
  input?:{notes:string;objectives:string[];focus?:string}};

// Count the text that survived review, never the original response or bibliography.
export function withReviewProgress(batch:ProposalBatch,html:string,papers:ChapterSource[]){
  if(batch.group.section!=='chapter2'||!batch.part||!html)return batch;
  const previous={words:manuscriptProseMetrics(html).words,works:citedStudies(papers,html).length};
  const next={...batch,previous};
  const {target,studies}=reviewBudget(next);
  const instruction='For this theme aim for '+target+' words including citations and synthesis. Consider '+studies+' distinct relevant papers if supported. Do not pad or add unrelated findings.';
  return {...next,prompt:instruction+'\n'+batch.prompt};
}
export function proposalBatches(index:number,title:string,notes:string,objectives:string,papers:ChapterSource[],published=false):ProposalBatch[]{
  const group=proposalGroups[index];
  if(published)notes='Study design: secondary analysis of published records only. Use an extraction sheet, not participant recruitment. '+notes;
  const goals=readResearchList(objectives).filter(s=>/^to\s/i.test(s));
  if(index===0)return [{title,group,input:{notes,objectives:goals},...evidenceRequest('chapter1',title,notes,goals,papers,0),part:0,total:1}];
  if(index!==1){
    const details=goals.length && !published ? notes+'\nSaved specific objectives (use this order):\n'+goals.join('\n') : notes;
    return [{title,group,prompt:notesPrompt(group,title,details,published),papers,part:0,total:1}];
  }
  if(goals.length<2||goals.length>3)throw Error('Save two or three specific objectives before drafting the literature review.');
  // Share each paper with only one theme. Prefer the objective with the closest vocabulary.
  const buckets=goals.map(()=>[] as ChapterSource[]);
  const words=goals.map(goal=>new Set(goal.toLowerCase().match(/[a-z]{4,}/g)));
  // Allocate specific matches first, so broad context papers cannot fill an
  // objective's slots before its strongest evidence has been considered.
  const matches=papers.map(study=>{
    const tokens=new Set((study.title+' '+study.notes).toLowerCase().match(/[a-z]{4,}/g));
    const scores=words.map(set=>[...set].filter(w=>tokens.has(w)&&words.some(other=>!other.has(w))).length);
    return {study,scores,margin:Math.max(...scores)-Math.min(...scores)};
  }).sort((a,b)=>b.margin-a.margin);
  for(const {study,scores} of matches){
    const order=goals.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a]||buckets[a].length-buckets[b].length);
    const target=order.find(i=>buckets[i].length<Math.ceil(papers.length/goals.length))!;
    buckets[target].push(study);
  }
  return goals.map((_,part)=>{
    const fields:Record<string,string>=part===0?{introduction:'',body:''}:{body:''};
    return {title,group:{section:'chapter2',fields},input:{notes,objectives:goals,focus:goals[part]},...evidenceRequest('chapter2',title,notes,goals,buckets[part],part),part,total:goals.length};
  });
}

// A valid JSON envelope can contain independently usable sibling sections.
// Never infer text from a truncated envelope, or accept an unexpected field.
export function reviewBatch(batch:ProposalBatch,raw:string,refs:string,title:string,protocol:string){
  const {group,papers}=batch;
  const response=JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
  const parsed=response?.fields??response;
  // Some models echo the request context. Discard only exact copies, never
  // altered objectives or a different theme masquerading as the current one.
  for(const [key,value] of Object.entries(batch.input??{})){
    if(!(key in group.fields)&&JSON.stringify(parsed?.[key])===JSON.stringify(value))delete parsed[key];
  }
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
            const first=html.indexOf('</p>')+4;
            const insert=parsed[id][0]?.source===0&&html.includes('</p><p>')?first:0;
            html=html.slice(0,insert)+contextual.replace(/<\/p>$/,' This finding provides context but does not establish the local magnitude of the problem.</p>')+html.slice(insert);
            problems.push(id+': a background finding from the same paper is shown for context. Check relevance and add direct evidence of the problem.');
            break;
          }catch{continue}
        }
      }
      if(id==='statementOfProblem'&&timingTopic(title)&&!parsed[id].some((row:any)=>typeof row?.finding==='string'&&timingRate(row.finding)&&html.includes(row.finding.replace(/[.?!]+$/,'')))){
        problems.push(id+': Check the timing of the first antenatal visit. Delivery location, number of contacts and travel time are not measures of early attendance. Add a directly supported rate or explain the gap.');
      }
      const [item]=readNotesDraft({section:group.section,fields:{[id]:instruction}},JSON.stringify({[id]:html}),refs,papers,title,protocol);
      if(group.section==='chapter2'||['background','statementOfProblem'].includes(id))checkedAttribution(item.html,papers);
      if(id==='body'&&!item.html.includes('<h3>2.1.'+(batch.part+1)+' '))throw Error('Check objective heading '+(batch.part+1)+'.');
      if(id==='body'){
        const gaps=synthesisIssues(parsed.body.synthesis);
        if(citedStudies(papers,item.html).length<2)gaps.unshift('check that at least two findings are still available');
        if(gaps.length)problems.push('Theme '+(batch.part+1)+' synthesis: '+gaps.join('; ')+'.');
      }
      items.push(item);
    }catch(e){
      problems.push(id+': '+(e instanceof Error?e.message:'Check this section.'));
      if(id==='introduction'&&group.section==='chapter2'&&Array.isArray(parsed.body?.paragraphs)){
        // Rebuild the opening only from another fully checked finding on this theme.
        const topic=title.split(/\s+(?:among|at a selected)\s+/i)[0];
        for(const row of parsed.body.paragraphs){
          if(!row||typeof row.finding!=='string'||/\d/.test(row.finding))continue;
          try{
            const subject=topic.split(/\s+in the outpatient department\b/i)[0].replace(/[.?!]+$/,'');
            const lead='The review examines '+(subject===subject.toUpperCase()?subject.toLowerCase():subject[0].toLowerCase()+subject.slice(1))+'.';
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
  if(group.section==='chapter3'){
    const plain=(id:string)=>(items.find(item=>item.id===id)?.html||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
    problems.push(...recruitmentChecks(plain('sampleSize'),plain('samplingMethod')));
  }
  return {items,problems};
}

export function literatureCoverage(html:string,papers:ChapterSource[],title=''){
  const matched=citedStudies(papers,html);
  const contextual=matched.filter(p=>contextualStudy(title,p));
  const warnings=[];
  if(matched.length<20)warnings.push('Only '+matched.length+' distinct matched works detected in this body. Check the 20 in-text citations and at least 20 distinct cited references in the full document. Do not add unrelated studies.');
  if(contextual.length)warnings.push('Check the population or measure in '+contextual.map(p=>p.citationText).join('; ')+'. Use these studies for context only unless the findings directly address your objective.');
  return warnings.join(' ');
}
