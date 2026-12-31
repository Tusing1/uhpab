import {resultArithmetic,reviewedRecordCount} from './reportTransition';
import {scopeAdvice} from './studyScope';
import {profileSize,profileConflict} from './respondentProfile';
import {chapterFiveReview} from './chapterFiveReview';
import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';
import { inspectManuscript } from './manuscriptCorrection';
import { objectiveDisplays } from './objectiveDisplays';
import { extractResearchCitations } from './researchCitations';
import { plannedPhrases } from './resultPresentation';
import { getComponentContent } from './studentContent';
import {instrumentDiscrepancy} from './manuscriptReadiness';
import {instrumentChecks} from './draftQuality';
import {manuscriptPlainText,manuscriptProseMetrics} from './manuscriptContent';
import {precisionNotice} from './manuscriptPrecision';
import {sectionDraftBudget} from './sectionDraftBudgets';
import {lifetimeConflict} from './reportReasoning';
import type { StudentPlan, PlanStep } from './studentPlan';

type Finding = { rule: string; message: string; pending: boolean; targets: PlanStep[] };
type Chapters = Record<string, unknown>;

function rows(html: string) {
  const result: string[][] = [];
  function content(node: DOMNode): string {
    if (node instanceof Text) return node.data;
    return node instanceof Element ? (node.children as DOMNode[]).map(content).join('') : '';
  }
  function visit(nodes: DOMNode[]) {
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      if (node.name === 'tr') {
        result.push((node.children as DOMNode[]).filter(n => n instanceof Element && /^(td|th)$/.test(n.name)).map(n => content(n).trim()));
      } else visit(node.children as DOMNode[]);
    }
  }
  if (/<table\b/i.test(html)) visit(htmlToDOM(html));
  return result;
}

function checkBudget(table: string[][]) {
  if(table[0]?.join('|')==='Item|Basis|Additional UGX requested' && table.length>2 &&
    table.at(-1)?.[0]==='Total' && table.every(row=>row.length===3 && row[0] && row[1]) &&
    table.slice(1).every(row=>row[2]==='0'))return '';
  const header = table.findIndex(r => /quantity|qty/i.test(r[1]) && /rate|unit/i.test(r[2]) && /cost|total|amount/i.test(r[3]));
  const end = table.findIndex((r,i) => i > header && /^(grand )?total:?$/i.test(r[0]));
  if (header < 0 || end <= header+1) return;
  const amount = (s = '') => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) ? Number(s.replace(/,/g,'')) : NaN;
  let sum = 0;
  for (const row of table.slice(header+1,end)) {
    if (row.length !== 4 && !(row.length===5 && /purpose|justification/i.test(table[header][4]))) return;
    const quantity = amount(row[1].replace(/\s+[a-z]+$/i,''));
    const cost = amount(row[3]);
    const expected = quantity * amount(row[2]);
    if (!Number.isFinite(cost+expected)) return;
    if (Math.abs(expected-cost) > .005) return 'Check '+row[0]+': quantity times rate gives '+Number(expected.toFixed(2))+', not '+cost+'.';
    sum += cost;
  }
  const total = amount(table[end][3]);
  if (!Number.isFinite(total)) return;
  return Math.abs(total-sum) > .005 ? 'Budget rows add up to '+Number(sum.toFixed(2))+', not '+total+'.' : '';
}

