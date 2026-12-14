import { resultData } from './resultPresentation';
import type { StudentPlan, PlanStep } from './studentPlan';
import { parseResearchTopic } from './researchFormulation';
import { compareStudySteps, objectiveTerms } from './studyComparison';
import { getComponentContent } from './studentContent';
import { objectiveKey, usableStudies, type ReviewGroup } from './literatureNotes';
import { traceReport } from './reportTrace';
import { inspectManuscript } from './manuscriptCorrection';
import { referenceRisks } from './sourceReview';
import type { WritingForm } from './projectWritingFlow';

type Kind = 'proposal' | 'report';
type Project = Pick<WritingForm,'title'|'chapters'> & {type:Kind};
export const categories = ['Topic and feasibility','Objectives and questions','Literature and gaps','Sources','Methods and sample','Across chapters','Document format'] as const;
export type Advice = {group: typeof categories[number]; title:string; reason:string; action:string; target:PlanStep; priority:'Fix'|'Review'; editTitle?:boolean};

export function sampleArithmetic(percent:string, margin:string, confidence:string) {
  const z = ({'90':1.645,'95':1.96,'99':2.576} as Record<string,number>)[confidence];
  const valid = (s:string) => /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s.trim()) && Number(s)>0 && Number(s)<100;
  if (!valid(percent) || !valid(margin) || !Number.isFinite(z)) return null;
  const p=Number(percent)/100, d=Number(margin)/100;
  const raw = z*z*p*(1-p)/(d*d);
  const n=Math.ceil(raw);
  if (!Number.isSafeInteger(n) || n < 1) return null;
  return {z, raw, n, sparse: n*p < 10 || n*(1-p) < 10};
}

// Restrict comparisons to explicit counts. Dates, formula inputs and percentages are not sample targets.
export function statedCount(value:string) {
  const counts = new Set<number>();
  for (const match of value.replace(/(\d),(?=\d{3}\b)/g,'$1').matchAll(/\b(?:sample size(?:\s+of|\s+(?:is|was|will be))?\s*[:=]?|n\s*=|(?:enrolled|recruited|included|surveyed|interviewed))\s*(\d{1,7})\b(?!\.\d|\s*%)/gi))
    if (!match[0].startsWith('N')) counts.add(Number(match[1]));
  return counts.size === 1 ? [...counts][0] : undefined;
}

export function invitationCount(base:number,rate:string) {
  if (!Number.isSafeInteger(base*1000000) || base<1 || !/^\d+(?:\.\d{1,4})?$/.test(rate.trim()) || Number(rate)>=100) return null;
  return Math.ceil(base*1000000/(1000000-Math.round(Number(rate)*10000)));
}

