import type {ChapterSource} from './chapterWorkspace';
import {addStudies,backgroundEvidence,citedStudies} from './apaEvidence';
import {appendCitedReferences} from './apaReferences';
import {literatureCoverage,proposalBatches,reviewBatch,withReviewProgress} from './proposalBatches';
import {repairPreview} from './evidenceRepair';
import {requireOpeningFit,checkManually} from './openingLength';
import {comparisonChoices} from './objectiveWriting';
import {reviewObjectives} from './literatureNotes';
import {dataset} from './studyData';
import {responseBatch} from './responseBatch';
import {publishAnalysis} from './responseAnalysis';
import {buildRespondentProfile} from './respondentProfile';
import {assembleReport,comparisonFit,comparisonIssue,inventedPracticeItem,reportRequest,reportRevisionPrompt,type Comparison} from './fullReport';
import {reportRevisions} from './reportAlignment';
import {applyRevisions} from './reportTransition';
import {abbreviationEntries,budgetPage,instrumentCountPreview,instrumentDefinitions,schedulePage,termPage} from './manuscriptReadiness';
import {studentPlan} from './studentPlan';
import {manuscriptProseMetrics} from './manuscriptContent';
import {sectionDraftBudget} from './sectionDraftBudgets';
import {academicConsistency} from './academicConsistency';
import {fieldPages,type PracticePlan} from './practicePlans';
import {problemProse} from './evidenceParagraphs';
import {recommendationGaps} from './chapterFiveReview';

type Chapters=Record<string,any>;
const p=(text:string)=>'<p>'+text+'</p>';
const list=(lines:string[])=>lines.map((s,i)=>p((i+1)+'. '+s)).join('');
export function practiceBase(t:PracticePlan):Chapters{
  return {
    chapter1:{generalObjective:p(t.generalObjective),specificObjectives:list(t.objectives),researchQuestions:list(t.questions)},
    chapter2:{},chapter3:{},references:{content:''},appendices:fieldPages(t)
  };
}

export function practiceFindings(c:Chapters,t:PracticePlan){
  const goals=reviewObjectives(c);
  const questions=[t.q1,t.q2].map((prompt,i)=>({code:i?'B1':'A1',objective:goals[i],options:['Yes','No'],prompt}));
  const input={...c,_dataQuestions:questions};
  const rows=Array.from({length:30},(_,n)=>['T'+(n+1),n===29?'':n<t.yes[0]?'1':'2',n<t.yes[1]?'1':'2']);
  const batch=responseBatch(input,dataset([['record_id','A1','B1'],...rows]),'');
  if(batch.errors.length)throw Error(batch.errors.join(' '));
  const title='SIMULATED DATA ONLY: '+t.title;
  const report:Chapters=publishAnalysis(input,batch.findings,'table','simulated');
  const profile=buildRespondentProfile(report,title,'30',[{name:'Age band (years)',categories:t.bands.map((label,j)=>({label,frequency:j?'13':'17'})),missing:'0'}]);
  report.chapter4={...report.chapter4,demographicCharacteristics:profile.html};
  return {title,report,questions};
}

function comparisons(c:Chapters,questions:ReturnType<typeof practiceFindings>['questions'],warnings:string[]){
  const options=comparisonChoices(c);
  const used=new Set<string>();
  return questions.map(({objective,prompt,code})=>{
    const ranked=options.map(o=>({...o,...comparisonFit(objective,prompt,o.sentence)})).sort((a,b)=>b.score-a.score);
    for(const {sentence,reference,note,score} of ranked){
      if(used.has(reference)||score<2)continue;
      const choice:Comparison={code,sentence,population:'Use only the group explicitly named in the finding',measure:sentence,response:'Yes',
        rationale:'Compare the published finding with the question "'+prompt+'" and distinguish the settings, populations and measurements. '+note};
      if(comparisonIssue(objective,prompt,choice))continue;
      used.add(reference);
      if(note)warnings.push(code+': '+note);
      return choice;
    }
    throw Error('No suitable cited statement for '+code+'. The proposal remains available.');
  });
}

