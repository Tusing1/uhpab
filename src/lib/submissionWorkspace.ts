import type { PlanStep, StudentPlan } from './studentPlan';
import type { Advice } from './researchQuality';
import type { Action } from './researchCompanion';
import { finalChecks, type Ratings, type Finding, type practiceGuide } from './submissionReview';
import type { Project } from '@/types';

type Guide = ReturnType<typeof practiceGuide>;
export type Task = {
  target: PlanStep; title: string; detail: string; fix: boolean; editTitle?: boolean;
  area: 'Evidence' | 'Manuscript' | 'Consistency' | 'Assessment';
};

export function submissionTasks(plan:StudentPlan, advice:Advice[], actions:Action[], issues:Finding[], guide:Guide) {
  const tasks: Task[] = [];
  const keys = new Set<string>();
  const add = (task:Task) => {
    const key = JSON.stringify([task.target.section,task.target.component,task.title,task.detail]);
    if (!keys.has(key)) tasks.push(task);
    keys.add(key);
  };
  for (const item of actions) {
    if (item.title.startsWith('Trace ') && plan.missing.some(m=>m.step===item.target)) continue;
    add({...item,area:'Consistency'});
  }
  for (const {citation,step} of plan.missing) add({
    area:'Evidence',target:step,fix:true,title:'Trace '+citation.author+' ('+citation.year+')',
    detail:'No complete matching reference. Check the original publication and reconcile the citation with the reference list.'
  });
  for (const item of advice) {
    if (item.group==='Sources' && item.title.startsWith('Check ') && item.reason.startsWith('No readable matching reference')) continue;
    add({area:item.group==='Sources'?'Evidence':item.group==='Document format'?'Manuscript':'Consistency',
      target:item.target,fix:item.priority==='Fix',title:item.title,detail:item.reason+' '+item.action,editTitle:item.editTitle});
  }
  for (const issue of issues) {
    if (issue.area==='Sources' && plan.missing.some(m=>m.step===issue.target && issue.title===m.citation.author+', '+m.citation.year)) continue;
    add({area:issue.area==='Sources'?'Evidence':'Consistency',target:issue.target,fix:false,
      title:issue.title,detail:issue.why+' '+issue.action});
  }
  for (const group of guide.groups) for (const c of group.criteria) {
    if (c.target && c.earned!==undefined && c.earned<c.marks)
      add({area:'Assessment',target:c.target,fix:true,title:c.label,detail:'Self-assessment: '+c.earned+'/'+c.marks+'. '+c.guidance});
  }
  for (const step of plan.remaining) {
    if (step.section==='appendices' || step.status==='Empty' || step.status==='Check placeholder')
      add({area:'Manuscript',target:step,fix:step.status==='Check placeholder',title:step.label,
        detail:step.status+'. Check the saved section, generated pages or attachments against the requirements for your study.'});
  }
  return tasks.sort((a,b)=>Number(b.fix)-Number(a.fix));
}

export function revisionKey(project: Pick<Project,'userId'|'id'|'updatedAt'|'type'>) {
  if (!project.userId || !project.id || !project.updatedAt) return '';
  return 'submission:v1:'+JSON.stringify([project.userId, project.id, project.type, project.updatedAt]);
}

export function restoreReview(key:string, guide:Guide) {
  const ratings:Ratings={};
  let checks:number[]=[];
  try {
    const data=key && JSON.parse(sessionStorage.getItem(key)||'null');
    for (const g of guide.groups) for (const c of g.criteria) {
      const mark=data?.ratings?.[c.id];
      if (mark===0 || mark===0.5 || mark===1) ratings[c.id]=mark;
    }
    if (Array.isArray(data?.checks)) checks=finalChecks.flatMap((_,i)=>data.checks.includes(i)?[i]:[]);
  } catch { /* Private browsing may not allow tab storage. */ }
  return {ratings,checks};
}
