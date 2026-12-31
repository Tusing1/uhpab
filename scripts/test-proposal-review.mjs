import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const output=resolve('tmp/review-tests.mjs');
await build({stdin:{resolveDir:process.cwd(),contents:[
  'export * from "@/lib/proposalSafeguards";',
  'export * from "@/lib/researchCitations";',
  'export * from "@/lib/manuscriptContent";',
  'export * from "@/lib/manuscriptTableLayout";',
  'export * from "@/lib/sectionGuidance";',
  'export {proposalStructure,reportStructure} from "@/data/uhpabGuidelines";',
  'export * from "@/lib/uhpabWritingEngine";',
  'export * from "@/lib/regionalWriting";',
  'export * from "@/lib/sectionDraftBudgets";',
  'export * from "@/lib/draftQuality";',
  'export * from "@/lib/sectionCorrection";',
  'export * from "@/lib/documentReview";',
  'export * from "@/lib/depthReview";',
  'export {collectionPlan} from "@/lib/collectionPlan";',
  'export * from "@/lib/directEntry";',
  'export * from "@/lib/reportTransition";',
  'export * from "@/lib/fullReport";',
  'export * from "@/lib/objectiveWriting";',
  'export {synthesisPreviews} from "@/lib/researchSynthesis";',
  'export {dataset} from "@/lib/studyData";',
  'export {reviewObjectives} from "@/lib/literatureNotes";',
  'export {responseBatch} from "@/lib/responseBatch";',
  'export {publishAnalysis,currentAnalysis} from "@/lib/responseAnalysis";',
  'export * from "@/lib/researchFormulation";',
  'export {topicPhrases,outpatientStudy} from "@/lib/publicStudies";',
  'export {prepareStudies,apaByline} from "@/lib/apaEvidence";',
  'export {publishedStudy} from "@/lib/publicStudies";',
  'export * from "@/lib/proposalNotes";'
].join('\n')},alias:{'@':resolve('src')},format:'esm',platform:'node',packages:'external',bundle:true,outfile:output,define:{'import.meta.env':'{}'}});
const {draftWarnings,extractResearchCitations,manuscriptColumnWidths,readNotesDraft,proposalGroups}=await import(pathToFileURL(output));
{
  const api=await import(pathToFileURL(output));
  const sample='97 completed interviews, 10% non-response, 108 invitations';
  assert.equal(api.recruitmentChecks('97 valid responses with 10% for non-response, 108 invitations','Five days each week for four weeks. Each week, 26 invitations will be allocated.').length,1);
  assert.deepEqual(api.recruitmentChecks(sample,'27 invitations per week for 4 weeks'),[]);
  assert.equal(api.recruitmentChecks(sample.replace('108','107'),'27 invitations per week for 4 weeks').length,2);
  assert.deepEqual(api.recruitmentChecks('A planned census','20 weekly visits'),[]);
  const visit='Waiting time in the outpatient department';
  assert.match(api.notesPrompt(proposalGroups[2],visit,'Timed visits'),/simultaneous arrivals/);
  assert.doesNotMatch(api.notesPrompt(proposalGroups[2],visit,'Published',true),/simultaneous arrivals/);
  assert.doesNotMatch(api.notesPrompt(proposalGroups[2],'Hand washing','Staff'),/simultaneous arrivals/);
  const dated=api.parseResearchReferences('Example Agency. (2025, May 19). First.\nExample Agency. (2026). Second.');
  assert.equal(dated.length,2);
  assert.equal(dated[0].key,api.researchCitationKey('Example Agency','2025'));
  const place='the outpatient department at District Hospital, Example District';
  const title=api.shortOpdTopic('Factors influencing waiting time and service delivery','Waiting Time and Service Delivery',place);
  assert.equal(title,'FACTORS INFLUENCING WAITING TIME AND SERVICE DELIVERY IN '+place.toUpperCase());
  assert.throws(()=>api.parseResearchTopic(title),/respondent group/);
  const respondents='Adult outpatients aged 18 years and above';
  const topic=api.parseResearchTopic(title,respondents);
  assert.equal(topic.population,'adult outpatients aged 18 years and above');
  assert.equal(topic.setting,place);
  assert.equal(api.topicPhrases(title)[0],'waiting time');
  assert.deepEqual(api.topicPhrases(title),['waiting time','waiting times','outpatient']);
  assert.equal(api.outpatientStudy('Patient satisfaction in outpatient services'),true);
  assert.equal(api.outpatientStudy('Waiting time for outpatient surgery'),false);
  assert.equal(api.outpatientStudy('Waiting time for organ transplantation'),false);
  assert.equal(api.apaByline('Kato, A., Auma, B. C., & Okello, J. (2025). Waiting.'),'Kato et al.');
  assert.equal(api.apaByline('Kato, A., & Okello, J. (2025). Waiting.'),'Kato & Okello');
  assert.doesNotMatch(api.notesPrompt(api.proposalGroups[3],title,'Adult outpatients'),/duty roster/);
  assert.deepEqual(api.ganttPeriods([['Activity','1–2','3'],['Approve','X','']]),[['1–2'],['3']]);
  assert.equal(api.ganttPeriods([['Activity','1–2','3'],['Approve','X','12']]),undefined);
  assert.deepEqual(api.questionItems([['Code','Question','Response options'],['EX01','Why?','A / B']])[0].choices,['A','B']);
  assert.equal(api.questionItems([['Code','Observation','Record'],['OBS01','Time','12 / 24']]),undefined);
  const ctx={sectionKey:'chapter1',componentId:'specificObjectives',projectTitle:title,respondents};
  const html=api.getUhpabLocalStarterDraft(ctx);
  const specific=api.readResearchList(html);
  assert.deepEqual(specific,api.outpatientObjectives(topic));
  assert.deepEqual(specific.map(s=>s.split(' factors')[0]),['To identify the individual','To establish the socio-economic','To assess the health facility']);
  assert.equal(api.outpatientObjectives(topic,2).length,2);
  const tableFor=names=>'<table><tr><th>Study variable</th></tr>'+names.map(s=>'<tr><td>'+s+'</td></tr>').join('')+'</table>';
  const categories=['Individual factors','Socio-economic factors','Health facility factors'];
  assert.deepEqual(api.variableTableIssues(tableFor(categories),html),[]);
  assert.match(api.variableTableIssues(tableFor([...categories,'Arrival period']),html).join(),/one row/);
  assert.match(api.variableTableIssues(tableFor([...categories].reverse()),html).join(),/row 1/);
  assert.equal(api.getUhpabSectionContract(ctx).mode,'deterministic');
  const questions=api.getUhpabLocalStarterDraft({...ctx,componentId:'researchQuestions',specificObjectives:html});
  assert.deepEqual(api.readResearchQuestions(questions),api.buildResearchQuestions(specific,topic));
  assert.equal(api.shortOpdTopic('Factors affecting hygiene','hygiene',place),undefined);
  assert.match(api.notesPrompt(proposalGroups[2],title,'Field survey'),/simple English familiar to Ugandan diploma students/);
  assert.match(api.draftQuality('chapter3','samplingMethod','We will use systematic sampling.','systematic sampling','').issues.join(' '),/random start/);
  const procedure='Systematic random sampling will be used. For each session, k will be the expected eligible arrivals divided by the session allocation. Choose a random start and find each later position by adding k.';
  const checkStep=text=>api.draftQuality('chapter3','samplingMethod',text,'systematic sampling','').issues.join(' ');
  assert.match(checkStep(procedure.replace('random start','fixed start')),/Check systematic sampling/);
  assert.doesNotMatch(checkStep(procedure),/Check systematic sampling/);
  assert.match(checkStep(procedure.replace('adding k','a convenient choice')),/Check systematic sampling/);
  assert.match(api.draftQuality('chapter3','studyDesign','A cohort survey will be done.','cross-sectional','').issues.join(' '),/cross-sectional/);
}
for(const [text,author] of [
  ['While the Ministry of Health (2025)','Ministry of Health'],
  ["World Health Organization's (2025)",'World Health Organization'],
  ['Although Twinomugisha et al. (2026)','Twinomugisha et al.'],
  ['Bülbül Maraş and Kocaçal (2024)','Bülbül Maraş and Kocaçal']
]) assert.equal(extractResearchCitations(text)[0]?.author,author);
assert.equal(extractResearchCitations('Knowledge of Hand Hygiene Indications\r\n\r\nLabrague et al. (2018)')[0].key,'labrague:2018');
assert.equal(extractResearchCitations('Ministry of\nHealth (2025)')[0].key,'ministryofhealth:2025');
assert.throws(()=>readNotesDraft(proposalGroups[0],'{}','',[]));
const {notesPrompt,getUhpabLocalStarterDraft,sectionDraftBudget,previewAdvice}=await import(pathToFileURL(output));
for (const i of [0,2]) {
  const group={...proposalGroups[i],fields:{introduction:proposalGroups[i].fields.introduction}};
  const fields=Object.fromEntries(Object.keys(group.fields).map(id=>[id,'<p>This proposal outlines a study.</p>']));
  const intro=readNotesDraft(group,JSON.stringify(fields),'',[]).find(x=>x.id==='introduction').html;
  assert.match(intro,i===0?/background.*problem.*objectives.*questions.*scope/:/design.*population.*sampling.*ethical.*dissemination/);
  assert.doesNotMatch(intro,/This proposal/);
  assert.deepEqual(previewAdvice(group.section,intro),[]);
}
const {sectionGuidance,proposalStructure,reportStructure,buildUhpabGenerationPrompt}=await import(pathToFileURL(output));
for(const [projectType,structure] of Object.entries({proposal:proposalStructure,report:reportStructure})){
  let count=0;
  for(const [sectionKey,section] of Object.entries(structure)){
    for(const [componentId,item] of Object.entries(section.sections || {content:section})){
      if(componentId==='researchObjectives')continue; // grouping only
      const context={sectionKey,componentId,projectType,componentLabel:item.title,projectTitle:'Factors associated with handwashing among nursing students at Test Nursing School, Kampala'};
      const tip=sectionGuidance(context);
      assert.ok(tip.source,sectionKey+'.'+componentId+' needs a printed UHPAB page');
      assert.ok(tip.source.href.endsWith('#page='+(Number(tip.source.label.match(/\d+/)[0])+14)));
      const prompt=buildUhpabGenerationPrompt(context,'draft');
      assert.ok(prompt.includes(tip.source.label) && prompt.includes(tip.source.instruction),sectionKey+'.'+componentId);
      assert.match(prompt,/nursing or midwifery diploma student in Uganda/);
      assert.ok(tip.regionalHint,sectionKey+'.'+componentId);
      if(!['specificObjectives','generalObjective','researchQuestions','introduction'].includes(componentId)){
        assert.ok(buildUhpabGenerationPrompt(context,'draft').includes(tip.regionalHint),componentId);
      }
      count++;
    }
  }
  console.log('Checked '+count+' '+projectType+' sections');
}
// A real Ugandan study, using a short paraphrase of the published abstract.
// The example is for the guide only. It must never be sent as another student's evidence.
const { normalizeUhpabGeneratedDraft }=await import(pathToFileURL(output));
const localSource={
  citationText:'(Kayiwa et al., 2022)',
  apaReference:'Kayiwa, D., et al. (2022). Determinants of hygiene practices among mothers seeking delivery services from healthcare facilities in the Kampala metropolitan area, Uganda. https://doi.org/10.1080/09603123.2020.1755015',
  notes:'In greater Kampala, 19.9% of mothers wanted to wash their hands but could not.'
};
const c2={projectTitle:'Factors associated with handwashing among mothers seeking delivery services in Kampala',sectionKey:'chapter2',componentId:'introduction',componentLabel:'2.0 Introduction',knownSources:[localSource]};
const localExample='<p>This chapter reviews literature on handwashing among mothers seeking delivery services. In the greater Kampala metropolitan area, 19.9% of the mothers surveyed wanted to wash their hands but could not (Kayiwa et al., 2022). The review follows the specific objectives of the study.</p>';
for(const projectType of ['proposal','report']){
  const c={...c2,projectType};
  assert.match(normalizeUhpabGeneratedDraft(localExample,c),/19\.9%/);
  assert.equal(sectionDraftBudget('chapter2','introduction'),undefined);
  const guidance=sectionGuidance(c);
  assert.match(guidance.length,/maximum of half a page/i);
  assert.doesNotMatch(guidance.length,/words|paragraph|characters/i);
  const paragraphs=localExample.replace(' In the greater','</p><p>In the greater').replace(' The review follows the specific objectives of the study.','');
  assert.match(normalizeUhpabGeneratedDraft(paragraphs,c),/<\/p>\s*<p>/);
  const narrative=localExample.replace('In the greater Kampala metropolitan area,','Kayiwa et al. (2022) reported that in the greater Kampala metropolitan area,').replace('could not (Kayiwa et al., 2022)','could not');
  assert.match(normalizeUhpabGeneratedDraft(narrative,c),/Kayiwa et al\. \(2022\)/);
  assert.throws(()=>normalizeUhpabGeneratedDraft(localExample,{...c,knownSources:[localSource,{...localSource,apaReference:localSource.apaReference.replace('Determinants','Other determinants')}]}),/save a source/);
  assert.throws(()=>normalizeUhpabGeneratedDraft(localExample.replace('19.9%', '91.9%'),c),/figure/);
  assert.throws(()=>normalizeUhpabGeneratedDraft(localExample,{...c,knownSources:[{...localSource,notes:''}]}),/save a source/);
  assert.doesNotMatch(buildUhpabGenerationPrompt({...c,knownSources:[]},'draft'),/Kayiwa|19\.9%/);
}
assert.match(notesPrompt(proposalGroups[1],'Topic','Notes'),/five pages and twenty in-text citations/);
assert.match(notesPrompt(proposalGroups[1],'Topic','Notes'),/Start with an overview of the outcome/);
assert.ok(previewAdvice('chapter1','This proposal outlines the topic.').length);
const start=(n,extra={})=>getUhpabLocalStarterDraft({projectType:'report',sectionKey:'chapter'+n,componentId:'introduction',componentLabel:'Introduction',...extra});
assert.match(start(3),/methods used/);
assert.doesNotMatch(start(4,{studyContext:'Planned sample of 150'}),/150/);
assert.ok(previewAdvice('chapter4',start(4)).length);
assert.match(start(4,{analysedRecords:97,projectTitle:'Simulation only'}),/97 simulated records/);
for (const n of [1,3,4,5]) {
  const budget=sectionDraftBudget('chapter'+n,'introduction');
  const body=start(n,{projectTitle:'Simulation only'}).replace(/<[^>]+>/g,'');
  assert.ok(body.length<=budget.maxCharacters && body.split(/\s+/).length<=budget.maxWords);
}
assert.throws(()=>readNotesDraft(proposalGroups[1],JSON.stringify({introduction:'<script>alert(1)</script>',body:'text'}),'',[]));
assert.deepEqual(draftWarnings('','The survey will not support claims of cause and effect.'),[]);
assert.equal(draftWarnings('','It will not support claims of cause and effect, but age caused delays.').length,1);
assert.ok(draftWarnings('blank missing','incorrect/blank (0)').length);
assert.ok(draftWarnings('within preceding four weeks','shifts preceding the last four weeks').length);
assert.deepEqual(draftWarnings('blank missing','blank responses are missing'),[]);
const {previewChecks,draftQuality,applyPhrase,localEdit,correctionPrompt}=await import(pathToFileURL(output));
assert.match(draftQuality('chapter3','studyVariables','<p>Age group by interview and record review.</p>','Exit interview only','').issues.join(' '),/record source/);
assert.doesNotMatch(notesPrompt(proposalGroups[1],'Test topic','Supplied evidence'),/34-53|75 words|650 characters|Use 1 paragraph\./);
assert.deepEqual(previewChecks('chapter2','introduction',localExample.replace(' In the greater','</p><p>In the greater')).issues,[]);
const change=(from,to)=>JSON.stringify({from,to});
const line='In May 2027, the tutor may support the trainee if sessions overlap.';
const {reviewGroups,readConflicts}=await import(pathToFileURL(output));
{
  const {collectionPlan,reviewObjectives,dataset,responseBatch,publishAnalysis,currentAnalysis}=await import(pathToFileURL(output));
  const table=(key,code,prompt,options)=>'<p>'+key+'</p><table><tr><th>Code</th><th>Question</th><th>Options</th></tr><tr><td>'+code+'</td><td>'+prompt+'</td><td>'+options+'</td></tr></table>';
  const html=table('N = never; E = every time; X = no opportunity; R = cannot recall.','P1','How often did you practise?','N / E / X / R')+
    table('N = no; Y = yes; R = cannot recall.','B1','Was there a barrier?','N / Y / R');
  const chapters={chapter1:{specificObjectives:'<p>1. To describe practice among trainees.</p><p>2. To describe barriers among trainees.</p>'},appendices:{tools:html}};
  const objectives=reviewObjectives(chapters);
  const links=objectives.map((objective,i)=>({objective,exclude:i?['R']:['X','R']}));
  const plan=(tools,existing=[])=>collectionPlan(tools,objectives,links,existing);
  const {items,issues,uncovered}=plan(html);
  assert.deepEqual(issues,[]);
  assert.deepEqual(uncovered,[]);
  assert.equal(items.length,2);
  assert.deepEqual(plan(html,items).items,[]);
  assert.deepEqual(plan(html,items.slice(0,1)).items,[items[1]]);
  assert.ok(plan(html.replace('never','rarely'),items).issues.length);
  assert.ok(plan(html.replace('B1','P1')).issues.length);
  assert.ok(plan(html.replace('N = no;','')).issues.length);
  chapters._dataQuestions=items;
  const {recordEntry,entryData,eligibility}=await import(pathToFileURL(output));
  const first=recordEntry(items,[],'R001',['E','R']);
  assert.throws(()=>recordEntry(items,first,'r001',['N','Y']),/already entered/);
  assert.throws(()=>recordEntry(items,first,'R002',['E']),/B1/);
  assert.throws(()=>recordEntry(items,first,'R002',['E','E']),/answer code/);
  assert.throws(()=>recordEntry(items,first,'R002',['','']),/No answers/);
  const corrected=recordEntry(items,first,'R001',['N','Y'],0);
  assert.deepEqual(first,[['R001','E','R']]);
  assert.deepEqual(entryData(items,corrected).rows,[['R001','N','Y']]);
  const gated=[{code:'A',options:['Yes','No']},{code:'B',options:[],askIf:{code:'A',answer:'Yes'}}];
  assert.equal(eligibility(gated[1],gated,['2']),'skip');
  assert.throws(()=>recordEntry(gated,[],'R001',['1','lots']),/number/);
  assert.throws(()=>recordEntry(gated,[],'R001',['','5']),/eligibility/);
  assert.deepEqual(recordEntry(gated,[],'R001',['2','5']),[['R001','2','']]);
  assert.deepEqual(recordEntry(gated,[],'R001',['1','0']),[['R001','1','0']]);
  const batch=(p='N',missing='')=>responseBatch(chapters,dataset([['record_id','P1','B1'],['T1',p,'N'],['T2','E','Y'],['T3','X','R'],['T4','R','N'],['T5','','Y']]),missing);
  assert.ok(batch('Y').errors.length);
  assert.ok(batch('N','N').errors.length);
  chapters.appendices.tools=html.replace('never','rarely');
  assert.match(batch().errors[0],/Appendix 1/);
  chapters.appendices.tools=html;
  const result=batch();
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.findings.map(f=>[f.valid,f.rows[0].label,f.exclusions]),[[2,'never',[1,1]],[4,'no',[1]]]);
  for(const format of ['pie','bar','table']){
    const saved=structuredClone(publishAnalysis(chapters,result.findings,format));
    const {draftPassages,draftRequest,comparisonChoices,synthesisPreviews}=await import(pathToFileURL(output));
    const four=synthesisPreviews(saved,'chapter4','objectiveFindings');
    const response=JSON.stringify(four.map(p=>({code:p.code,text:'The responses were divided between the options.'})));
    assert.throws(()=>draftPassages(four,{},true,response.replace('divided','90% divided')));
    assert.throws(()=>draftPassages(four,{},true,response.replace('B1','P1')));
    const check=(text,frequency=9)=>draftPassages([{...four[0],finding:{...four[0].finding,valid:29,rows:[{label:'sometimes',frequency}]}}],{},true,JSON.stringify([{code:four[0].code,text}]));
    assert.throws(()=>check('Most students selected sometimes.'),/half/);
    assert.throws(()=>check('A majority selected sometimes.',14),/half/);
    assert.throws(()=>draftPassages(four,{},true,response.replace('The responses were divided','Most students were divided')),/half/);
    check('A majority selected sometimes.',15);
    check('The most frequent answer was sometimes.');
    check('This does not establish cause.');
    check('This cannot establish actual behaviour or its causes.');
    assert.throws(()=>check('This does not establish cause, but availability caused the outcome.'),/cause/);
    const draft=draftPassages(four,{},true,response);
    saved.chapter4={objectiveFindings:draft.map(d=>d.text).join('\n')};
    assert.ok(draft.every(d=>d.text.startsWith('SIMULATED DATA ONLY')));
    assert.throws(()=>draftRequest(synthesisPreviews(saved,'chapter4','objectiveFindings'),{},true));
    const five=synthesisPreviews(saved,'chapter5','discussionOfFindings');
    const discuss=text=>draftPassages(five,{1:'A study reported adherence.',2:'A survey reported access.'},true,JSON.stringify(five.map(p=>({code:p.code,text}))));
    assert.throws(()=>discuss('Practice was lower than the published rate.'),/ranking/);
    assert.throws(()=>discuss('Difficulty was higher than facility access.'),/ranking/);
    discuss('These measures differ. We cannot determine which rate was higher.');
    assert.throws(()=>draftRequest(five,{},true),/Chapter Two/);
    const study={chapter2:{body:'Kado (2025) reported different patterns of practical attendance.'},references:{content:'Kado, P. (2025). A study of practical attendance. College Press.'}};
    assert.equal(comparisonChoices(study).length,1);
    const {assembleReport,reportRequest,reportPrerequisites}=await import(pathToFileURL(output));
    const barrierSource='Kado (2025) described barriers to practical attendance among trainees.';
    const book=structuredClone({...saved,...study,chapter2:{body:'<p>'+study.chapter2.body+'</p><p>'+barrierSource+'</p>'},chapter3:{},preliminaryPages:{dedication:'My original dedication'}});
    for(const item of reportPrerequisites(book)){
      const [section,key]=item.split('.');
      assert.ok(key,item);
      book[section][key]='Reviewed protocol text.';
    }
    assert.deepEqual(reportPrerequisites(book),[]);
    const sources=[study.chapter2.body,barrierSource];
    const title='Practice and barriers in March 2027';
    const responseText={aim:'This exercise describes reported practice in March 2027.',objectives:sources.map(()=>({
      discussion:'The settings and response categories differ between surveys.',
      conclusion:'Responses were divided across the options.',
      recommendation:'Tutors could check the register before the next placement.',
      implication:'Self reports cannot establish actual behaviour or its causes.'
    }))};
    const generate=(input=responseText)=>assembleReport(title,book,true,sources,JSON.stringify(input));
    const before=JSON.stringify(book);
    const report=generate();
    const {plannedMethods,reviseMethod,reportNumbers}=await import(pathToFileURL(output));
    const table='<table><tr><td>Keep this row</td></tr></table>';
    const methodBook={...book,chapter3:{...book.chapter3,studyDesign:'<p>The team will collect responses.</p>'+table},
      _sectionReviews:{'chapter3.studyDesign':'old','chapter1.scope':'stable'}};
    const [design]=plannedMethods(methodBook);
    assert.equal(design.key,'studyDesign');
    const item=design.items[0];
    assert.match(reviseMethod(methodBook,design,item.index,item.suggestion,'We collected anonymous forms.').changes[0].body,/would collect responses\. We collected/);
    assert.throws(()=>reviseMethod(methodBook,design,item.index,item.suggestion,'We will collect responses.'),/past tense/);
    assert.match(item.suggestion,/would collect/);
    const revised=reviseMethod(methodBook,design,item.index,'The team collected anonymous responses.');
    assert.equal(revised.chapters.chapter3.studyDesign,'<p>The team collected anonymous responses.</p>'+table);
    assert.deepEqual(revised.chapters._sectionReviews,{'chapter1.scope':'stable'});
    assert.throws(()=>reviseMethod(revised.chapters,design,item.index,item.suggestion),/changed/);
    assert.throws(()=>reviseMethod(methodBook,design,item.index,item.text),/verified/);
    assert.deepEqual(reportNumbers('15 of 24 (62.5%); 9 of 29 (31%); 15/24 (18.75%)'),['15/24 (18.75%)']);
    assert.match(report.chapters.preliminaryPages.abstract,/simulated questionnaire records/);
    assert.match(report.chapters.preliminaryPages.abstract,/P1 /);
    assert.match(report.chapters.preliminaryPages.abstract,/B1 /);
    assert.throws(()=>assembleReport(title,book,false,sources,JSON.stringify(responseText)),/simulated/);
    // Publish a separate fixture from the questionnaire, without the simulated Chapter Four passages.
    const collected=publishAnalysis(structuredClone({...chapters,chapter1:book.chapter1,chapter2:book.chapter2,
      chapter3:book.chapter3,references:book.references,preliminaryPages:{}}),result.findings,format,'collected');
    const actual=assembleReport(title,collected,false,sources,JSON.stringify(responseText),'A clinic survey used anonymous forms.');
    assert.match(actual.chapters.preliminaryPages.abstract,/clinic survey/);
    assert.doesNotMatch(reportRequest(title,collected,false,sources),/clinic survey/);
    assert.throws(()=>assembleReport(title,collected,false,sources,JSON.stringify(responseText),'word '.repeat(301)),/300 words/);
    assert.equal(JSON.stringify(book),before);
    assert.match(report.title,/SIMULATED DATA ONLY/);
    assert.equal(report.chapters.preliminaryPages.dedication,book.preliminaryPages.dedication);
    assert.equal(report.chapters.chapter4.objectiveFindings,book.chapter4.objectiveFindings);
    assert.match(report.chapters.chapter4.introduction,/SIMULATED/);
    assert.equal(currentAnalysis(report.chapters).length,2);
    assert.match(report.chapters.chapter5.discussionOfFindings,/Kado/);
    assert.throws(()=>reportRequest(title,report.chapters,true,sources),/already written/);
    assert.throws(()=>reportRequest(title,book,true,['Unknown source',sources[1]]),/matching/);
    assert.throws(()=>reportRequest(title,{...book,_responseAnalysis:null},true,sources),/Reviewed results/);
    assert.throws(()=>reportRequest(report.title,collected,false,sources),/simulated/);
    assert.throws(()=>generate({...responseText,aim:'This study describes practice in 2033.'}),/Aim/);
    assert.throws(()=>generate({...responseText,objectives:[]}),/every objective/);
    responseText.objectives[0].discussion='Adherence was higher than the other study.';
    assert.throws(()=>generate(),/ranking/);
    assert.equal(comparisonChoices({...study,references:{}}).length,0);
    assert.equal(currentAnalysis(saved).length,2);
    saved._responseAnalysis.findings[0].exclusions[0]=0;
    assert.equal(currentAnalysis(saved).length,0);
  }
}
const {depthInstructions,depthResults,compareExcerpt,evidenceRows,checkRecord}=await import(pathToFileURL(output));
const citationStep={section:'chapter2',component:'body',text:'The survey found a rate of 45% (Kato, 2024).'};
const refStep={section:'references',text:'Kato, P. (2024). A student survey. Journal. https://doi.org/10.1234/example'};
const [record]=evidenceRows([citationStep,refStep]);
assert.equal(record.doi,'10.1234/example');
const work={DOI:record.doi,title:['A student survey'],author:[{family:'Kato'}],publisher:'Journal',published:{'date-parts':[[2024]]}};
assert.match(checkRecord(record,work),/Findings not verified/);
assert.match(checkRecord(record,{...work,published:{'date-parts':[[2023]]},'published-print':work.published}),/Confirm the edition/);
assert.match(checkRecord(record,{...work,title:['A student']}),/Compare/);
assert.match(checkRecord(record,{...work,title:['A student'],subtitle:['survey']}),/Findings not verified/);
assert.match(checkRecord(record,{...work,title:['Another study']}),/Compare/);
assert.equal(evidenceRows([citationStep,{...refStep,text:refStep.text+'\n'+refStep.text}])[0].ambiguous,true);
assert.match(compareExcerpt(citationStep.text,'Observed: 145%'),/Not found/);
assert.match(compareExcerpt(citationStep.text,'Observed: 45.0%'),/denominator/);
const depth=reviewGroups([citationStep,refStep],depthInstructions).groups[0];
const item={section:1,focus:'scope',quote:citationStep.text,question:'Who was surveyed?'};
const verified=depthResults(depth,JSON.stringify([item,{...item,quote:'Invented supporting passage.'},{...item,section:2},{...item,focus:'fake'}]));
assert.equal(verified.findings.length,1);
assert.equal(verified.rejected,3);
const parts=['The target is 30 trainees.','The target is 20 trainees.','x'.repeat(23000),'y'.repeat(23000),'z'.repeat(33000)].map((text,i)=>({text,component:i?'step'+i:'scope'}));
const {groups,skipped}=reviewGroups(parts);
const privatePages=['titlePage','ethicalRequirements','informationSheets','maps'].map(component=>({component,text:'Private identifier',section:'appendices'}));
assert.doesNotMatch(reviewGroups([...privatePages,parts[0]]).groups[0].prompt,/Private identifier/);
assert.deepEqual(skipped,[parts[4]]);
assert.equal(groups.length,2);
assert.ok(groups.every(g=>g.prompt.length<=31500&&g.steps.includes(parts[0])));
const pair={a:1,b:2,quote:parts[0].text,other:parts[1].text,reason:'Two targets.'};
const compared=readConflicts(groups[0],JSON.stringify([pair,{...pair,b:1},{...pair,quote:'The target is 90 trainees.'}]));
assert.equal(compared.rejected,2);
const quotes=['If the number of eligible students is 108 or fewer, all eligible students will be invited.','Review X X Pilot X Survey X'];
assert.equal(readConflicts({steps:quotes.map(text=>({text}))},JSON.stringify([{...pair,quote:quotes[0],other:quotes[1]}])).rejected,1);
assert.equal(compared.findings.length,1);
assert.throws(()=>readConflicts(groups[0],'{}'));
assert.equal(applyPhrase(line,JSON.stringify([{from:'may',to:'will'},{from:'sessions overlap',to:'sessions coincide'}])),line.replace('overlap','coincide'));
assert.throws(()=>applyPhrase(line,'[]'));
assert.equal(applyPhrase(line,change('sessions overlap','sessions coincide')),line.replace('overlap','coincide'));
for(const [from,to] of [['2027','2028'],['may support','supports'],['May','June'],['the tutor may support the trainee','the trainee may support the tutor'],['sessions','<em>sessions</em>'],['the','a'],['absent','available'],['if','']])
  assert.throws(()=>applyPhrase(line,change(from,to)));