import {recruitmentChecks,timedVisit} from './proposalSafeguards';
// Only compare like quantities. A recruitment target is not the achieved sample.
export function academicConsistency(plan: StudentPlan, chapters: Chapters, type: 'proposal'|'report', compactResults=false) {
  const findings: Finding[] = [];
  const find = (section:string, component:string) => plan.steps.find(s=>s.section===section && s.component===component);
  const method = (id:string) => find('chapter3',id);
  const tools = find('appendices','tools'), budget = find('appendices','budget');
  const raw = (s:PlanStep) => String(getComponentContent(chapters,s.section,s.component) || '');
  function add(rule:string,message:string,pending:boolean,...steps:(PlanStep|undefined)[]) {
    const targets = [...new Set(steps.filter((s):s is PlanStep=>!!s))];
    if (targets.length) findings.push({rule,message,pending,targets});
  }
  for (const issue of inspectManuscript({chapters,type})) {
    if(!issue.blocking){
      if(issue.component==='researchQuestions' && !manuscriptPlainText(issue.before).trim())
        add('question-coverage',issue.reason,false,find('chapter1','researchQuestions'),find('chapter1','specificObjectives'));
      continue;
    }
    add('structure',issue.reason,false,find(issue.section,issue.component),
      issue.component==='researchQuestions'?find('chapter1','specificObjectives'):undefined);
  }
  const variables = method('studyVariables'), analysis = method('dataPresentation');
  const aims=find('chapter1','specificObjectives');
  const scope=find('chapter1','scope');
  if(scope?.text) for(const note of scopeAdvice(scope.text))add('scope',note,true,scope);
  if(aims?.text){
    const staff=/\b(?:of|among)\s+(?:(?:registered|clinical|enrolled|hospital|inpatient|ward|health)\s+)*(?:nurses|midwives|staff|health workers)\b/i;
    if(staff.test(aims.text)){
      for(const section of [method('samplingMethod'),method('dataCollection'),method('inclusionExclusion')]){
        if(section?.text&&/\brepeat visits? (?:by|from) (?:the )?(?:same )?(?:nurses?|midwi(?:fe|ves)|staff|health workers?)\b/i.test(section.text))
          add('staff-enrolment','Check whether the sampling unit is a staff member or a visit. For a staff survey, explain how to avoid enrolling the same person across shifts.',true,section,aims);
      }
    }
    if(tools?.text&&/\btransport(?:ation)? barriers?\b/i.test(aims.text)){
      const questions=rows(raw(tools)).map(row=>row[1]||'').filter(text=>/\b(?:transport(?:ation)?|travel|journey|fare|distance|roads?)\b/i.test(text));
      if(questions.length&&questions.every(text=>/\b(?:costs?|fares?|afford\w*)\b/i.test(text)&&!/\b(?:distance|time|availability|roads?|safety|delays?)\b/i.test(text)))
        add('transport-scope','The transport items appear to ask about cost only. Narrow the objective and question to cost, or check that the tool measures other barriers. Do not infer travel time or access from cost alone.',true,aims,find('chapter1','researchQuestions'),tools);
    }
  }
  const literature=find('chapter2','body');
  const design=method('studyDesign'), budgetGuide=sectionDraftBudget('chapter3','studyDesign');
  if(design?.text&&budgetGuide){
    const size=manuscriptProseMetrics(raw(design));
    if(size.words>budgetGuide.maxWords||size.characters>budgetGuide.maxCharacters)
      add('design-length','Study design is '+size.words+' words and '+size.characters+' characters. Aim for '+budgetGuide.target+'. Avoid repeating the full title. This is drafting guidance, not a mark deduction.',true,design);
  }
  const problem=find('chapter1','statementOfProblem');
  if(problem?.text){
    const cited=extractResearchCitations(problem.text);
    if(!cited.length)add('problem-evidence','Check the magnitude against a cited source, or identify the local record and period. Do not substitute a study elsewhere for a facility estimate.',true,problem,plan.refs);
    if(!/\b(?:unknown|unclear|whether|unanswered|gap|not (?:known|established|described|determine\w*|show\w*|explain\w*|available|documented|reported)|cannot|without local|limited (?:local )?(?:data|evidence)|lack\w*|little is known)\b/i.test(problem.text))
      add('problem-gap','Specify what remains unknown for this population at the proposed site and why that gap matters.',true,problem);
  }
  for(const step of [problem,literature]){
    if(!step?.text)continue;
    const {words}=manuscriptProseMetrics(raw(step));
    const advice=precisionNotice(step.section,step.component,words);
    if(words&&advice)add('draft-length',words+' words. '+advice,true,step);
  }
  if(literature?.text) {
    const themes=literature.text.split(/(?:^|\n)\s*2\.1\.(\d+)\b/).slice(1);
    const objectives=find('chapter1','specificObjectives');
    const missing=themes.flatMap((theme,i)=>i%2===0 && !extractResearchCitations(themes[i+1]).length ? [theme] : []);
    if(missing.length) add('theme-evidence','No author-year citation detected under '+missing.map(n=>'2.1.'+n).join(', ')+'. Check the evidence or identify this as your own synthesis.',true,literature);
    if(!/\b(contrast|compar\w*|whereas|unlike|however|similar\w*|differ\w*|both)\b/i.test(literature.text))
      add('literature-comparison','Compare study populations, measurements and results within each objective. Explain which differences matter locally.',true,literature,objectives);
    if(!/\b(gap|unknown|unclear|unanswered|not (?:known|established|measured)|cannot|does not|do not|limited evidence)\b/i.test(literature.text))
      add('local-gap','Explain what the reviewed studies leave unanswered for your own population and setting.',true,literature);
    if(plan.audit.matchedCount<20) add('reference-count','Found '+plan.audit.matchedCount+' distinct citations with one readable reference each. Check the UHPAB minimum of 20 cited references, including entries the parser may have missed.',true,plan.refs,literature);
  }
  if(type==='report') {
    const total=reviewedRecordCount(chapters);
    const abstract=find('preliminaryPages','abstract');
    if(abstract?.text&&abstract.text.trim().split(/\s+/).length>300)
      add('abstract-length','The abstract exceeds 300 words. Keep key results for each objective and the practical recommendation.',false,abstract);
    for(const step of plan.steps.filter(s=>s===abstract||s.section==='chapter4'||s.section==='chapter5')){
      for(const [wrong,reason] of resultArithmetic(step.text))
        add('result-arithmetic','Check '+wrong+'. '+reason,false,step);
      const stated=step.text.match(/\b(?:analysed|analyzed|analysis included|analysis covered)\s+(\d+)\s+(?:artificial |simulated |questionnaire )?records\b/i);
      if(total&&stated&&Number(stated[1])!==total)
        add('analysis-count','This section reports '+stated[1]+' records, but the reviewed dataset has '+total+'. Confirm the analysis population or explain the subset.',true,step,find('chapter4','objectiveFindings'));
    }
    for(const step of plan.steps.filter(s=>/^chapter[123]$/.test(s.section))){
      const planned=plannedPhrases(step.text).find(line=>
        !(step.component==='dissemination' && /^(?:the )?(?:findings|results|report) will be (?:shared|disseminated|submitted|presented)\b/i.test(line) && !/\b(?:collect|recruit|interview|analyse)\w*\b/i.test(line)) &&
        !(step.component==='significance' && /\bwithout assuming\b[^.]*\bwill\b/i.test(line) && !/\bwill\b/i.test(line.split(/\bwithout assuming\b/i)[0]))
      );
      if(planned) add('proposal-language',step.label+' still contains planned wording: "'+planned.slice(0,110)+'". Describe only what actually happened. Keep genuinely future plans separate.',true,step);
    }
    const findings=find('chapter4','objectiveFindings');
    const profile=find('chapter4','demographicCharacteristics');
    const size=profileSize(chapters);
    if(size&&total&&size!==total)add('profile-count','Section 4.1 reports '+size+' records but the analysis contains '+total+'. Reconcile these counts.',false,profile);
    if(size&&profileConflict(chapters))add('profile-table',profileConflict(chapters),false,profile,findings);
    if(profile && /no demographic profile has been inferred|no participant profile is available/i.test(profile.text))
      add('profile-evidence','Item response totals are not a demographic profile. Report only characteristics actually collected, or explain why none were collected.',true,profile);
    const recommendations=find('chapter5','recommendations');
    const discussion=find('chapter5','discussionOfFindings');
    for(const step of [discussion,find('chapter5','conclusions')]){
      if(step?.text&&tools?.text&&lifetimeConflict(tools.text,step.text))
        add('lifetime-screening','Check the screening question. "Ever" covers any time and place; a study month does not limit past screening history.',true,tools,step);
    }
    if(recommendations?.text||discussion?.text){
      const {checks,actions}=chapterFiveReview(chapters);
      for(const issue of checks)add('discussion-evidence',issue,true,discussion,literature,findings);
      for(const issue of actions)add('recommendation-plan',issue,true,recommendations,findings);
    }
    const conclusions=find('chapter5','conclusions');
    if(conclusions?.text&&conclusions.text.trim().split(/\s+/).length<55)
      add('conclusion-depth','Check that the conclusions answer every objective and explain the limits of the findings. Aim for about half a page without adding new evidence.',true,conclusions,findings);
    const similarity=find('appendices','similarityReport')?.text;
    if(findings?.text && (!similarity||/no external similarity report|no similarity percentage is verified/i.test(similarity)))
      add('similarity-evidence','Attach the genuine similarity report for this version before submission.',true,find('appendices','similarityReport'));
    if(Array.isArray(chapters._tableFigureRegister)){
      const {groups,combined,hidden}=objectiveDisplays(chapters._tableFigureRegister,plan.steps.filter(s=>s.section.startsWith('chapter')).map(s=>s.text).join(' '),compactResults);
      for(const [key,items] of groups) if(items.length>2) {
        const visible=items.filter(i=>!hidden.has(i)).length;
        const merged=visible<=2&&items.some(i=>combined.has(i));
        add('objective-displays','Objective '+key.slice(9)+(merged
          ? ': matching response tables are combined for export. Check the caption and the valid denominator in each row.'
          : ' has '+visible+' tables and figures. Keep at most two; combine related rows or describe the remaining findings in text.'),merged,findings);
      }
    }
  }
  if (/\bblanks?\s*(?:\(0\)|(?:are |as )?(?:zero|0)\b)/i.test(variables?.text||'')) {
    const other = [tools,analysis].find(s=>/\bblanks? (?:are |will be )?excluded\b/i.test(s?.text||''));
    if (other) add('missing-values','Blank answers score zero in the variables section but are excluded elsewhere. Specify one missing-answer rule for the same measure.',false,variables,other,analysis);
  }
  const participants = find('appendices','informationSheets');
  const eligibility = method('inclusionExclusion');
  const period = /\b(?:last|past|preceding|previous|within the|in the)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(days?|weeks?|months?)\b/i;
  const windowOf = (s?:PlanStep) => {
    const match = s?.text.toLowerCase().match(period);
    if (!match) return;
    return {count:Number(match[1]) || 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(match[1]),unit:match[2].replace(/s$/,''), phrase:match[0]};
  };
  const recall = windowOf(tools);
  for (const step of [eligibility,participants]) {
    const expected = windowOf(step);
    if (!expected || !recall) continue;
    if (/\b(?:before|preceding) the (?:last|past|previous)\b/i.test(tools!.text) && !/before the last|preceding the last/i.test(step!.text)) {
      add('recall','The questionnaire asks about events before the recall period. Confirm whether they should fall within it instead.',false,tools,step,participants);
      break;
    }
    if (expected.unit===recall.unit && expected.count!==recall.count)
      add('window','Compare the time windows: "'+recall.phrase+'" and "'+expected.phrase+'". Confirm any intentional difference.',true,tools,step);
  }
  const size = method('sampleSize');
  if(type==='proposal'){
    const sampling=method('samplingMethod'),collection=method('dataCollection');
    for(const warning of recruitmentChecks(size?.text||'',sampling?.text||''))
      add('invitation-count',warning,true,size,sampling);
    const procedure=[sampling,collection,method('researchInstruments')].map(step=>step?.text).join(' ');
    if(budget?.text && /\b(?:field|research) assistants?\b/i.test(procedure) && !/assistant|personnel|staffing|in.kind/i.test(budget.text))
      add('field-cost','The plan uses an assistant. Include their cost or identify in-kind support.',true,budget,collection);
    if(tools?.text && timedVisit([procedure,tools.text,method('studyPopulation')?.text].join(' '))){
      if(/session (?:log|record|register)|arrival (?:log|register)/i.test(procedure) && !/session (?:log|record|register)|arrival (?:log|register)/i.test(tools.text))
        add('session-record','The method names a session record. Include the blank record or identify the authorised register.',true,tools,collection);
      if(/exit interview/i.test(procedure) && !/(?:study|visit|participant|matching|form|unique) (?:code|id|number)/i.test(tools.text))
        add('visit-link','Check that the timing sheet and exit interview can be linked by code without names.',true,tools,collection);
      if(/systematic/i.test(sampling?.text||'') && !/random (?:start|number|position)|randomly|draw lots|lottery/i.test(sampling!.text))
        add('random-start','Specify how the first eligible arrival is selected at random for each sampling interval.',true,sampling);
    }
    const population=method('studyPopulation');
    const minimumAge=(step?:PlanStep)=>step?.text.match(/\b(?:aged?\s+(?:at least\s+)?|at least\s+)(\d{1,2})\s+years?\s+(?:or older|and above|and over)\b/i)?.[1];
    const required=minimumAge(eligibility);
    for(const step of [population,participants,tools]){
      const age=minimumAge(step);
      if(required && age && required!==age)
        add('minimum-age','Eligibility starts at '+required+' years, but '+step!.label+' says '+age+'. Confirm the age threshold.',true,eligibility,step);
    }
    const month=(step?:PlanStep)=>step?.text.match(/\b(?:in|during)\s+((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)\b/i)?.[1];
    const objective=find('chapter1','specificObjectives');
    const period=month(objective);
    const fieldwork=collection?.text.match(/\b(?:data collection|the survey|fieldwork)\s+(?:will (?:take place|be conducted|occur)|is scheduled)\s+(?:in|during)\s+([A-Za-z]+\s+20\d\d)\b/i)?.[1];
    if(period && fieldwork && period.toLowerCase()!==fieldwork.toLowerCase())
      add('study-month','The objective mentions '+period+' and fieldwork is planned for '+fieldwork+'. Confirm whether the study is retrospective.',true,objective,collection);
  }
  const target = size?.text.match(/\b(\d+)\s+invitations\b/i)?.[1];
  for (const step of [method('samplingMethod'),method('dataCollection')]) {
    const cap = step?.text.match(/\b(?:up to|maximum of)\s+(\d+)\s+invitations\b/i)?.[1];
    if (target && cap && target!==cap) add('recruitment','The plan mentions '+target+' invitations but this procedure allows '+cap+'. Reconcile the recruitment limits.',true,size,step);
  }
  if (tools?.text) {
    const warnings=instrumentChecks(raw(tools),'');
    const discrepancy=instrumentDiscrepancy(chapters);
    if(discrepancy)add('instrument-count',discrepancy,true,method('researchInstruments'),tools);
    const codes = rows(raw(tools)).map(r=>r[0]?.toUpperCase()).filter(Boolean);
    for (const m of variables?.text.toUpperCase().matchAll(/\b([A-Z]{1,4})(\d{1,3})\s*(?:[-–]|TO)\s*\1(\d{1,3})\b/g) || []) {
      const start=Number(m[2]), end=Number(m[3]);
      if (end<start || end-start>199) continue;
      const expected=Array.from({length:end-start+1},(_,i)=>m[1]+(start+i));
      const missing=expected.filter(c=>!codes.includes(c));
      const repeated=expected.filter(c=>codes.indexOf(c)!==codes.lastIndexOf(c));
      if (missing.length || repeated.length) add('instrument','Check questionnaire row labels for '+m[0]+'. '+(missing.length?'Not located: '+missing.join(', ')+'. ':'')+(repeated.length?'Repeated: '+repeated.join(', ')+'.':''),true,tools,variables);
      const key=Array.from(tools.text.toUpperCase().matchAll(/\b([A-Z]{1,4}\d{1,3})\s*:\s*[A-Z]\b/g),x=>x[1]);
      if (key.some(c=>expected.includes(c)) && expected.some(c=>key.filter(k=>k===c).length!==1))
        add('key','Check the scoring key for '+m[0]+': each coded question needs one answer.',true,tools);
    }
    for(const warning of warnings){
      if(warning.startsWith('Repeated questionnaire codes:')&&findings.some(f=>f.rule==='instrument'&&f.message.includes('Repeated:')))continue;
      add('questionnaire-quality',warning,true,tools);
    }
  }
  if (budget?.text) {
    const result=checkBudget(rows(raw(budget)));
    if (result===undefined) add('budget-format','Check the budget manually. A complete quantity, rate, cost and total table could not be read.',true,budget);
    else if (result) add('budget',result,false,budget);
  }
  if (/descriptive|cross.sectional/i.test(method('studyDesign')?.text||'')) {
    for (const s of plan.chapters.filter(s=>['chapter4','chapter5'].includes(s.section)||s.component==='specificObjectives')) {
      const phrase=s.text.match(/\b(?:to (?:prove|establish) (?:the )?(?:causal|effect)|(?:results|findings) (?:prove|establish) (?:that|causation))\b/i);
      if (phrase) add('causality','Review "'+phrase[0]+'" against the study design. A descriptive association alone cannot establish cause.',true,s,method('studyDesign'));
    }
  }
  for (const step of plan.steps) {
    if (/\[[^\]]{0,65}\b(?:placeholder|TBD|insert)\b[^\]]{0,65}\]/i.test(step.text) || step.status==='Check placeholder')
      add('placeholder','Replace the unfinished field in '+step.label+' before submission.',false,step);
    if (step.status==='Pending supervisor review' || /must not be distributed until/i.test(step.text))
      add('approval',/must not be distributed until/i.test(step.text) ? step.text.match(/[^.!?]*must not be distributed until[^.!?]*[.!?]?/i)![0].trim() : 'Ask your supervisor whether '+step.label+' is required.',true,step);
  }
  if (plan.missing.length) add('citation','No matching reference found for '+plan.missing.map(m=>m.citation.text).join('; ')+'. Check the bibliography.',true,plan.refs,...plan.missing.map(m=>m.step));
  if (plan.audit.repeated.length || plan.audit.incomplete.length) add('references','Review duplicate or incomplete entries in the reference list.',true,plan.refs);
  return { findings, empty:plan.steps.filter(s=>!s.text).length, total:plan.steps.length };
}
