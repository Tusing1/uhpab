import {z} from 'zod';
import {plain,reference,sourceStudy,studySources,type WritingTask,type Answers} from './annualStudy';
import {unsafeAggregateLabel,responseBatch} from './responseBatch';
import {analysisBasis,isSimulatedResponseData,type Finding} from './responseAnalysis';
import {parseSurvey,validateQuestion,type Question} from './studyData';
import {reviewObjectives} from './literatureNotes';
import type {Project} from '@/types';

const label=(n:number)=>plain(n).refine(v=>!unsafeAggregateLabel(v));
const schema=z.object({
  title:plain(200),setting:plain(100),population:plain(130),period:plain(90),
  mode:z.enum(['published','field']),
  source:reference.or(z.literal('')),location:plain(300).or(z.literal('')),
  rationale:plain(480),sampling:plain(450),eligibility:plain(400),
  size:z.number().int().min(1).max(5000),
  objectives:z.array(label(120)).min(2).max(3),
  items:z.array(z.object({objective:z.number().int().min(1).max(3),
    prompt:label(200),options:z.array(label(80)).min(2).max(10)})).min(2).max(24),
  studies:z.array(sourceStudy).min(19).max(27),
  costs:z.array(z.object({item:label(65),quantity:z.number().int().min(0).max(100000),
    rate:z.number().int().min(0).max(100000000),reason:plain(100)})).min(1).max(15),
  acronyms:z.array(plain(120)).max(20),dedication:plain(240).or(z.literal(''))
});
export type SurveyInput=z.infer<typeof schema>;
export function surveyPlan(value:unknown){
  const parsed=schema.safeParse(value);
  if(!parsed.success)throw Error('Check '+parsed.error.issues[0].path.join(' / ')+'. Use short, non-identifying text, a valid target and 19 to 27 cited studies with links.');
  const data=parsed.data;
  const replay=data.mode==='published';
  if(!replay&&data.studies.length<20)throw Error('Supply at least 20 cited studies for a new survey.');
  if(replay?(!data.source||!data.location):!!(data.source||data.location))
    throw Error('Check the study route. Only a published replay must specify a dataset citation and source fields.');
  const context='among '+data.population+' in '+data.setting+' during '+data.period;
  const objectives=data.objectives.map(name=>'To describe '+name+' '+context+'.');
  const themes=data.objectives.map((_,i)=>data.studies.filter(v=>v.objective===i+1));
  if(themes.some(t=>t.length<3||t.length>10)||themes.flat().length!==data.studies.length)
    throw Error('Link three to ten studies to each current objective.');
  const sources=studySources([...data.studies,...(replay?[{reference:data.source,objective:0,note:data.location}]:[])],'survey','Published survey');
  const groups=data.objectives.map((_,i)=>sources.filter((__,j)=>data.studies[j]?.objective===i+1));
  const questions:Question[]=data.items.map((item,i)=>({code:'Q'+(i+1),prompt:item.prompt,options:item.options,objective:objectives[item.objective-1]}));
  if(new Set(questions.map(q=>q.prompt.toLowerCase())).size!==questions.length)throw Error('Remove repeated questionnaire items.');
  if(objectives.some(o=>!questions.some(q=>q.objective===o)))throw Error('Every objective needs at least one question.');
  for(const q of questions){
    const problem=!q.objective?'Select an objective.':validateQuestion(q,questions.filter(v=>v!==q),objectives);
    if(problem)throw Error(q.code+': '+problem);
  }
  return {data,replay,context,objectives,questions,groups,sources,attribution:replay?sources.at(-1)!.citationText:''};
}
export type SurveyPlan=ReturnType<typeof surveyPlan>;

export function surveyDefinitions({data,questions,objectives}:SurveyPlan){
  return objectives.map((objective,i)=>{
    const items=questions.filter(q=>q.objective===objective);
    const term=data.objectives[i];
    const meaning=items.map(q=>{
      const yesNo=q.options.length===2&&['yes','no'].every(v=>q.options.some(o=>o.toLowerCase()===v));
      return yesNo
        ? 'In this study, the proportion answering “Yes” to '+q.code+' (“'+q.prompt+'”) among those who answered that item.'
        : 'For '+q.code+' (“'+q.prompt+'”), the measure is the category selected: '+q.options.join('; ')+'.';
    }).join(' ');
    return {term:term[0].toUpperCase()+term.slice(1),meaning:meaning+(items.length>1?' Each item is reported separately.':'')};
  }).concat({term:'Valid response',meaning:'One permitted answer to an item. Blank responses are excluded from that item’s denominator, not counted as negative answers.'});
}

// Earlier survey drafts may have an empty glossary. Suggest entries only while
// the stored instrument, questions and objectives still match the plan.
export function savedSurveyDefinitions(chapters:Record<string,unknown>){
  const basis=chapters._surveyBasis??(chapters._responseAnalysis as {basis?:string}|undefined)?.basis;
  try{
    const plan=surveyPlan(chapters._surveyPlan);
    if(basis===analysisBasis(chapters)&&basis===analysisBasis({...chapters,_dataQuestions:plan.questions}))
      return surveyDefinitions(plan);
  }catch{ /* An incomplete plan cannot supply definitions. */ }
  return [];
}