// Restricted to the generated exercises. Never apply editorial rules to a
// saved student manuscript, a citation or a published finding.
function proofTrainingCopy(c:Chapters,kind:'proposal'|'report',warnings:string[]){
  const first=c.chapter1;
  if(first.statementOfProblem){
    first.statementOfProblem=first.statementOfProblem.replace(/<p>([^<]+)<\/p>/g,(_:string,paragraph:string)=>{
      const text=problemProse({analysis:paragraph}).analysis
        .replace(/\bThe precise local gap is the absence of evidence on\b/g,'The local question concerns')
        .replace(/\bThe published magnitude gives no basis for estimating what applies here\./g,'The figures cannot be transferred to this site.');
      if(/\b(?:unknown|unclear)\b/i.test(text)&&/,\s+so the (?:precise )?local gap cannot (?:yet )?be stated\.$/i.test(text)){
        warnings.push('Check the local gap. A contradictory closing clause was omitted from the training copy.');
        return p(text.replace(/,\s+so the (?:precise )?local gap cannot (?:yet )?be stated\.$/i,'.'));
      }
      return p(text);
    });
  }
  if(kind!=='report')return;
  if(first.significance)first.significance=first.significance.replace(/\b(though they|They|The findings) will not establish (causes?|causation)\b/g,'$1 cannot establish $2');
  const methods=c.chapter3;
  if(methods.studyVariables)methods.studyVariables=methods.studyVariables.replace(/<th>\s*How it will be measured\s*<\/th>/gi,'<th>Measurement</th>');
  if(methods.dataPresentation)methods.dataPresentation=methods.dataPresentation.replace(/No percentage will be reported if the denominator is zero\./g,'A zero denominator precludes a percentage.');
  const closing=c.chapter5;
  if(!closing)return;
  for(const key of ['discussionOfFindings','recommendations','conclusions','implicationsToNursingPractice']){
    if(closing[key])closing[key]=closing[key].replace(/\bEVER screening\b/g,'lifetime screening');
  }
  const prelim=c.preliminaryPages;
  if(prelim?.abstract)prelim.abstract=prelim.abstract.replace(/\bEVER screening\b/g,'lifetime screening');
  // A classroom exercise can recommend a review task, not real fieldwork.
  let index=0;
  if(closing.recommendations)closing.recommendations=closing.recommendations.replace(/<p>([^<]+)<\/p>/g,(html:string,original:string)=>{
    const code=['A1','B1'][index++];
    const task=original.replace(/^For training only:\s*/,'');
    if(!code||(!recommendationGaps(task).length&&!/\b(?:clinical placement|next shift|cross.tabulation table)\b/i.test(task)))return html;
    const revised=code==='A1'?'The tutor should use the A1 frequency table during the next tutorial to check how a blank answer affects the denominator.':
      'Students should compare the B1 response options with the questionnaire using a coding worksheet during the next tutorial and explain what the item cannot measure.';
    warnings.push(code+': a classroom review task replaces an incomplete or unsuitable recommendation. Check it with the tutor.');
    if(prelim?.abstract)prelim.abstract=prelim.abstract.replace(task,revised);
    return p(original.replace(task,revised));
  });
}