assert.throws(()=>applyPhrase(line,change('sessions','lessons'),'Another sentence.'));
assert.throws(()=>applyPhrase('Kado (2024) described attendance.',change('Kado','Miro')));
assert.ok(!correctionPrompt({id:'studySetting',html:'PRIVATE',notes:'PRIVATE',refs:'PRIVATE'},line,'Shorten').includes('PRIVATE'));
const targeted=correctionPrompt({type:'report',id:'studySetting',html:'PRIVATE',notes:'PRIVATE',refs:'PRIVATE'},line,'Shorten','Simplify the wording');
assert.match(targeted,/report/);
assert.match(targeted,/Simplify the wording/);
assert.ok(!targeted.includes('PRIVATE'));
const formula='A 5% margin of error: 1.96 squared times 0.5 times 0.5 divided by 0.10 squared, which equals 96.04.';
assert.match(localEdit('sampleSize',formula).after,/10%/);
assert.equal(localEdit('sampleSize',formula.replace('96.04','385.00')),undefined);
assert.equal(localEdit('studyDesign',formula),undefined);
const flags=(id,html,notes='',refs='')=>draftQuality(id==='tools'?'appendices':id==='background'?'chapter1':'chapter3',id,html,notes,refs).issues.join(' ');
assert.match(flags('background','<p>Attendance was 69%.</p>','Attendance was 59%'),/69%/);
assert.doesNotMatch(flags('background','<p>Attendance was 59.0 percent.</p>','59%'),/not found/);
assert.match(flags('background','<p>Kado (2024) reported attendance.</p>','','<p>Kado, P. (2024). Research in practice. https://doi.org/</p>'),/incomplete DOI/);
assert.match(flags('samplingMethod','<p>We will use convenience sampling.</p>','simple random sampling'),/simple random/);
assert.match(flags('studyDesign','<p>The survey will establish causation.</p>','cross-sectional'),/causation/);
assert.doesNotMatch(flags('studyDesign','<p>This cross-sectional study cannot prove causation.</p>','cross-sectional'),/cause|causation/);
assert.match(flags('ethicalConsiderations','<p>Ethical approval was granted.</p>'),/approval record/);
assert.doesNotMatch(flags('ethicalConsiderations','No permission has been granted.'),/approval record/);
assert.match(flags('ethicalConsiderations','No permission has been granted. Consent was obtained.'),/approval record/);
const grid='<table><tr><th>Code</th><th>Question</th><th>Yes</th><th>No</th></tr><tr><td>Q1</td><td>Was water available?</td><td></td><td></td></tr></table>';
assert.doesNotMatch(flags('tools',grid),/response choices/);
assert.match(flags('tools',grid.replace('Yes','')),/response choices/);
assert.doesNotMatch(flags('ethicalConsiderations','<p>Approval will be sought.</p>'),/approval record/);
assert.match(flags('tools','<table><tr><td>B1</td><td>Surely you agree?</td></tr><tr><td>B1</td><td>Why?</td></tr></table>','B1 B2'),/Repeated.*B2.*leading/);
assert.equal(flags('tools','<table><tr><td>B1</td><td>Was water available?</td></tr></table><h3>Analyst key</h3><table><tr><td>B1</td><td>Yes</td></tr></table>','B1'),'');
assert.match(flags('tools','<p>Blank answers score zero.</p>','blank missing'),/missing/);
assert.match(flags('tools','<p>shifts preceding the last four weeks</p>','within preceding four weeks'),/recall/);
assert.match(flags('sampleSize','A 5% margin of error, divided by 0.10 squared.'),/mismatch/);
assert.equal(flags('sampleSize','Margin of error of 10%, divided by 0.10 squared. We cannot guarantee precision.'),'');
assert.equal(flags('studyDesign','A descriptive cross-sectional study cannot establish causes.'),'');
assert.match(flags('background','<p>Abel et al. (2024) observed students.</p>','Abel et al. (2024) students as observers.'),/who observed/);
assert.doesNotMatch(flags('scope','<p>It will not test causes.</p>'),/correlation/);
const inspectDesign=html=>previewChecks('chapter3','studyDesign',html);
assert.equal(inspectDesign('<p>'+('word '.repeat(66))+'</p>').issues.length,1);
assert.equal(inspectDesign('<p>'+('abcdefgh '.repeat(55))+'</p>').issues.length,1);
assert.equal(inspectDesign('<p>Design</p><p>Reason</p>').issues.length,1);
assert.deepEqual(inspectDesign('<p>Cross-sectional survey</p><table><tr><td><p>Data</p></td></tr></table>'),{words:2,characters:22,issues:[]});
assert.equal(previewChecks('chapter1','scope','<p>Content scope: attendance.</p><p>Geographical scope: A.</p><p>Time scope: 2027.</p>').issues.length,0);
assert.ok(previewChecks('chapter2','body','<h3>Evidence</h3><p>In the supplied notes.</p>').issues.length);
const appendix={...proposalGroups[4],fields:{tools:'Instrument'}};
const parseTool=tools=>readNotesDraft(appendix,JSON.stringify({tools}),'',[]);
const {isDraftMarkup}=await import(pathToFileURL(output));
assert.ok(isDraftMarkup('<p>First<br>Second<br />Third</p>'));
assert.ok(!isDraftMarkup('<p>First<br onclick="alert(1)">Second</p>'));
assert.match(flags('background','Low adherence indicates that barriers were present.'),/does not identify barriers/);
assert.ok(isDraftMarkup('<p><strong>Practice</strong></p><table><tbody><tr><td>P1</td></tr></tbody></table>'));
assert.throws(()=>parseTool('<p><strong onclick="x">Practice</strong></p>'));
assert.match(notesPrompt(proposalGroups[2],'Title','Evidence'),/65 words or 480 characters/);
const comparisonWidths=manuscriptColumnWidths([['Measure','Valid n','Never n (%)','Sometimes n (%)','Often n (%)','Every time n (%)']]);
assert.equal(comparisonWidths.reduce((a,b)=>a+b),9026);
assert.ok(comparisonWidths[3]>comparisonWidths[2] && comparisonWidths[1]<comparisonWidths[2]);
const widths=manuscriptColumnWidths([['Item','Question','Y','N','U'],['K1','Before touching a patient','','','']]);
const matrix=manuscriptColumnWidths([['Code','Question','Yes','No','Not applicable','Not sure'],['Q1','Did you clean your hands before every patient contact?','','','','']]);
assert.equal(matrix.reduce((sum,v)=>sum+v),9026);
assert.ok(matrix[1]>matrix[2]*4 && matrix[4]>matrix[2]);
assert.equal(widths.reduce((n,w)=>n+w),9026);
assert.ok(widths[1]>widths[2]*4);
console.log('PASS reference parsing, questionnaire layout, draft screening and warning cases');
const {cleanManuscriptSection}=await import(pathToFileURL(output));
const {questionFocus}=await import(pathToFileURL(output));
const fieldIssues=html=>cleanManuscriptSection(html,'Consent','appendices','ethicalRequirements').problems;
assert.equal(fieldIssues('<p><strong>Participant signature:</strong> __________</p>').length,0);
assert.ok(fieldIssues('<p>___________</p>').length);
assert.ok(fieldIssues('<p><strong>Signature:</strong> _________|____</p>').length);
const frequencies=['How often is attendance reported among students?','What is the frequency of self-reported attendance among students?'];
const proportions=['What proportion of students report difficulty in March 2027?','What is the proportion reporting difficulty among students in March 2027?'];
for(const pair of [frequencies,proportions]) {
  assert.equal(questionFocus(pair[0]),questionFocus(pair[1]));
  assert.notEqual(questionFocus(pair[0]),questionFocus(pair[1].replace('students','teachers')));
}
assert.notDeepEqual([frequencies[0],proportions[0]].map(questionFocus),[proportions[1],frequencies[1]].map(questionFocus));
const pasted='<h3>Page A</h3><h3><p>Instructions</p><table><tr><td>P1</td><td>Never</td></tr></table></h3>';
const cleaned=cleanManuscriptSection(pasted,'Tools','appendices','tools').html;
assert.match(cleaned,/<h3>Page A<\/h3><p>Instructions<\/p><table>/);
assert.match(cleaned,/<td>P1<\/td>/);
