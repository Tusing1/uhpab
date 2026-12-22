import {getComponentContent} from './studentContent';
import {paragraphs} from './researchSynthesis';
import {htmlToDOM, Element, Text, type DOMNode} from 'html-react-parser';

type Chapters=Record<string,unknown>;
export type Entry={term:string;meaning:string};
export type Cost={item:string;quantity:string;rate:string;reason:string};
export type Activity={task:string;start:string;end:string};
export type PreparedPage={section:'preliminaryPages'|'appendices';id:'definitions'|'acronyms'|'budget'|'workPlan';html:string};
const glossary:Record<string,string>={
  AI:'Artificial intelligence',ANC:'Antenatal care',COVID:'Coronavirus disease',HIV:'Human immunodeficiency virus',
  HPV:'Human papillomavirus',SMS:'Short message service',WHO:'World Health Organization',
  UHPAB:'Uganda Health Professions Assessment Board',MOH:'Ministry of Health',
  IPC:'Infection prevention and control',CHAMPS:'Child Health and Mortality Prevention Surveillance',
  HCW:'Health care worker',HCF:'Health care facility',UBOS:'Uganda Bureau of Statistics',
  UDHS:'Uganda Demographic and Health Survey',VHT:'Village health team',UGX:'Ugandan shilling'
};
const escape=(s:string)=>s.trim().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const table=(headers:string[],rows:string[][])=>{
  if(!rows.length)throw Error('Add at least one row.');
  const line=(values:string[],tag:string)=>'<tr>'+values.map(v=>'<'+tag+'>'+escape(v)+'</'+tag+'>').join('')+'</tr>';
  return '<table><thead>'+line(headers,'th')+'</thead><tbody>'+rows.map(r=>line(r,'td')).join('')+'</tbody></table>';
};

export function abbreviationEntries(chapters:Chapters):Entry[]{
  const text=Object.entries(chapters).filter(([k])=>/^chapter[1-5]$|^appendices$/.test(k))
    .flatMap(([,fields])=>Object.values(fields||{}).flatMap(paragraphs)).join(' ');
  const names=new Set(text.replace(/\bEVER(?=[ -]screening\b)/g,'ever').match(/\b[A-Z]{2,10}(?:-[0-9]{1,2})?\b/g)||[]);
  return [...names].filter(k=>!(/^(?:ID|YES|NO|DATA|ONLY|SIMULATED|THE|AND|OR|NOT|SECTION|PART|FOR|CHAPTER|TITLE|STUDY|TO|IN)$/.test(k)))
    .sort().map(term=>({term,meaning:glossary[term]||(term==='COVID-19'?'Coronavirus disease 2019':
      term==='CC'&&/\bcervical cancer screening\b/i.test(text)?'Cervical cancer':'')}));
}
function cellText(node:DOMNode):string{
  if(node instanceof Text)return node.data;
  return node instanceof Element?(node.children as DOMNode[]).map(cellText).join(' '):'';
}
export function instrumentItems(chapters:Chapters){
  const questions:{code:string;question:string;binary:boolean}[]=[];

  function walk(nodes:DOMNode[]){
    for(const n of nodes){
      if(!(n instanceof Element))continue;
      if(n.name!=='tr'){walk(n.children as DOMNode[]);continue}
      const values=(n.children as DOMNode[]).filter(c=>c instanceof Element&&c.name==='td').map(c=>cellText(c).trim());
      const [code,question,...options]=values;
      if(!/^[A-Z]{1,3}\d{1,3}$/.test(code)||!question?.endsWith('?'))continue;
      const labels=options.join(' ').replace(/[\[\]();:,/0-9.=\u25a1\u2610]/g,' ').toLowerCase().trim().split(/\s+/);
      const binary=labels.length===2&&labels.includes('yes')&&labels.includes('no');
      if(questions.some(q=>q.code===code))continue;
      questions.push({code,question,binary});
    }
  }
  walk(htmlToDOM(getComponentContent(chapters,'appendices','tools')));
  return questions;
}
export function instrumentDefinitions(chapters:Chapters):Entry[]{
  const objectives=paragraphs(getComponentContent(chapters,'chapter1','specificObjectives'));
  return instrumentItems(chapters).filter(q=>q.binary).map(({code,question})=>{
    const index=code.charCodeAt(0)-65;
    const construct=/^[A-Z]1$/.test(code)&&objectives[index]?.match(/\breporting (.+?) at a selected\b/i)?.[1];
    const term=construct?construct[0].toUpperCase()+construct.slice(1):code;
    return {term,meaning:'An affirmative response to item '+code+', “'+question+'”'};
  });
}
function instrumentTotal(text:string){
  const counts=text.matchAll(/\b(?:with|has|contains?|comprises?|consists of) (one|two|three|four|five|six|seven|eight|nine|ten|\d+) (?:items?|questions?)\b/gi);
  return Array.from(counts).find(m=>{
    const subject=text.slice(0,m.index).split(/[.!?;:\n]/).pop()||'';
    return !/\b(?:section|part|domain|objective|subscale)\b(?!.*\b(?:questionnaire|instrument|tool|survey)\b)/i.test(subject);
  });
}
export function instrumentDiscrepancy(chapters:Chapters){
  const items=instrumentItems(chapters);
  if(!items.length)return;
  const text=paragraphs(getComponentContent(chapters,'chapter3','researchInstruments')).join(' ');
  const count=instrumentTotal(text);
  if(!count)return;
  const n=Number(count[1])||'zero one two three four five six seven eight nine ten'.split(' ').indexOf(count[1].toLowerCase());
  if(n!==items.length)return 'The instrument description states '+n+' items. The appendix has '+items.length+' distinct coded questions ('+items.map(q=>q.code).join(', ')+'). Check demographic items and the scoring key separately.';

}