export function practiceCopy(t:PracticePlan,source:Chapters,kind:'proposal'|'report',notices:string[],papers:ChapterSource[]=[]){
  const chapters=structuredClone(source);
  const warnings=[...notices];
  proofTrainingCopy(chapters,kind,warnings);
  const title=(kind==='proposal'?'TRAINING PROPOSAL: ':'SIMULATED DATA ONLY: ')+t.title;
  const counts=instrumentCountPreview(chapters);
  if(counts)chapters.chapter3.researchInstruments=counts;
  const pages=[termPage('definitions',instrumentDefinitions(chapters))];
  if(kind==='proposal'){
    const costs=[
      ['Questionnaires','33','500','30 planned invitations and 3 pilot copies'],
      ['Information sheets','33','200','One per invitation including the pilot'],
      ['Travel','5','8000','Planned visits for permissions and coordination'],
      ['Report binding','2','5000','Review copies']
    ];
    pages.push(budgetPage(costs.map(([item,quantity,rate,reason])=>({item,quantity,rate,reason})),true));
    pages.push(schedulePage([['Proposal preparation',1,1],['Permissions and review',1,2],['Pilot after approval',2,2],
      ['Data collection',3,3],['Coding and analysis',4,4],['Report drafting and review',4,5],['Dissemination',5,5]]
      .map(([task,start,end])=>({task:String(task),start:'2027-0'+start,end:'2027-0'+end}))));
  }
  for(const page of pages)chapters[page.section]={...chapters[page.section],[page.id]:page.html};
  const terms=abbreviationEntries(chapters);
  if(terms.some(e=>e.meaning)){
    const page=termPage('acronyms',terms.filter(e=>e.meaning));
    chapters[page.section]={...chapters[page.section],[page.id]:page.html};
  }
  for(const entry of terms)if(!entry.meaning)warnings.push('Check the expansion of '+entry.term+'.');
  chapters.preliminaryPages={...chapters.preliminaryPages,titlePage:p(title),
    declaration:p('Unsigned training copy. No fieldwork, consent or clearance is claimed. Not for submission.'),
    approval:p('No approval has been granted for this training exercise.')};
  const project={title,chapters,student:{name:'TRAINING ONLY - NOT FOR SUBMISSION',htin:'PRACTICE',className:t.course},compactResults:true,reviewCopy:true};
  const plan=studentPlan(project,kind);
  const lengths=[
    ['Problem statement',chapters.chapter1.statementOfProblem],['Literature review',chapters.chapter2.body],
    ['Study design',chapters.chapter3.studyDesign],['Discussion',chapters.chapter5?.discussionOfFindings]
  ].filter(([,html])=>html).map(([label,html])=>({label,words:manuscriptProseMetrics(html).words}));
  const checks=academicConsistency(plan,chapters,kind,true);
  const literatureWorks=citedStudies(papers,chapters.chapter2.body||'').length;
  return {kind,project,lengths,literatureWorks,matched:plan.audit.matchedCount,issues:[...new Set([...warnings,...checks.findings.map(f=>f.message)])]};
}

export type PracticeCopy=ReturnType<typeof practiceCopy>;
export type PracticeDraft=Pick<PracticeCopy,'kind'|'issues'>&{project:{chapters:Chapters}};
export type ReportCheckpoint={chapters:Chapters;warnings:string[];reason:string;revision:number};
export async function practise(t:PracticePlan,papers:ChapterSource[],cap:number,
  generate:(prompt:string,stage:string)=>Promise<string>,ready:(copy:PracticeDraft)=>void,
  onProposal?:(checkpoint:ReportCheckpoint)=>void){
  if(papers.length<20)throw Error('Fewer than 20 eligible publications. No writing requested.');
  if(!Number.isInteger(cap)||cap<6||cap>12)throw Error('Check the practice request limit.');
  const chapters=practiceBase(t);
  const warnings:string[]=[];
  let library:ChapterSource[]=[];
  let spent=0;
  const ask=async(prompt:string,stage:string)=>{
    if(++spent>cap)throw Error('Practice request limit reached.');
    return generate(prompt,stage);
  };
  const batches=[0,1,2,3].flatMap(i=>proposalBatches(i,t.title,t.notes,t.objectives.join('\n'),i===0?backgroundEvidence(t.title,papers):i===1?papers:[]));
  for(const [index,original] of batches.entries()){
    const batch=withReviewProgress(original,chapters.chapter2.body||'',papers);
    const {group}=batch;
    const stage=group.section==='chapter2'?'Literature, objective '+(batch.part+1):['Introduction and rationale','','','Design and sampling','Collection and analysis'][index];
    let raw=await ask(batch.prompt,stage);
    // Reserve a request for each unfinished section and a report correction.
    const spare=()=>cap-spent-(batches.length-index-1)-2;
    let validEnvelope=true;
    try{JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,''))}catch{validEnvelope=false}
    if(batch.input&&validEnvelope&&spare()>0){
      let failed:unknown;
      const checked=await repairPreview(batch,raw,spare(),async prompt=>{
        try{return await ask(prompt,stage+': evidence and length')}
        catch(e){failed=e;throw e}
      });
      if(failed)throw failed;
      if(checked.notice)warnings.push(checked.notice);
      raw=checked.raw;
    }
    const read=(answer:string)=>reviewBatch(batch,answer,chapters.references.content,t.title,t.notes);
    let result;
    try{result=read(raw)}
    catch(e){
      if(spare()<1)throw e;
      result=read(await ask(batch.prompt+'\nReturn valid JSON only, using exactly the requested fields.',stage+': structure'));
    }
    const missing=Object.keys(group.fields).filter(id=>!result.items.some(x=>x.id===id));
    if(missing.length&&spare()>0){
      const fresh=read(await ask(batch.prompt+'\nCorrect these draft problems and return the complete requested object: '+result.problems.join(' ').slice(0,450),stage+': omitted sections'));
      for(const item of fresh.items)if(missing.includes(item.id))result.items.push(item);
      const repaired=missing.filter(id=>fresh.items.some(x=>x.id===id));
      result.problems=result.problems.filter(message=>!repaired.some(id=>message.startsWith(id+':')));
      result.problems.push(...fresh.problems.filter(message=>!message.includes(':')||missing.some(id=>message.startsWith(id+':'))));
    }
    const design=result.items.find(x=>x.id==='studyDesign');
    const budget=sectionDraftBudget('chapter3','studyDesign');
    if(design&&budget&&spare()>0){
      const size=manuscriptProseMetrics(design.html);
      if(size.words>budget.maxWords||size.characters>budget.maxCharacters){
        const shorter=await ask([
          'Return JSON only: {"studyDesign":"<p>...</p>"}. Shorten the given training design to three sentences, 45 to 55 words. No citations, numbers, dates, location or repeated title.',
          'Preserve the quantitative descriptive cross-sectional survey, why it fits the two measures and why it cannot establish causality. Do not change methods.',
          JSON.stringify({objectives:t.objectives,design:design.html})
        ].join('\n'),stage+': concise design');
        try{
          const subset={...batch,group:{...group,fields:{studyDesign:group.fields.studyDesign}}};
          const candidate=reviewBatch(subset,shorter,chapters.references.content,t.title,t.notes).items[0]?.html;
          if(candidate&&['quantitative','descriptive','cross.sectional','(?:cannot|does not|unable to|cannot be used to) [^.]{0,35}caus'].every(term=>new RegExp(term,'i').test(candidate))){
            const length=manuscriptProseMetrics(candidate);
            if(length.words>=40&&length.words<=budget.maxWords&&length.characters<=budget.maxCharacters)design.html=candidate;
          }
        }catch{ /* Keep the checked original and its length notice. */ }
      }
    }
    warnings.push(...result.problems);
    for(const {id,html} of result.items){
      if(group.section==='chapter2'&&id==='introduction'&&await requireOpeningFit(html)==='unknown')warnings.push(checkManually);
      const section=chapters[group.section];
      section[id]=id==='body'?(section[id]||'')+html:html;
      library=addStudies(library,citedStudies(batch.papers,html));
      chapters.references.content=appendCitedReferences(chapters.references.content,html,library);
    }
  }
  const coverage=literatureCoverage(chapters.chapter2.body||'',papers,t.title);
  if(coverage)warnings.push(coverage);
  ready({kind:'proposal',project:{chapters},issues:warnings});
  const saved={chapters,warnings,reason:'',revision:0};
  onProposal?.(saved);
  await finishPracticeReport(t,papers,saved,cap-spent,ask,ready);
}

