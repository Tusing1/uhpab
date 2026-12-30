import { getDocumentMarkingGuide, MARKING_RUBRIC_VERSION } from '@/data/markingGuide';
import { extractResearchCitations } from './researchCitations';
import { studentPlan, type PlanStep, type StudentPlan } from './studentPlan';
import { repeats } from './writingCoach';
import { referenceRisks } from './sourceReview';
import { originId } from './reportDraft';
import type { Project } from '@/types';

type Kind='proposal'|'report';
const sections:Record<string,string>={preliminary:'preliminaryPages',introduction:'chapter1',literature:'chapter2',methodology:'chapter3',results:'chapter4',discussion:'chapter5',references:'references',appendices:'appendices'};
const fields:Record<string,string>={
  'title-page':'titlePage','table-of-contents':'tableOfContents','list-of-tables':'listOfTables','key-terms':'definitions',abbreviations:'acronyms',abstract:'abstract',
  background:'background','problem-statement':'statementOfProblem',purpose:'generalObjective',objectives:'specificObjectives','research-questions':'researchQuestions',justification:'justification',significance:'significance',
  'objective-based-literature':'body','literature-organization':'body','apa-citation':'body',
  'study-design':'studyDesign','study-setting':'studySetting','study-population':'studyPopulation',inclusion:'inclusionExclusion',exclusion:'inclusionExclusion','sample-size':'sampleSize',sampling:'samplingMethod',variables:'studyVariables',tools:'researchInstruments','quality-assurance':'qualityControl','data-analysis':'dataPresentation',ethics:'ethicalConsiderations',dissemination:'dissemination',limitations:'limitations',
  'tables-figures':'objectiveFindings','results-interpretation':'objectiveFindings',
  'discussion-objectives':'discussionOfFindings','comparison-literature':'discussionOfFindings','problem-purpose-link':'discussionOfFindings',conclusion:'conclusions',recommendations:'recommendations','nursing-practice':'implicationsToNursingPractice',
  'reference-count':'content','similarity-report':'similarityReport','apa-format':'content',instruments:'tools','consent-form':'ethicalRequirements','introduction-letter':'ethicalRequirements','maps-pictures':'maps','work-plan':'workPlan',budget:'budget'
};
export type Ratings=Record<string,0|0.5|1>;
export function practiceGuide(type:Kind,plan:StudentPlan,ratings:Ratings) {
  const groups=getDocumentMarkingGuide(type).map(g=>{
    const criteria=g.criteria.map(c=>{
      const section=c.id==='apa-format'?'references':sections[g.id];
      const target=plan.steps.find(s=>s.section===section&&s.component===fields[c.id]);
      const fraction=ratings[c.id];
      return {...c,target,earned:fraction===undefined?undefined:c.marks*fraction};
    });
    const reviewed=criteria.filter(c=>c.earned!==undefined);
    return {...g,criteria,earned:reviewed.reduce((n,c)=>n+(c.earned||0),0),
      assessed:reviewed.reduce((n,c)=>n+c.marks,0),remaining:criteria.length-reviewed.length};
  });
  return {groups,total:groups.reduce((n,g)=>n+g.marks,0),earned:groups.reduce((n,g)=>n+g.earned,0),
    assessed:groups.reduce((n,g)=>n+g.assessed,0),remaining:groups.reduce((n,g)=>n+g.remaining,0)};
}
export function linkedProposal(report:Project,projects:Project[]){
  if(!report || report.type!=='report')return undefined;
  const id=originId(report);
  return id && report.userId ? projects.find(p=>p.id===id && p.type==='proposal' && p.userId===report.userId && p.schoolId===report.schoolId):undefined;
}
export type Finding={area:'Sources'|'Wording'|'Proposal';title:string;why:string;action:string;target:PlanStep;other?:PlanStep;before?:string;after?:string};
const normalize=(s:string)=>s.replace(/\s+/g,' ').trim().toLowerCase();
export function submissionIssues(plan:StudentPlan,title:string,proposal?:Project) {
  const rows:Finding[]=[];
  const {audit,refs,chapters}=plan;
  const addSource=(why:string,action:string)=>rows.push({area:'Sources',title:'Review the reference list',why,action,target:refs});
  for(const step of plan.steps.filter(s=>s!==refs && s.text)){
    for(const c of extractResearchCitations(step.text)){
      if(!audit.keys.has(c.key)||audit.repeated.includes(c.key)){
        rows.push({area:'Sources',title:c.author+', '+c.year,why:audit.keys.has(c.key)?'More than one entry has this author and year.':'No complete matching entry detected.',
          action:'Check the cited passage against the original. Match the author, year and any letter suffix in both places.',target:step,other:refs});
      }
    }
  }
  for(const risk of referenceRisks(refs.text))addSource(risk,'Compare the original publication with this entry.');
  for(const text of audit.incomplete)addSource(text.slice(0,130),'Check the author, date, title and publication details.');
  for(const text of audit.unused)addSource(text.slice(0,130),'No matching citation detected. Find the passage or remove an unused entry after checking.');
  for(const h of repeats(chapters)){
    rows.push({area:'Wording',title:'Repeated sentence',why:h.first.label+' and '+h.again.label,after:h.sentence.slice(0,240),
      action:'Keep intentional restatements. Otherwise explain the new point in your own words and cite the source.',target:h.again,other:h.first});
  }
  for(const step of chapters){
    for(const match of step.text.matchAll(/“([^”]{20,})”|"([^"]{20,})"/g)){
      const start=match.index||0;
      const around=step.text.slice(Math.max(0,start-120),start+match[0].length+100);
      if(!extractResearchCitations(around).length || !/\b(?:pp?\.|pages?|para\.|paragraphs?)\s*\d+/i.test(around))
        rows.push({area:'Wording',title:'Check a direct quotation',why:'A nearby author, year or location may be missing.',after:match[0].slice(0,200),action:'Compare with the original and supply a page, paragraph or appropriate locator.',target:step});
    }
  }
  if(proposal?.type==='proposal' && proposal.chapters?.chapter1){
    const source=studentPlan(proposal,'proposal');
    const compare=(step:PlanStep,before:string,after:string)=>{
      if(normalize(before)===normalize(after))return;
      rows.push({area:'Proposal',title:step.label,why:'The linked proposal and report differ.',before:before||'Blank in proposal',after:after||'Blank in report',target:step,
        action:'Explain intentional changes, including planned versus actual numbers. Keep the report faithful to what happened.'});
    };
    const cover=plan.steps.find(s=>s.component==='titlePage');
    if(cover)compare(cover,proposal.title,title);
    for(const step of chapters.filter(s=>['generalObjective','specificObjectives','researchQuestions','studyDesign','studySetting','studyPopulation','sampleSize','samplingMethod','inclusionExclusion','studyVariables','researchInstruments','dataCollection'].includes(s.component))){
      const old=source.chapters.find(s=>s.section===step.section&&s.component===step.component);
      if(old)compare(step,old.text,step.text);
    }
  }
  return rows;
}
export const finalChecks=[
  'Compare claims, numbers and quotations with the original evidence.',
  'Confirm permissions, signatures and removal of identifying details.',
  'Update Word fields and check the contents and figure lists against the pages.',
  'Open the PDF and check cover, Roman preliminaries and Chapter One starting at 1.',
  'Check split tables, chart labels, appendix images and reference indentation.',
  'Confirm school requirements and supervisor feedback before submission.'
];
export function reviewRecord(guide:ReturnType<typeof practiceGuide>,issues:Finding[],checks:number[]){
  return ['Practice self-assessment '+MARKING_RUBRIC_VERSION,'Student ratings only. Unrated criteria are pending.',
    ...guide.groups.flatMap(g=>['',g.title+' | '+g.earned+' of '+g.assessed+' rated marks, '+g.marks+' available',
      ...g.criteria.map(c=>(c.earned===undefined?'Pending':c.earned+'/'+c.marks)+' | '+c.label)]),
    '', 'Follow-up checks',...issues.map(i=>'[ ] '+i.area+' | '+i.target.label+' | '+i.title+' | '+i.why+' | '+i.action),
    '',...finalChecks.map((c,i)=>(checks.includes(i)?'[x] ':'[ ] ')+c)].join('\n');
}