// Replace an inconsistent item count only when the full questionnaire is a
// coded table and the description includes the same objective item codes.
export function instrumentCountPreview(chapters:Chapters){
  if(!instrumentDiscrepancy(chapters))return;
  const items=instrumentItems(chapters);
  const html=getComponentContent(chapters,'chapter3','researchInstruments');
  if(!items.some(q=>q.binary)||!items.filter(q=>q.binary).every(q=>new RegExp('\\b'+q.code+'\\b').test(html)))return;
  if(/<(?:table|blockquote|a)\b/i.test(html))return;
  const match=instrumentTotal(html);
  if(!match||match.index===undefined)return;
  const phrase=match[0];
  const replacement=phrase.slice(0,phrase.indexOf(match[1]))+items.length+' coded questions'+(html.includes(': D1')?'':' ('+items.map(q=>q.code).join(', ')+')');
  const revised=html.slice(0,match.index)+replacement+html.slice(match.index+phrase.length);
  return revised===html?undefined:revised;
}
export function termPage(id:'definitions'|'acronyms',rows:Entry[]):PreparedPage{
  const seen=new Set<string>();
  if(!rows.length)throw Error('Add a term and its meaning.');
  const entries=rows.map(({term,meaning})=>{
    const label=id==='acronyms'?term.trim().toUpperCase():term.trim();
    if(!label||!meaning.trim()||seen.has(label.toLowerCase()))throw Error('Give each distinct term one meaning.');
    seen.add(label.toLowerCase());
    return {label,meaning};
  });
  if(id==='acronyms')entries.sort((a,b)=>a.label.localeCompare(b.label));
  return {section:'preliminaryPages',id,html:entries.map(e=>'<p><strong>'+escape(e.label)+':</strong> '+escape(e.meaning)+'</p>').join('')};
}
const money=(n:number)=>n.toLocaleString('en-US');
export function budgetPage(items:Cost[],training=false):PreparedPage{
  let total=0;
  const rows=items.map(({item,quantity,rate,reason})=>{
    if(!item.trim()||!reason.trim()||!(/^[1-9]\d*$/.test(quantity)&&/^\d+$/.test(rate)))throw Error('Enter an item, positive whole quantity, whole UGX rate and purpose for every row.');
    const subtotal=Number(quantity)*Number(rate);
    total+=subtotal;
    if(!Number.isSafeInteger(Number(quantity))||!Number.isSafeInteger(total))throw Error('Check the budget amounts.');
    return [item,quantity,money(Number(rate)),money(subtotal),reason];
  });
  if(!rows.length)throw Error('Add at least one cost.');
  rows.push(['Total','','',money(total),'']);
  const label=training?'Illustrative training estimates in Ugandan shillings, not price quotations or approved expenditure.':'Proposed expenditure in Ugandan shillings.';
  return {section:'appendices',id:'budget',html:'<p>'+label+'</p><p>Table 6.1: Estimated study costs (UGX)</p>'+table(['Item','Quantity','Unit rate','Total cost','Purpose'],rows)};
}
function month(value:string){
  if(!/^(?:19|20|21)\d\d-(?:0[1-9]|1[0-2])$/.test(value))throw Error('Choose the start and end month for each activity.');
  return Number(value.slice(0,4))*12+Number(value.slice(5))-1;
}
export function schedulePage(activities:Activity[]):PreparedPage{
  if(!activities.length)throw Error('Add an activity.');
  const dates=activities.map(a=>{
    const start=month(a.start),end=month(a.end);
    if(!a.task.trim()||end<start)throw Error('Name each activity and check its dates.');
    return {...a,start,end};
  }).sort((a,b)=>a.start-b.start);
  const collection=dates.filter(a=>/\b(?:collect(?:ion of)? data|data collection|fieldwork)\b/i.test(a.task)&&!/\bpilot\b/i.test(a.task));
  if(collection.length){
    const finish=Math.max(...collection.map(a=>a.end));
    if(dates.some(a=>/\b(?:permissions?|approvals?|clearance)\b/i.test(a.task)&&a.end>collection[0].start))
      throw Error('Finish approvals before data collection begins.');
    if(dates.some(a=>/\b(?:dissemination|disseminate|final submission)\b/i.test(a.task)&&a.start<finish))
      throw Error('Place dissemination after collection and analysis.');
  }
  const first=dates[0].start,last=Math.max(...dates.map(a=>a.end));
  if(last-first>=36)throw Error('Keep the work plan within 36 months.');
  const periods=Array.from({length:last-first+1},(_,i)=>first+i);
  const labels=periods.map(m=>'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m%12]+' '+Math.floor(m/12));
  return {section:'appendices',id:'workPlan',html:'<p>Proposed schedule. Fieldwork depends on prior approval.</p><p>Table 7.1: Schedule of study activities</p>'+table(['Activity',...labels],dates.map(a=>[a.task,...periods.map(m=>m>=a.start&&m<=a.end?'X':'')]))};
}
