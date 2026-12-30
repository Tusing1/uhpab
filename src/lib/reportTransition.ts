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


const introductions:Record<string,string>={
  introduction:'Study introduction',background:'Background',statementOfProblem:'Problem statement',
  generalObjective:'Purpose',specificObjectives:'Specific objectives',researchQuestions:'Research questions',
  justification:'Justification',significance:'Significance'
};
const sections:Record<string,Record<string,string>>={
  chapter1:{...introductions,scope:labels.scope},chapter2:{introduction:'Literature introduction',body:'Literature review'},
  chapter3:Object.fromEntries(Object.entries(labels).filter(([key])=>key!=='scope'))
};

function proposedText(part:string,section:string){
  // Preserve markup byte for byte. Never convert a plan to an assertion of fieldwork.
  const question=/([“"][^"“”<>]*\?[”"])/g;
  const outsideQuestions=section==='chapter3'?part.replace(question,''):part;
  if(/["“”]|&quot;|https?:|\[\[/.test(outsideQuestions.replace(/<[^>]+>/g,''))||
    /<(?!(?:\/?(?:p|span|strong|em|b|i|u|br|a)\b))/i.test(part))return part;
  return part.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>|[“"][^"“”<>]*\?[”"])/gi).map(chunk=>{
    if(/^[<“"]/.test(chunk))return chunk;
    return chunk.split(/(?<=[.!?])(?=\s)/).map(sentence=>{
      if(!plannedPhrases(sentence).length)return sentence;
      const studySubject=/\b(?:this|the|an|our|a short)\s+(?:proposed |planned |descriptive |anonymous )?(?:survey|study|research|project|investigation|census)\b/i;
      const findingSubject=/^\s*(?:It|(?:The )?(?:findings|results|proportions)) will (?:also )?(?:allow|add|provide|give|distinguish|estimate|describe|examine|assess|benefit|not represent|be reported|be presented|be usable|be limited|be useful)\b/i;
      const plannedOutcome=section==='chapter1'&&/\b(?:outcomes? will be measured|benchmark against which [^.!?]+ will be described|researcher will gain experience|(?:findings|results) will not represent|(?:findings|results) describe [^.!?]+ and will not support)\b/i.test(sentence);
      if(section==='chapter1'&&/^(?:\s*(?:They|The results|The findings)|\s*The findings [^.!?]* though they) will not establish (?:causes?|causation)\b/i.test(sentence))
        return sentence.replace(/will not establish/i,'cannot establish');
      if(section!=='chapter3'&&!plannedOutcome&&!/\b(?:practical use|implementation|application) will depend on\b/i.test(sentence)&&!studySubject.test(sentence)&&!findingSubject.test(sentence))return sentence;
      if(/\b(?:future research|future stud\w+|further research|future survey|predicts?|according to(?! institutional (?:review )?requirements)|said|believes?|et al\.?)\b/i.test(sentence))return sentence;
      return sentence
        .replace(/\bthe researcher will gain experience\b/gi,'the researcher could gain experience')
        .replace(/\b([Ff]indings) will benefit\b/g,'$1 could benefit')
        .replace(/\b(The|This) (survey|study) will (cover|describe|run|ask|examine|estimate)\b/g,'$1 $2 was designed to $3')
        .replace(/\bThe study was designed to run from/g,'The proposed study period was from')
        .replace(/\bAn anonymous survey will describe\b/g,'The proposed anonymous survey was designed to describe')
        .replace(/\b(?:will|shall)\b(?=\s+[a-z])/g,'would')
        .replace(/\bis expected to\b/g,'was expected to').replace(/\bplans to\b/g,'planned to')
        .replace(/\bis going to\b/g,'was going to').replace(/\bproposes to\b/g,'proposed to');
    }).join('');
  }).join('');
}

export function plannedMethods(chapters:Chapters){
  return Object.entries(sections).flatMap(([section,fields])=>Object.entries(fields).flatMap(([key,label])=>{
    const html=chapters[section]?.[key];
    if(typeof html!=='string'||!plannedPhrases(html).length)return [];
    const markup=/<[a-z][^>]*>/i.test(html);
    const parts=markup?html.split(/(<(?:table|blockquote|pre|code|script|style)\b[^>]*>[\s\S]*?<\/(?:table|blockquote|pre|code|script|style)>|<p\b[^>]*>[\s\S]*?<\/p>)/i):html.split(/(\r?\n)/);
    const items=parts.flatMap((part,index)=>{
      if((markup&&!/^<p\b[^>]*>[\s\S]*<\/p>$/i.test(part))||!plannedPhrases(part).length)return [];
      const proposed=proposedText(part,section);
      const text=paragraphs(part).join(' ');
      const suggestion=paragraphs(proposed).join(' ');
      const editable=!markup||/^<p>[^<>]*<\/p>$/i.test(part);
      if(text===suggestion&&!editable)return [];
      return [{index,text,suggestion,proposed,editable}];
    });
    return [{section,key,label,html,parts,items}];
  }));
}

type Change={section:string;key:string;body:string};
export function applyRevisions(chapters:Chapters,changes:Change[]){
  const next:Chapters={...chapters,_writingUndo:{...chapters._writingUndo},_sectionReviews:{...chapters._sectionReviews}};
  for(const {section,key,body} of changes){
    const id=section+'.'+key;
    next._writingUndo[id]=chapters[section][key];
    delete next._sectionReviews[id];
    next[section]={...next[section],[key]:body};
  }
  return {chapters:next,changes};
}

export function reviseMethod(chapters:Chapters,original:ReturnType<typeof plannedMethods>[number],index:number,text:string,actual=''){
  const current=plannedMethods(chapters).find(x=>x.section===original.section&&x.key===original.key);
  if(!current||current.html!==original.html||!current.items.some(item=>item.index===index&&item.editable))
    throw Error('The original paragraph changed. Reopen it before continuing.');
  if(text.trim().length<15||text.length>8000||plannedPhrases(text).length||/\[\[/.test(text))
    throw Error('Enter the verified procedure or describe the original plan separately, without future-tense promises.');
  const {section,key,parts}=current;
  if(actual&&(actual.trim().length<15||actual.length>2000||plannedPhrases(actual).length||/\[\[/.test(actual)))
    throw Error('Describe the verified activity in the past tense, without placeholders.');
  const content=escapeText(text.trim())+(actual?' '+escapeText(actual.trim()):'');
  parts[index]=/^<p>/i.test(parts[index])?'<p>'+content+'</p>':content;
  return applyRevisions(chapters,[{section,key,body:parts.join('')}]);
}

export function reviewedRecordCount(c:Chapters){
  const totals=new Set(currentAnalysis(c).map(row=>row.total+(row.skipped??0)));
  return totals.size===1?[...totals][0]:undefined;
}

export function resultArithmetic(text:string){
  const issues = new Map<string,string>();
  // Require an explicit base. Never substitute the full sample for valid answers.
  const count = String.raw`(\d{1,3}(?:,\d{3})+|\d+)`;
  const ratio = count + String.raw`\s*(?:out\s+of|of|\/)\s*` + count;
  const people = String.raw`(?:\s+(?:respondents with valid answers|(?:valid )?(?:simulated )?(?:responses|records|answers)|participants|respondents|nurses|mothers|students|trainees|midwives|women|children))?`;
  const pct = String.raw`(\d+(?:\.\d+)?)\s*%`;
  const patterns = [
    ratio + people + String.raw`\s*\(\s*` + pct,
    pct + String.raw`\s*\(\s*` + ratio + people,
  ];
  patterns.forEach((pattern,index)=>{
    for(const m of text.matchAll(new RegExp('(?<![\\d.,/+-])\\b'+pattern+'\\s*\\)','gi'))){
      const [a,b,p] = index ? [m[2],m[3],m[1]] : [m[1],m[2],m[3]];
      const n=Number(a.replace(/,/g,'')), d=Number(b.replace(/,/g,''));
      if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d))continue;
      const places=p.split('.')[1]?.length||0;
      const actual=100*n/d;
      if(!d||n>d) issues.set(m[0],'Check the count and denominator against the original data.');
      else if(+p>100 || Math.abs(+p-actual)>0.5*10**-places+1e-8)
        issues.set(m[0],'If the counts are correct, '+a+' of '+b+' is '+Number(actual.toFixed(Math.min(6,Math.max(1,places))))+'%. Check the source table.');
    }
  });
  return issues;
}

export function reportNumbers(text:string){
  return [...resultArithmetic(text).keys()];
}
