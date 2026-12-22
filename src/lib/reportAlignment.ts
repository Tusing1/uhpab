import { currentAnalysis, isSimulatedResponseData, type Finding } from './responseAnalysis';
import { paragraphs, resultSentence, selectedSentence } from './researchSynthesis';
import { plannedMethods, reviewedRecordCount } from './reportTransition';
import { abstractResult,findingsIntroduction } from './fullReport';

type Chapters=Record<string,any>;
export type Measures=Record<number,string>;
export type Revision={
  section:string;key:string;label:string;body:string;
  edits:{text:string;suggestion:string}[];
};
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

export function measureChoices(results:Finding[]){
  return [...new Set(results.map(f=>f.number))].flatMap(number=>{
    const items=results.filter(f=>f.number===number);
    const options=items[0].rows.map(r=>r.label).filter(label=>items.every(f=>f.rows.some(r=>r.label===label)));
    return options.length?[{number,options,items}]:[];
  });
}

// Only match known generated sentences, not numbers in citations, edited prose or tables.
function resultRevisions(c:Chapters,results:Finding[],choices:Measures,simulation:boolean){
  const revisions:Revision[]=[];
  if(!results.length)return revisions;
  const options=measureChoices(results);
  const selected=options.flatMap(({number,items,options})=>options.includes(choices[number])?items:[]);
  const targets=[
    ['chapter4','introduction','4.0 Introduction'],
    ['chapter5','introduction','5.0 Introduction'],
    ['preliminaryPages','abstract','Abstract'],
    ['chapter4','objectiveFindings','4.2 Findings by objective'],
    ['chapter5','discussionOfFindings','5.1 Discussion'],
    ['chapter4','demographicCharacteristics','4.1 Characteristics']
  ];
  for(const [section,key,label] of targets){
    const original=c[section]?.[key];
    if(typeof original!=='string')continue;
    const edits:Revision['edits']=[];
    let body=original;
    if(key==='introduction'){
      const notice=simulation?'SIMULATED DATA ONLY. No fieldwork took place. ':'';
      const text=paragraphs(original).join(' ');
      const suggestion=section==='chapter4'&&text===notice+'This chapter presents the questionnaire results in the order of the study objectives.'
        ?findingsIntroduction(c,simulation):section==='chapter5'?text.replace('presents conclusions, recommendations and implications','presents recommendations, conclusions and implications'):text;
      if(suggestion!==text&&original==='<p>'+text+'</p>'){
        edits.push({text,suggestion});body='<p>'+escape(suggestion)+'</p>';
      }
    }
    if(simulation&&key==='demographicCharacteristics'){
      const counts=results.map(f=>f.valid);
      const range=Math.min(...counts)+' to '+Math.max(...counts);
      const text='Valid answers per item: '+range+'. Each item uses its own denominator. No demographic profile has been inferred from the response totals.';
      const suggestion='The analysis included '+reviewedRecordCount(c)+' simulated records. Valid responses ranged from '+range+' per item. These totals describe response completeness, not the demographic characteristics of students. No participant profile is available from these summaries.';
      if(body==='<p>'+text+'</p>'||body===text){
        edits.push({text,suggestion});
        body=body.replace(text,suggestion);
      }
    }
    for(const f of selected){
      const suggestion=selectedSentence(f,choices[f.number],simulation);
      const legacy=f.measure+' '+resultSentence(f);
      const templates=key==='objectiveFindings'?[f.code+': '+legacy]:
        key==='abstract'?[abstractResult(f),legacy]:key==='discussionOfFindings'?[legacy]:[];
      if(templates.length){
        for(const row of f.rows){
          if(row.label!==choices[f.number])templates.push(selectedSentence(f,row.label,simulation));
        }
      }
      for(const text of templates){
        const before=escape(text);
        const after=escape(suggestion);
        const prefix=['<p>','\n','<br>','<br/>','<br />'].find(start=>
          body.includes(start+before+'</p>')||(key==='abstract'&&body.includes(start+before+' ')));
        if(!prefix)continue;
        body=body.replace(prefix+before,()=>prefix+after);
        edits.push({text,suggestion});
        break;
      }
    }
    if(key==='abstract'&&edits.length&&simulation){
      const implication=paragraphs(c.chapter5?.implicationsToNursingPractice)[0];
      if(implication&&body.includes('The analysis summarised')&&!body.includes(implication)&&
        !/\b(?:implications?|could|may|might)\b/i.test(body)&&!/\d|\[\[/.test(implication)&&
        (paragraphs(body).join(' ')+' '+implication).split(/\s+/).length<=300){
        body+='<p>'+escape(implication)+'</p>';
        edits.push({text:'No separate practice implication in the generated abstract.',suggestion:implication});
      }
    }
    if(edits.length&&!(key==='abstract'&&paragraphs(body).join(' ').split(/\s+/).length>300))
      revisions.push({section,key,label,body,edits});
  }
  return revisions;
}

export function reportRevisions(c:Chapters,title:string,choices:Measures){
  const simulation=isSimulatedResponseData(c,title);
  const revisions:Revision[]=[];
  for(const group of plannedMethods(c)){
    const {section,key,label,items,parts}=group;
    const edits=items.filter(row=>row.suggestion!==row.text);
    if(!edits.length)continue;
    for(const item of edits)parts[item.index]=item.proposed;
    const warning='These uses require actual fieldwork. The simulated results cannot guide decisions at the study site.';
    const clarify=simulation&&section==='chapter1'&&key==='significance'&&!parts.join('').includes(warning);
    if(clarify)parts.unshift('<p>'+warning+'</p>');
    revisions.push({section,key,label,body:parts.join(''),edits:clarify?[{text:'Limits of simulated data',suggestion:warning},...edits]:edits});
  }
  const introduction=c.chapter3?.introduction;
  const note='This chapter describes the original study plan. The analysis used simulated data, not field observations. Recruitment, consent and data collection are described as proposed procedures only.';
  if(simulation&&typeof introduction==='string'&&introduction.trim()&&!introduction.includes(note)&&!revisions.some(r=>r.section==='chapter3'&&r.key==='introduction')){
    const text=paragraphs(introduction).join(' ');
    const body='<p>'+note+'</p>'+introduction.replace('instruments and methods to be used','instruments and methods proposed');
    revisions.unshift({section:'chapter3',key:'introduction',label:'Methodology introduction',body,edits:[{text,suggestion:paragraphs(body).join(' ')}]});
  }
  return [...revisions,...resultRevisions(c,currentAnalysis(c),choices,simulation)];
}
