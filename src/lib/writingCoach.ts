import { objectiveTerms } from './studyComparison';
import { reviewObjectives, objectiveKey, sourceLabel, type ReviewGroup } from './literatureNotes';
import type { ChapterSource } from './chapterWorkspace';
import { stripHtmlWithBreaks } from './uhpabWritingEngine';
import { researchQuality } from './researchQuality';
import { studentPlan, type PlanStep } from './studentPlan';
import type { WritingForm } from './projectWritingFlow';

export type CoachDraft = Pick<WritingForm,'title'|'chapters'> & {type:'proposal'|'report'};
export const paragraphs = (html:string) => stripHtmlWithBreaks(html)
  .replace(/&nbsp;|\u00a0/g,' ').split(/\r?\n+/).map(line=>line.trim()).filter(Boolean);

const styleRules = [
  [/\bin order to\b/i,'to'],
  [/\bdue to the fact that\b/i,'because'],
  [/\bat the present time\b/i,'currently'],
  [/\ba large number of\b/i,'many'],
  [/\bin the event that\b/i,'if'],
  [/\bhas the ability to\b/i,'can'],
  [/\bfor the purpose of\b/i,'for'],
] as const;

// Return suggestions only. Never rewrite quotations, HTML or the student's draft.
export function wording(line:string) {
  const prose=line.replace(/“[^”]*”|"[^"]*"|‘[^’]*’|\([^)]*\)|https?:\/\/\S+/g,' ');
  return styleRules.flatMap(([pattern,to])=>{
    const match=prose.match(pattern);
    return match ? [{from:match[0],to}] : [];
  });
}
const sentences=(text:string)=>text.split(/(?<=[.!?])\s+|\n+/).map(s=>s.toLowerCase().replace(/\s+/g,' ').trim())
  .filter(s=>s.split(' ').length>=10);
export function repeats(steps:PlanStep[]) {
  const seen=new Map<string,PlanStep>();
  const hits:{first:PlanStep;again:PlanStep;sentence:string}[]=[];
  for(const step of steps) for(const sentence of sentences(step.text)){
    const first=seen.get(sentence);
    if(first) hits.push({first,again:step,sentence});
    else seen.set(sentence,step);
  }
  return hits;
}

export function evidenceFor(objective:string, groups:ReviewGroup[], sources:ChapterSource[]) {
  const group=groups.find(g=>objectiveKey(g.objective)===objectiveKey(objective));
  const studies=new Set<string>();
  const rows=(group?.findings || []).flatMap(row=>{
    const source=sources.find(s=>s.id===row.sourceId);
    if(!source || !row.location.trim() || !row.finding.trim()) return [];
    const label=sourceLabel(source);
    const identity=(source.title || source.apaReference || source.url || '').trim().toLowerCase().replace(/\s+/g,' ');
    if(!identity) return [];
    studies.add(identity);
    return [{label,location:row.location,finding:row.finding}];
  });
  return {rows,count:studies.size,excluded:(group?.findings.length || 0)-rows.length,
    comparison:group?.comparison?.trim(),gap:group?.gap?.trim()};
}

const paths:Record<string,string[]> = {
  chapter1:['Define the problem and who it affects.','Support the problem with a dated, attributable observation.','Explain what is unknown locally and how your aim addresses it.'],
  chapter2:['Introduce one theme from the selected objective.','Compare findings and cite both studies. Explain whether their settings or methods could account for differences.','Identify what remains unanswered for your population.'],
  chapter3:['Name the method and the objective it serves.','Describe the actual steps, participants and safeguards.','Justify the choice and explain how you handle bias.'],
  chapter4:['Identify the objective and the data collected.','Report the relevant table or theme with its denominator or supporting evidence.','State the observed pattern. Keep explanations for the discussion.'],
  chapter5:['Answer the objective using your own results.','Contrast the finding with a cited study from Chapter Two.','Acknowledge a limitation and propose a proportionate recommendation.'],
};
export function prompts(section:string,component:string,purpose:string,check:string) {
  if(/objective|researchQuestions|introduction|summary|conclusion|definition/i.test(component))
    return [purpose,check];
  return [purpose,...(paths[section] || []),check].filter((s,i,a)=>s && a.indexOf(s)===i);
}

export function coachReview(draft:CoachDraft,section:string,component:string) {
  const plan=studentPlan(draft,draft.type);
  const active=plan.chapters.find(s=>s.section===section && s.component===component);
  const chapter=plan.chapters.filter(s=>s.section===section);
  const objectives=reviewObjectives(draft.chapters);
  const quality=researchQuality(draft,plan);
  const feedback=quality.advice.filter(a=>a.target.section===section || a.group==='Across chapters')
    .sort((a,b)=>Number(b.target===active)-Number(a.target===active));
  const duplicates=repeats(plan.chapters).filter(h=>h.first.section===section || h.again.section===section);
  const missing=plan.missing.filter(m=>m.step.section===section);
  return {chapter,active,objectives,feedback,duplicates,missing,plan};
}
export type Review=ReturnType<typeof coachReview>;

export function objectiveLinks(steps:PlanStep[],section:string,objective:string) {
  const terms=new Set(objectiveTerms(objective));
  return steps.filter(s=>s.section!==section && s.text).map(step=>{
    const words=new Set(objectiveTerms(step.text));
    const matches=[...terms].filter(t=>words.has(t));
    return {step,matches};
  }).sort((a,b)=>b.matches.length-a.matches.length);
}

export function practice(review:Review,objective:string,report:boolean) {
  const find=(section:string,key?:string)=>review.plan.chapters.find(s=>s.section===section && s.text && (!key || s.component===key));
  const questions=[
    ['Why does this problem matter in your setting?',find('chapter1','statementOfProblem'),'Name the affected group, give a supported observation and explain the local gap.'],
    ['What does this objective add to your overall aim?',find('chapter1','generalObjective'),'Define the outcome and explain how you would recognise it.'],
    ['Which studies informed this objective, and where do they disagree?',find('chapter2','body'),'Name the authors, findings and one difference in design or setting.'],
    ['Why did you choose this design?',find('chapter3','studyDesign'),'Compare an alternative and name a limitation of your choice.'],
    ['How did you decide whom to include?',find('chapter3','sampleSize'),'Explain eligibility, sampling and the basis for the number.'],
  ] as const;
  const cards:{question:string;step:PlanStep|undefined;hint:string;objective:string}[]=questions.map(([question,step,hint])=>({question,step,hint,objective}));
  if(report) cards.push({question:'Which result supports your conclusion?',step:find('chapter4','objectiveFindings'),hint:'Identify the exact figure or theme, a limitation and a recommendation.',objective});
  return cards;
}