export async function finishPracticeReport(t:PracticePlan,papers:ChapterSource[],saved:ReportCheckpoint,
  remaining:number,ask:(prompt:string,stage:string)=>Promise<string>,ready:(copy:PracticeDraft)=>void){
  if(!Number.isInteger(remaining)||remaining<1||remaining>12)throw Error('Check the remaining report allowance.');
  const {chapters}=saved,warnings=[...saved.warnings];
  const {report,title,questions}=practiceFindings(chapters,t);
  const choices=comparisons(report,questions,warnings);
  const context={course:t.course,responseDataOrigin:'simulated'};
  const request=reportRequest(title,report,true,choices,context);
  for(let attempt=0;attempt<remaining;attempt++){
    const raw=await ask(saved.reason?reportRevisionPrompt(request,saved.reason,++saved.revision):request,saved.reason?'Checking discussion':'Findings and discussion');
    let assembled;
    try{
      if(inventedPracticeItem(raw,[...questions.map(q=>q.prompt),'Age band']))
        throw Error('Only age and the two stated questions were included. Do not introduce other questionnaire items or cross-tabulations.');
      assembled=assembleReport(title,report,true,choices,raw,'',context);
    }
    catch(e){saved.reason=e instanceof Error?e.message:'Check the report format.';continue}
    const revised=applyRevisions(assembled.chapters,reportRevisions(assembled.chapters,title,{1:'Yes',2:'Yes'}));
    ready({kind:'report',project:{chapters:revised.chapters},issues:[...warnings,...assembled.notices]});
    return;
  }
  throw Error(saved.reason||'Report withheld. Review the proposal.');
}
