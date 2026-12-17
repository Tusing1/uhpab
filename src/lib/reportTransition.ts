import { plannedPhrases } from './resultPresentation';
import { paragraphs } from './researchSynthesis';
import { currentAnalysis } from './responseAnalysis';

type Chapters=Record<string,any>;
const labels:Record<string,string>={
  scope:'Study scope', introduction:'Methodology introduction', studyDesign:'Study design',
  studySetting:'Study setting',studyPopulation:'Study population',sampleSize:'Sample size',
  samplingMethod:'Sampling method',inclusionExclusion:'Eligibility',studyVariables:'Variables',
  researchInstruments:'Research instruments',dataCollection:'Data collection',
  dataManagement:'Data management',dataPresentation:'Data presentation',qualityControl:'Quality control',
  ethicalConsiderations:'Ethics',limitations:'Limitations',dissemination:'Dissemination'
};
const escapeText=(text:string)=>text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

export function plannedMethods(chapters:Chapters){
  return Object.entries(labels).flatMap(([key,label])=>{
    const section=key==='scope'?'chapter1':'chapter3';
    const html=chapters[section]?.[key];
    if(typeof html!=='string'||!plannedPhrases(html).length)return [];
    // Only replace plain paragraphs. Rich text, citations and tables stay in the full editor.
    const parts=html.split(/(<p>[^<>]*<\/p>)/i);
    const items=parts.flatMap((part,index)=>{
      if(!/^<p>[^<>]*<\/p>$/i.test(part)||!plannedPhrases(part).length)return [];
      const text=paragraphs(part).join(' ');
      const prefix=text.match(/^(?:Content|Geographical|Time) scope:\s*/i)?.[0]||'';
      const body=text.slice(prefix.length);
      const suggestion=body.replace(/\b(?:will|shall)\b/gi,'would')
        .replace(/\bis expected to\b/gi,'was expected to').replace(/\bplans to\b/gi,'planned to')
        .replace(/\bis going to\b/gi,'was going to').replace(/\bproposes to\b/gi,'proposed to');
      const wording=suggestion.replace(/^(The|A|An|This|Data|Participants|Students|Respondents)\b/,w=>w.toLowerCase());
      return [{index,text,suggestion:prefix+'Under the original protocol, '+wording}];
    });
    return [{section,key,label,html,parts,items}];
  });
}

export function reviseMethod(chapters:Chapters,original:ReturnType<typeof plannedMethods>[number],index:number,text:string,actual=''){
  const current=plannedMethods(chapters).find(x=>x.key===original.key);
  if(!current||current.html!==original.html||!current.items.some(item=>item.index===index))
    throw Error('The original paragraph changed. Reopen it before continuing.');
  if(text.trim().length<15||text.length>8000||plannedPhrases(text).length||/\[\[/.test(text))
    throw Error('Enter the verified procedure or describe the original plan separately, without future-tense promises.');
  const {section,key,parts}=current;
  if(actual&&(actual.trim().length<15||actual.length>2000||plannedPhrases(actual).length||/\[\[/.test(actual)))
    throw Error('Describe the verified activity in the past tense, without placeholders.');
  parts[index]='<p>'+escapeText(text.trim())+(actual?' '+escapeText(actual.trim()):'')+'</p>';
  const body=parts.join('');
  const reviews={...chapters._sectionReviews};
  delete reviews[section+'.'+key];
  return {chapters:{...chapters,[section]:{...chapters[section],[key]:body},_sectionReviews:reviews},changes:[{section,key,body}]};
}

export function reviewedRecordCount(c:Chapters){
  const totals=new Set(currentAnalysis(c).map(row=>row.total));
  return totals.size===1?[...totals][0]:undefined;
}

export function reportNumbers(text:string){
  const issues:string[]=[];
  for(const match of text.matchAll(/\b(\d+)\s*(?:of|\/)\s*(\d+)(?: respondents with valid answers)?\s*\(\s*(\d+(?:\.\d+)?)\s*%\)/gi)){
    const [,n,d,p]=match;
    if(!+d||+n>+d||Math.abs(+p-100*+n/+d)>0.5*10**-(p.split('.')[1]?.length||0)+1e-8)
      issues.push(match[0]);
  }
  return issues;
}
