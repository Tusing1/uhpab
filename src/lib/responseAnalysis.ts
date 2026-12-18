import { reviewObjectives } from './literatureNotes';
import { resultData } from './resultPresentation';
import type { Project } from '../types';
import { interpretation, questionIndex, validateQuestion, type Question } from './studyData';

type Chapters = Record<string,any>;
export type ResponseDataOrigin = NonNullable<Project['chapters']['responseDataOrigin']>;

// Legacy projects may have only a title or a generated disclosure. Never let a
// renamed title or a conflicting project flag override the saved batch.
export function isSimulatedResponseData(c:Chapters, title='') {
  if (c.responseDataOrigin==='simulated' || ['simulated','simulation'].includes(c._responseAnalysis?.origin) ||
      /\bsimulated[\s_-]+data\b/i.test(title)) return true;
  // Legacy copies and drafts written one measure at a time can carry their only
  // disclosure in a Chapter Five paragraph, saved cover or table caption.
  const disclosure = (value:unknown) => typeof value==='string' &&
    /\bSIMULATED DATA ONLY\b|These are simulated data, not field findings|The analysis used simulated data, not field observations/i.test(
      value.replace(/<\/?(?:p|br|div|li|h[1-6]|tr|td|th|section|blockquote|hr)\b[^>]*>/gi,' ').replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;|&#xa0;/gi,' ').replace(/\s+/g,' '));
  return ['preliminaryPages','chapter1','chapter2','chapter3','chapter4','chapter5']
    .some(section=>Object.values(c[section]||{}).some(disclosure)) ||
    (Array.isArray(c._tableFigureRegister) && c._tableFigureRegister.some((row:any)=>disclosure(row?.title)));
}

// Keep the project restriction through later edits without changing the source
// batch, the manuscript text or a student's own review marks.
export function retainSimulation<T extends Chapters>(chapters:T, title:string, previous?:Chapters):T {
  if (chapters.responseDataOrigin==='simulated') return chapters;
  return previous?.responseDataOrigin==='simulated' || isSimulatedResponseData(chapters,title)
    ? {...chapters,responseDataOrigin:'simulated'} : chapters;
}
export type Finding = {
  exclusions?:number[];
  code:string; objective:string; number:number; measure:string; summary:string;
  valid:number; missing:number; total:number; skipped?:number;
  rows:{label:string;frequency:number;percentage:number}[];
};
export type Presentation = 'table'|'bar'|'pie';
export const managed = 'reviewed-responses-v1';
export const canChart = (f:Finding) => f.rows.length>=2 && f.rows.length<=10 && f.rows.every(r=>r.label.length<=38);

// Explicit tuples survive JSONB key reordering. Never include response records.
export function analysisBasis(c:Chapters) {
  const tool=c._researchInstrument || c._studyContext?._researchInstrument;
  return JSON.stringify([reviewObjectives(c),c._objectiveCount,
    Array.isArray(c._dataQuestions) && c._dataQuestions.map(q=>[q?.code,q?.objective,q?.prompt,q?.options,
      ...(q?.paper?['paper',q.paper.codes,q.paper.excluded]:[]),
      ...(q?.askIf?['if',q.askIf.code,q.askIf.answer,q.askIf.signature]:[]),
      ...(q?.score?['points',q.score.domain,q.score.points]:[])]),
    typeof tool==='object' && tool ? [tool.kind,tool.objectiveSignature,tool.questions?.map?.((q:any)=>[q?.objective,q?.text,q?.response,q?.options])] : tool,
    c.appendices?.tools]);
}
const register=(c:Chapters):any[]=>Array.isArray(c._tableFigureRegister)?c._tableFigureRegister:[];
const approved=(c:Chapters)=>register(c).filter(r=>r?.managedBy===managed);
const stamp=(rows:any[])=>JSON.stringify(rows.map(r=>[r.id,r.type,r.title,r.number,r.objectiveKey,r.linkedObjective,r.chartType,r.total,r.note,r.tableId,r.rows?.map?.((v:any)=>[v.label,v.frequency,v.percentage])]));

export function currentAnalysis(c:Chapters):Finding[] {
  const a=c._responseAnalysis;
  if(!a || a.version!==1 || !Array.isArray(a.findings) || !a.findings.length) return [];
  try {
    if(a.basis!==analysisBasis(c) || a.register!==stamp(approved(c)))return [];
    const objectives=reviewObjectives(c);
    const questions:Question[]=c._dataQuestions;
    if(!Array.isArray(questions) || questions.length!==a.findings.length || new Set(a.findings.map((f:Finding)=>f.code)).size!==questions.length)return [];
    for(const f of a.findings as Finding[]){
      const q=questions.find(item=>item.code===f.code);
      if(!q || validateQuestion(q,questions.filter(item=>item!==q),objectives) ||
        f.number!==questionIndex(q,objectives)+1 || f.objective!==objectives[f.number-1] ||
        !f.measure || !f.summary || !Number.isInteger(f.valid) || f.valid<1 ||
        !Number.isInteger(f.missing) || f.missing<0 || f.total!==f.valid+f.missing ||
        !Number.isSafeInteger(f.skipped??0) || (f.skipped??0)<0 || (!q.askIf && f.skipped) ||
        f.total+(f.skipped??0)!==a.findings[0].total+(a.findings[0].skipped??0) ||
        f.total+(f.skipped??0)>5000 || !Array.isArray(f.rows))return [];
      if(q.askIf){
        const gate=a.findings.find((item:Finding)=>item.code===q.askIf!.code);
        if(gate?.rows.find((row:Finding['rows'][number])=>row.label===q.askIf!.answer)?.frequency!==f.total)return [];
      }
      const table=approved(c).find(item=>item.type==='Table' && item.code===f.code);
      if(!table || table.title!==f.measure || table.note!==f.summary || table.total!==f.valid || table.linkedObjective!==f.objective)return [];
      if(q.options.length){
        if(q.paper && (!Array.isArray(f.exclusions)||f.exclusions.length!==q.paper.excluded.length||
          f.exclusions.some(n=>!Number.isSafeInteger(n)||n<0)||f.exclusions.reduce((a,b)=>a+b,0)>f.missing))return [];
        const rows=resultData(f.rows);
        if(rows.length!==q.options.length || rows.reduce((n,r)=>n+r.frequency,0)!==f.valid ||
          rows.some((r,i)=>r.label!==q.options[i] || r.percentage!==f.rows[i].percentage || table.rows[i]?.frequency!==r.frequency || table.rows[i]?.label!==r.label) ||
          f.summary!==interpretation({...f,rows,stats:null,invalid:[]})+skipNote(f.skipped)+paperNote(q,f.exclusions,f.missing))return [];
      } else if(f.rows.length)return [];
    }
    return a.findings;
  } catch {return [];}
}

export function analysisState(c:Chapters) {
  if(!c._responseAnalysis && !approved(c).length)return 'none';
  return currentAnalysis(c).length?'current':'stale';
}

export function paperNote(q:Question,counts:number[]|undefined,missing:number){
  if(!q.paper||!counts||!missing)return '';
  return ' Missing breakdown: '+[...q.paper.excluded.map(([code,label],i)=>code+' ('+label+'): '+counts[i]),'unanswered: '+(missing-counts.reduce((a,b)=>a+b,0))].join('; ')+'.';
}
export const skipNote=(n?:number)=>n?' Skipped by design: '+n+'.':'';
// Whitelist aggregates and normalize key order for comparisons after a JSONB round trip.
function aggregateFindings(findings:Finding[]) {
  return findings.map(({code,objective,number,measure,summary,valid,missing,total,rows,skipped,exclusions})=>({
    ...(exclusions?{exclusions:[...exclusions]}:{}),
    ...(skipped?{skipped}:{}),
    code,objective,number,measure,summary,valid,missing,total,
    rows:rows.map(({label,frequency,percentage})=>({label,frequency,percentage})),
  })).sort((a,b)=>a.number-b.number);
}

export function publishAnalysis(c:Chapters, findings:Finding[], format:Presentation, origin?:ResponseDataOrigin, title='') {
  if(!findings.length)throw Error('Check responses before adding findings.');
  const simulated=isSimulatedResponseData(c,title);
  if(simulated && origin==='collected')throw Error('Simulated responses cannot be relabelled as collected. Use a separate project for fieldwork.');
  const responseDataOrigin:ResponseDataOrigin|undefined=simulated?'simulated':origin ?? c.responseDataOrigin ?? c._responseAnalysis?.origin;
  const items=register(c).filter(item=>item?.managedBy!==managed);
  const next=(type:string)=>type+' 4.'+(1+Math.max(0,...items.map(item=>item?.type===type?Number(String(item.number).split('.').pop())||0:0)));
  const safe=aggregateFindings(findings);
  const previous=c._responseAnalysis?.findings;
  const changed=Array.isArray(previous) && previous.length>0 &&
    JSON.stringify(aggregateFindings(previous))!==JSON.stringify(safe);
  for(const f of safe){
    const table={managedBy:managed,code:f.code,id:managed+'-'+f.code,type:'Table',number:next('Table'),title:f.measure,
      objectiveKey:'objective'+f.number,linkedObjective:f.objective,chartType:'table',rows:f.rows,total:f.valid,note:f.summary};
    items.push(table);
    if(format!=='table' && canChart(f)) items.push({...table,id:table.id+'-figure',type:'Figure',number:next('Figure'),tableId:table.id,chartType:format});
  }
  const output={...c,
    ...(responseDataOrigin ? {responseDataOrigin} : {}),
    ...(changed ? {_previousFindings:previous} : {}),
    _tableFigureRegister:items,_responseAnalysis:{
    ...(responseDataOrigin ? {origin:responseDataOrigin} : {}),
    version:1,basis:analysisBasis(c),findings:safe,register:stamp(items.filter(x=>x.managedBy===managed)),
  }};
  if(!currentAnalysis(output).length)throw Error('These summaries no longer match the questionnaire. Check the coding and import again.');
  return output;
}
