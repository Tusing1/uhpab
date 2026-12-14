import { resultData } from './resultPresentation';
import { reviewObjectives, objectiveKey } from './literatureNotes';
import { objectiveTerms } from './studyComparison';

export const reportStages = [
  { section: 'chapter4', component: 'objectiveFindings', label: 'Findings', prompt: 'Show the result for this objective. Include the relevant evidence, table or participant account.' },
  { section: 'chapter5', component: 'discussionOfFindings', label: 'Discussion', prompt: 'Explain the finding and compare it with studies from Chapter Two.' },
  { section: 'chapter5', component: 'conclusions', label: 'Conclusions', prompt: 'Answer the objective using the findings. Avoid new figures or claims.' },
  { section: 'chapter5', component: 'recommendations', label: 'Recommendations', prompt: 'Link a practical action to the finding and say who could take it.' }
] as const;
type Chapters = Record<string, unknown>;
export const reportAliases: Record<string,string> = { objectiveFindings: 'results', discussionOfFindings: 'discussion' };
const numbers = ['one','two','three','four','five','six','seven','eight','nine','ten'];
function blocks(value: unknown) {
  if (typeof value !== 'string') return [];
  const lines = value.replace(/<\/(?:p|div|li|h[1-6]|tr)>|<br\s*\/?>/gi,'\n')
    .replace(/<\/(?:td|th)>/gi,' | ').replace(/<[^>]+>/g,'').replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&amp;/gi,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"')
    .split(/[\r\n]+/).map(line=>line.replace(/\s+/g,' ').trim()).filter(Boolean);
  let number = 0;
  return lines.flatMap(line=>{
    const heading = line.match(/^(?:\d+(?:\.\d+)*\.?\s+)?(?:specific\s+)?objective\s*(?:no\.?\s*)?#?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b\s*[.:\u2013\u2014-]?\s*/i);
    if (heading) {
      number = Number(heading[1]) || numbers.indexOf(heading[1].toLowerCase())+1;
      line = line.slice(heading[0].length);
    }
    if (!line || /^(?:\d+(?:\.\d+)*\.?\s+)?(?:findings|discussion(?: of findings)?|conclusions?|recommendations?)\s*:?$/i.test(line)) return [];
    if (/\[\[|\[(?:insert|add|verify|enter|provide|replace)\b/i.test(line)) return [];
    return [{number,line}];
  });
}
function percentages(text: string) {
  return [...new Set(Array.from(text.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:%|per\s*cent\b)/gi), m=>Number(m[1])))];
}

export function traceReport(chapters: Chapters) {
  const objectives=reviewObjectives(chapters);
  const vocabulary=objectives.map(text=>new Set(objectiveTerms(text)));
  const repeated = new Set(objectives.map(objectiveKey));
  const stages=reportStages.map(stage=>{
    const data=chapters[stage.section] as Record<string,unknown> | undefined;
    const raw=data?.[stage.component];
    const lines=blocks(typeof raw==='string' && raw.trim() ? raw : data?.[reportAliases[stage.component]])
      .filter(({line})=>!repeated.has(objectiveKey(line)))
      .map(block=>({...block,terms:new Set(objectiveTerms(block.line))}));
    return {...stage,lines};
  });
  return objectives.map((objective,i)=>{
    const number=i+1;
    const distinct=[...vocabulary[i]].filter(term=>!vocabulary.some((set,j)=>j!==i && set.has(term)));
    const steps=stages.map(({lines,...stage})=>{
      const numbered=lines.filter(block=>block.number===number);
      const matches=numbered.length ? numbered : lines.filter(block=>!block.number && distinct.some(term=>block.terms.has(term)));
      const text=matches.map(m=>m.line).join('\n');
      return {...stage,text,numbered:!!numbered.length,empty:!lines.length};
    });
    const [finding,discussion,conclusion,recommendation]=steps;
    const register=Array.isArray(chapters._tableFigureRegister)?chapters._tableFigureRegister:[];
    const results=register.flatMap(item=>{
      if(item?.linkedObjective && objectiveKey(item.linkedObjective)!==objectiveKey(objective)) return [];
      if(item?.objectiveKey!=='objective'+number || !Array.isArray(item.rows) ||
        !item.rows.every((r:any)=>typeof r?.label==='string')) return [];
      const rows=resultData(item.rows);
      if(!rows.length) return [];
      const total=rows.reduce((sum,r)=>sum+r.frequency,0);
      return [{label:String(item.number), total, rows, title:String(item.title||''),note:String(item.note||'')}];
    });
    const figures=[...percentages(finding.text),...results.flatMap(r=>r.rows.map(row=>row.percentage))];
    const ownDiscussion=discussion.text.split(/\n|(?<=[.!?])\s+/)
      .filter(line=>/\b(?:our (?:study|sample|results|respondents)|this study|we found)\b/i.test(line)
        && !/\b(?:19|20)\d\d\b|compared|whereas|et al/i.test(line)).join(' ');
    const conclusionIssues=percentages(conclusion.text).filter(n=>!figures.includes(n));
    const newFigures=conclusionIssues.length ? conclusionIssues : percentages(ownDiscussion).filter(n=>!figures.includes(n));
    const missing=steps.filter(step=>!step.text);
    const unsupported=!finding.text && !results.length && !!(discussion.text || conclusion.text || recommendation.text);
    let message='';
    if (unsupported) message='I found Chapter Five text but could not locate the finding. Check Chapter Four before relying on this claim.';
    else if (newFigures.length) message='Check '+newFigures.map(n=>n+'%').join(', ')+'. I could not find the same percentage in the matched findings. Compare the denominator and rounding.';
    else if (missing.length) message='Check for a matching passage in '+missing.map(s=>s.label).join(', ')+'.';
    else message='Read the passages together. Does the conclusion stay within the findings, and does the recommendation follow from them?';
    return {number,objective,steps,message,unsupported,newFigures,results,missing,
      target:unsupported ? finding : conclusionIssues.length ? conclusion : newFigures.length ? discussion : missing[0] || finding};
  });
}