export function researchQuality(project:Project, plan:StudentPlan) {
  const {chapters,type,title} = project;
  const advice:Advice[]=[];
  const find=(section:string, component:string)=>plan.steps.find(step=>step.section===section && step.component===component);
  const text=(s:string,c:string)=>find(s,c)?.text || '';
  const add=(group:number, section:string, component:string, label:string, reason:string, action:string, fix=false, editTitle=false)=>{
    const target=find(section,component);
    if(target) advice.push({group:categories[group],target,title:label,reason,action,priority:fix?'Fix':'Review',editTitle});
  };
  const fields = (s:string) => Object.fromEntries(plan.steps.filter(x=>x.section===s).map(x=>[x.component,getComponentContent(chapters,s,x.component)]));
  const one=fields('chapter1'), methods=fields('chapter3');
  const design=text('chapter3','studyDesign'), sample=text('chapter3','sampleSize');
  const general=text('chapter1','generalObjective');
  let topic: ReturnType<typeof parseResearchTopic> | undefined;
  try { topic=parseResearchTopic(title); }
  catch {
    add(0,'preliminaryPages','titlePage','Check the scope of the topic','I could not separate the outcome, participant group and study site using the supported title patterns.',
      'Name the issue, who you will study and where. Confirm alternative wording with your supervisor.',!title.trim(),true);
  }
  if (topic) {
    const normalize=(v:string)=>v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const compare=(key:'population'|'setting', id:string)=>{
      const item=text('chapter3',id);
      if(item && !normalize(item).includes(normalize(topic![key]))) add(5,'chapter3',id,'Compare the '+key+' with the title',
        'The title names “'+topic![key]+'”. I did not find that exact phrase here.',
        'Check for equivalent wording. Explain any difference between the target and accessible groups or sites.');
    };
    compare('population','studyPopulation');compare('setting','studySetting');
    if(general){
      const missing=[topic.issue,topic.population,topic.setting].filter(x=>!normalize(general).includes(normalize(x)));
      if(missing.length) add(1,'chapter1','generalObjective','Compare the aim with the title','Check the wording for “'+missing.join('”, “')+'”.',
        'Keep the same outcome, group and site, allowing for equivalent wording.');
    }
  }
  if (!general) add(1,'chapter1','generalObjective','State the overall aim','The general objective is empty.','Use one action verb and the same focus, population and setting as the title.',true);
  const scope=text('chapter1','scope');
  if(!/\b(?:19|20)\d\d\b/.test(scope)) add(0,'chapter1','scope','Check the study period','I could not locate a calendar year in the scope.',
    'Describe the study period and check that access, approvals and recruitment fit the available time.');
  if(!text('chapter3','inclusionExclusion') || !text('chapter3','samplingMethod')) add(0,'chapter3',!text('chapter3','samplingMethod')?'samplingMethod':'inclusionExclusion',
    'Check access to participants','Recruitment or eligibility details are missing.','Explain who is eligible, how you can reach them and how refusal will be handled.',true);
  if(!text('chapter3','ethicalConsiderations')) add(0,'chapter3','ethicalConsiderations','Explain permissions and safeguards','The ethics section is empty.',
    'Describe permissions, voluntary consent and confidentiality. Distinguish planned approvals from those obtained.',true);

  const comparison=compareStudySteps(one,methods);
  const count=chapters._objectiveCount===2?2:chapters._objectiveCount===3?3:undefined;
  if(!comparison.objectives || (count && comparison.objectives!==count)) add(1,'chapter1','specificObjectives','Check the specific objectives',
    'Found '+comparison.objectives+(count?' of '+count+' selected':'')+'.','Put one measurable objective on each line and confirm the count in Study tools.',true);
  const objectives = comparison.rows.map(r=>r.objective).filter(Boolean);
  const groups:ReviewGroup[]=Array.isArray(chapters._literatureNotes)?chapters._literatureNotes:[];
  const sources=Array.isArray(chapters._sourcesLibrary)?chapters._sourcesLibrary:[];
  const body=text('chapter2','body');
  const vocabulary=objectives.map(item=>new Set(objectiveTerms(item)));
  const literatureWords=new Set(objectiveTerms(body));
  const gapPattern=/\b(?:gap|unclear|unknown|understudied|unexplored|unanswered|limited evidence|little is known|few studies|remains? uncertain|not yet|lack of (?:data|evidence))\b/i;
  if (!body) add(2,'chapter2','body','Build the literature review','The body of Chapter Two is empty.','Group sources by objective. Compare their populations, methods and findings before describing what remains unknown.',true);
  else if(!gapPattern.test(body)) add(2,'chapter2','body','Make the gap explicit','I could not identify a clear gap statement by wording alone.',
    'Explain what the studies establish, what they leave uncertain in your setting and which objective addresses that uncertainty.');
  const rows=comparison.rows.map(row=>{
    const n=row.number;
    if(row.advice) add(1,'chapter1',!row.objective?'specificObjectives':'researchQuestions','Question '+n,
      row.question || 'No matching question found.',row.advice, !row.question || !row.objective || /repeats|order of your questions/.test(row.advice));
    if (!row.objective) return {...row,studies:0,coverage:'No objective'};
    if (objectives.findIndex(o=>objectiveKey(o)===objectiveKey(row.objective))!==n-1) add(1,'chapter1','specificObjectives','Repeated objective '+n,'The same objective appears earlier.','Check each objective addresses a distinct part of the study.',true);
    if(row.missingMeasure) add(4,'chapter3','researchInstruments','Measurement for objective '+n,
      comparison.measures?'I could not match distinctive objective terms in your variables, tools or collection steps.':'No measurement details found.',
      'Identify the variable or theme, the exact instrument item and how responses are recorded.',!comparison.measures);
    if(row.missingAnalysis) add(4,'chapter3','dataPresentation','Analysis for objective '+n,
      comparison.analysis?'The analysis may use different terms.':'No analysis and presentation plan found.',
      'Explain how these responses answer question '+n+' and how you will present the result.',!comparison.analysis);
    const group=groups.find(g=>typeof g?.objective==='string'&&objectiveKey(g.objective)===objectiveKey(row.objective));
    const studies=group && Array.isArray(group.findings) ? usableStudies({...group,findings:group.findings.filter(f=>typeof f?.location==='string' && typeof f.finding==='string')},sources.filter(Boolean)) : 0;
    const terms=[...vocabulary[n-1]].filter(word=>!vocabulary.some((v,i)=>i!==n-1&&v.has(word)));
    const covered=terms.some(word=>literatureWords.has(word));
    if(body && terms.length && !covered) add(2,'chapter2','body','Literature for objective '+n,
      'I did not find “'+terms.slice(0,3).join('”, “')+'” in the review body.','Locate the relevant studies or explain equivalent terminology. A shared word alone cannot establish coverage.');
    if(group && (studies<2 || !group.comparison?.trim() || !group.gap?.trim())) add(2,'chapter2','body','Develop notes for objective '+n,
      'Notes only, not manuscript evidence. Sources with a finding and location: '+studies+'.',
      studies<2?'Use Compare studies by objective to record findings from different sources you read.':!group.comparison?.trim()?'Compare the findings and explain differences in setting or method.':'Describe what remains uncertain and why your study matters.');
    return {...row,studies,coverage:covered?'Wording found':terms.length?'Check coverage':'Read together'};
  });
  if(groups.some(g=>typeof g?.objective==='string'&&!objectives.some(o=>objectiveKey(o)===objectiveKey(g.objective))))
    add(2,'chapter2','body','Reconnect earlier notes','Some notes refer to an earlier objective.','Compare the old and new wording before reassigning any notes.');
  if (!design) add(4,'chapter3','studyDesign','Explain the design','This section is empty.','Name the design and explain why it fits the questions.',true);
  // Remove only explicit limitations, not a whole sentence that may also make a causal claim.
  const causalClaim = (value:string) => {
    const remaining = value.replace(/\b(?:cannot|can not|could not|does not|did not|do not|will not|unable to|can['’]t)\s+(?:establish|prove|infer|demonstrate|determine|show)\s+(?:a\s+)?(?:causation|causal effects?)\b/gi, '')
      .replace(/\b(?:association|correlation)\s*,?\s*(?:is\s+|does\s+)?not\s+(?:imply\s+)?causation\b/gi, '');
    return /\b(?:causes?|caused|causation|causal effects?)\b/i.test(remaining);
  };
  if (/cross[- ]sectional/i.test(design) && [title,general,text('chapter5','conclusions')].some(causalClaim))
    add(5,'chapter3','studyDesign','Check cause and effect wording','The design mentions a cross-sectional study and the title, aim or conclusions mention causality.',
      'Check whether the evidence establishes time order. Discuss association wording with your supervisor.');
  if (!sample) add(4,'chapter3','sampleSize','Justify the sample','The sample-size section is empty.','Document the method, assumptions and sources, or explain the qualitative recruitment rationale.',true);
  else if(!/\b(?:saturation|census|information power|all eligible|purposive|qualitative)\b/i.test(sample+' '+design) && (!/\d/.test(sample) || !/formula|calculation|confidence|precision|power|margin|proportion|prevalence|equation|sample size table/i.test(sample)))
    add(4,'chapter3','sampleSize','Show how the sample was determined','A calculation or justification was not clear.','Give the method and source for each input, any adjustments and the final target.');
  const approach=design+' '+sample+' '+text('chapter3','samplingMethod');
  const samplingRoute=/\bmixed[- ]methods?\b/i.test(approach)?'Mixed methods':
    /\b(?:census|(?:invite|include|recruit)(?:d|ed)? all eligible)\b/i.test(approach)?'Census':
    /\b(?:qualitative|saturation|information power)\b/i.test(approach)?'Qualitative':'';
  if(sample && samplingRoute==='Census' && !/\d/.test(sample))
    add(4,'chapter3','sampleSize','Explain census coverage','No eligible population count detected.','Give the register date and eligible total if known. Distinguish invitations, responses and exclusions.');
  if(sample && samplingRoute==='Qualitative' && !/saturation|information power|stopping|adequacy|sufficien/i.test(sample))
    add(4,'chapter3','sampleSize','Explain recruitment stopping criteria','The basis for ending recruitment is unclear.','Describe how you assess whether the interviews provide enough information for your objectives.');
  const target=statedCount(sample);
  if(target===0) add(4,'chapter3','sampleSize','Check the zero sample','The stated sample size is zero.','Check your inputs, eligibility and sample calculation.',true);
  if(target!==undefined) for(const [s,c] of [['chapter3','samplingMethod'],['chapter3','dataCollection'],...(type==='report'?[['chapter4','demographicCharacteristics'],['preliminaryPages','abstract']]:[])]){
    const other=statedCount(text(s,c));
    if(other!==undefined && target!==other) add(5,s,c,'Explain the different participant counts',
      'The sample-size section states '+target+' and this section states '+other+'.','Separate the planned target from actual enrolment and analysed responses. Explain exclusions and missing data.');
  }
  if(type==='report' && objectives.length) for(const row of traceReport(chapters)){
    if(row.missing.length || row.newFigures.length || row.unsupported) add(5,row.target.section,row.target.component,'Trace objective '+row.number,row.message,
      'Compare the finding, discussion, conclusion and recommendation against the original results.',!!row.target.empty);
  }
  for(const issue of plan.missing) add(3,'references','content','Check '+issue.citation.author+', '+issue.citation.year,
    'No readable matching reference for '+issue.step.label+'.','Find the publication you used and compare the title, author, date and DOI. Remove unsupported claims.',true);
  for(const risk of referenceRisks(plan.refs.text)) add(3,'references','content','Check publication details',risk,'Compare the entry with the original publication and DOI record.');
  if(plan.audit.incomplete.length || plan.audit.repeated.length || plan.audit.unused.length)
    add(3,'references','content','Reconcile the bibliography',plan.audit.incomplete.length+' incomplete, '+plan.audit.repeated.length+' repeated author–year keys, '+plan.audit.unused.length+' without a detected citation.',
      'Open Submission checks for each entry. Distinguish same-year works with the correct suffixes.',!!plan.audit.incomplete.length);
  if(body && !/\([^)]*(?:(?:19|20)\d\d|n\.d\.)[^)]*\)/i.test(body)) add(3,'chapter2','body','Check the literature evidence','I found no author–year markers in the review body.','Cite each publication where you discuss it and record the full reference.');
  if(type==='report' && Array.isArray(chapters._tableFigureRegister)){
    const seen=new Set<string>();
    for(const item of chapters._tableFigureRegister){
      if(!item || item.managedBy==='objective-findings-v1') continue;
      const label=String(item.number||'Result');
      const issue=(reason:string)=>add(6,'chapter4','objectiveFindings',label+' presentation',reason,
        'Compare the Chapter 4 register with the original data before downloading.',true);
      if(item.linkedObjective && objectiveKey(String(item.linkedObjective))!==objectiveKey(objectives[Number(String(item.objectiveKey).replace('objective',''))-1]||'')) issue('The linked objective has changed. Check the original question and recreate this result under the correct objective.');
      if(seen.has(label)) issue('This caption number occurs more than once.');
      seen.add(label);
      if(!Array.isArray(item.rows)||!item.rows.length){
        if(item.imageName) issue('Only an image name is registered. The export will contain an insertion reminder.');
        continue;
      }
      const rows=item.rows.every((r:any)=>typeof r?.label==='string') ? resultData(item.rows) : [];
      if(!rows.length) issue('Check for missing, repeated or invalid categories and counts.');
      else if((item.total!=null && Number(item.total)!==rows.reduce((n,r)=>n+r.frequency,0)) ||
        rows.some((r,i)=>{
          const pct=item.rows[i].percentage;
          return pct!=null && (!/^\d+(?:\.\d+)?$/.test(String(pct).trim()) || Number(pct)>100 || Math.abs(Number(pct)-r.percentage)>0.051);
        }))
        issue('Saved totals or percentages differ from the counts used for export.');
      if(item.type==='Figure' && (rows.length>10 || rows.some(r=>r.label.length>38)))
        issue('Use a table for more than ten categories or labels over 38 characters.');
    }
  }
  const format=inspectManuscript(project);
  for(const item of format) add(6,item.section,item.component,item.title,item.reason,'Review this section or open manuscript corrections before downloading.',item.blocking);
  for(const step of plan.steps.filter(s=>s.status==='Check placeholder')) add(6,step.section,step.component,step.label,'Bracketed draft reminders remain.','Replace them with confirmed details or remove inapplicable text before submission.',true);
  return {topic,rows,advice:advice.sort((a,b)=>Number(b.priority==='Fix')-Number(a.priority==='Fix')),target,samplingRoute,
    blockers:format.filter(f=>f.blocking).length};
}

export function reviewChecklist(advice:Advice[],plan:StudentPlan) {
  return ['Research review checklist',plan.reviewed+' of '+plan.steps.length+' sections reviewed',
    'Draft checks only. Confirm evidence and formatting with your supervisor.', '',
    ...advice.map(a=>'[ ] '+a.priority+' | '+a.group+' | '+(a.editTitle?'Project title':a.target.label)+' | '+a.action),
    '', 'Unreviewed sections', ...plan.remaining.map(s=>'[ ] '+s.label+' ('+s.status+')'),
    '', '[ ] Inspect the exported document, page numbers, figures and references.'].join('\n');
}