export function savedSurvey(proposal:Project){
  if(proposal.type!=='proposal'||isSimulatedResponseData(proposal.chapters,proposal.title))throw Error('Select the original survey proposal.');
  const c=proposal.chapters;
  const plan=surveyPlan(c._surveyPlan);
  if(c._surveyBasis!==analysisBasis(c)||proposal.title!==plan.data.title||
    JSON.stringify(reviewObjectives(c))!==JSON.stringify(plan.objectives) ||
    analysisBasis({...c,_dataQuestions:plan.questions})!==c._surveyBasis)
    throw Error('The objectives or questionnaire changed. Reconcile the collection form before using the original response template.');
  return plan;
}
export function checkResponses(proposal:Project,raw:string){
  const {data,replay}=savedSurvey(proposal);
  if(raw.length>2_000_000)throw Error('Use a CSV under 2 MB.');
  const grid=parseSurvey(raw.replace(/^\uFEFF/,''));
  if(!grid.headers.includes('record_id'))throw Error('Include a unique anonymous record_id for each row.');
  if(!grid.rows.length||grid.rows.length>data.size||replay&&grid.rows.length!==data.size)
    throw Error('Check the number of records against the study plan ('+data.size+').');
  const batch=responseBatch(proposal.chapters,grid,'');
  if(batch.errors.length)throw Error(batch.errors.slice(0,3).join(' '));
  return batch;
}

export function surveyTasks(plan:SurveyPlan, findings?:Finding[]):WritingTask[]{
  const {data,groups,replay}=plan;
  const common={topic:data.title,objectives:data.objectives,setting:data.setting,population:data.population,
    design:replay?'Descriptive reanalysis of published survey answers. No new recruitment, contact or local fieldwork.':'Descriptive cross-sectional questionnaire survey.',
    limits:'Self-reports only. Do not infer behaviour, relationships, causation, clinical advice or representativeness. Do not invent data or methods.'};
  const tasks:WritingTask[]=[];
  const add=(label:string,fields:Answers,evidence:unknown)=>tasks.push({label,fields,context:JSON.stringify({...common,evidence})});
  if(!findings){
    add('Background and local problem',{
      context:'75 words on the wider importance of these measures for nursing practice.',
      link:'65 words relating the evidence to the local context without repeating it.',
      ideal:'40 words on the ideal information available to nursing managers.',
      consequence:'42 words on what decisions may be difficult without this information.',
      gap:'43 words identifying the unanswered local question and why this gap matters. No claim of a total absence of research.',
      justification:'85 words on why a descriptive study is useful and timely.',
      significance:'85 words explaining how nurses, managers and tutors could use the findings. Do not promise results.'
    },{rationale:data.rationale,notes:groups.map(g=>g[0].notes)});
    groups.forEach((group,i)=>{
      const fields:Answers={};
      const evidenceWords=group.reduce((n,v)=>n+(v.notes+' '+v.citationText).split(/\s+/).length,0);
      const target=Math.max(24,Math.round((1640/groups.length-evidenceWords-85)/group.length));
      group.forEach((_,j)=>fields['study'+j]=target+' words critically interpreting the corresponding evidence sentence. The app prints the sentence first. Avoid repeating it. Assess comparability and implications, without guessing study design or population.');
      fields.synthesis='85 words comparing findings, limitations and the specific question for this objective.';
      add('Literature synthesis '+(i+1),fields,{focus:data.objectives[i],sentences:group.map(p=>p.notes)});
    });
  }
  add(findings?'Report methodology':'Proposal methodology',{
    studyDesign:'50 words on why this descriptive approach fits the questions. Include the limit on causal interpretation.',
    studySetting:'70 words on the scope and relevance of this setting, not its size or facilities.',
    analysis:'65 words on percentages using valid answers per item, missing answers reported separately. No statistical tests.',
    limitations:'85 words on self-report, selection and the limits of interpretation for this study.'
  },findings?'Describe this analysis in the past tense.':'Use will in each paragraph for proposed work.');
  if(findings){
    const fields:Answers={};
    groups.forEach((_,i)=>fields['discussion'+i]='130 words interpreting objective '+(i+1)+' against its comparison note, explaining how the measures differ and why interpretation is limited. Address the actual pattern without numbers. Do not infer why individuals answered this way.');
    for(const [i,role] of ['nurse in charge','district health team','nurse tutors'].entries())
      fields['action'+i]='50 words with a feasible recommendation for '+role+' tied to the results. Say who should act, how using existing resources and when, starting with During the next review.';
    fields.implications='95 words on implications for nursing practice and what would require direct observation.';
    // Never pass response rows, local IDs, demographics or personal sign-off details to a provider.
    add('Discussion and recommendations',fields,groups.map((group,i)=>({
      objective:data.objectives[i],comparison:group.at(-1)!.notes,
      items:findings.filter(f=>f.number===i+1).map(f=>({measure:f.measure,valid:f.valid,missing:f.missing,distribution:f.rows}))
    })));
  }
  return tasks;
}
