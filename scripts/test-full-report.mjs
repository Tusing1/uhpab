import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const outfile=resolve('tmp/full-report-tests.mjs');
await build({stdin:{resolveDir:process.cwd(),contents:`
  export * from './src/lib/fullReport';
  export * from './src/lib/reportTransition';
  export * from './src/lib/reportAlignment';
  export * from './src/lib/chapterFiveReview';
  export {synthesisPreviews} from './src/lib/researchSynthesis';
  export {reviewObjectives} from './src/lib/literatureNotes';
  export {dataset} from './src/lib/studyData';
  export {responseBatch} from './src/lib/responseBatch';
  export {publishAnalysis} from './src/lib/responseAnalysis';
`},bundle:true,platform:'node',format:'esm',alias:{'@':resolve('src')},outfile});
const {inventedPracticeItem,deniesMeasuredItem,reportRequest,assembleReport,reportPrerequisites,reportReadiness,needsReportWriting,comparisonFit,
  reportRevisions,applyRevisions,plannedMethods,reportNumbers,
  chapterFiveReview,recommendationGaps,synthesisPreviews,
  dataset,responseBatch,publishAnalysis,reviewObjectives}=await import(pathToFileURL(outfile));
const expense=(sentence)=>comparisonFit('Describe transport costs among mothers','Did transport costs delay attendance?',sentence);
assert.ok(expense('Transport fares delayed attendance.').score>expense('Household wealth was associated with attendance.').score);
assert.match(expense('Household wealth was associated with attendance.').note,/not a measure/);
assert.ok(expense('Attendance at antenatal care.').score<expense('Transport fares were expensive.').score);
const history=(s)=>comparisonFit('Uptake of screening','Have you ever undergone screening?',s);
assert.ok(history('Women had undergone screening.').score>history('Women knew about screening.').score);
assert.ok(history('Women reported awareness of past screening.').note);
const symptoms=s=>comparisonFit('Knowledge of screening','Can women undergo cervical cancer screening without symptoms?',s);
assert.ok(symptoms('Women knew about screening without symptoms.').score>symptoms('Women knew about cervical screening.').score);
assert.match(symptoms('Women knew about cervical screening.').note,/General awareness/);
assert.ok(expense('The cost of transport was high.').score>expense('Transport was slow and treatment costs were high.').score);
assert.ok(comparisonFit('Antenatal care','First visit by 12 completed weeks?','Early antenatal attendance was uncommon.').note);
assert.match(comparisonFit('Nurses','Hand hygiene before patient contact','Nurses reported compliance.').note,/Overall compliance/);
const shortage=(s)=>comparisonFit('Hand hygiene among nurses','Did a lack of water affect practice?',s);
assert.ok(shortage('Health care workers reported water shortages.').score>shortage('Water for household use.').score);
assert.equal(shortage('Nurses in Uganda reported long shifts.').score,0);
assert.ok(shortage('Health workers reported water shortages.').score>shortage('Nurses reported handwashing with soap and water.').score);
assert.match(history('Women underwent screening last month.').note,/recall period/);
const items=['Did transport costs make attending antenatal care difficult?'];
assert.ok(inventedPracticeItem('What is missing is cross-tabulation with timing and wealth items.',items));
assert.ok(!inventedPracticeItem('No wealth items were included.',items));
assert.ok(!inventedPracticeItem('The wealth item was measured.',['How much household wealth was reported?']));
assert.equal(deniesMeasuredItem('The records do not measure distance, transport costs or awareness.',items),true);
assert.equal(deniesMeasuredItem('The records do not measure the effect of transport costs.',items),false);
assert.equal(deniesMeasuredItem('The study did not measure transport costs.',[]),false);
const statements=[
  'Kado (2025) reported varied attendance at practical sessions among trainees.',
  'Kado (2025) described barriers to placements among trainees.',
  'Kado (2025) reported traffic congestion during the morning commute.'
];
const book={
  chapter1:{specificObjectives:'<p>1. To describe attendance among trainees.</p><p>2. To describe barriers among trainees.</p>'},
  chapter2:{body:statements.map(s=>'<p>'+s+'</p>').join('')},chapter3:{},
  appendices:{tools:'Anonymous questionnaire.',similarityReport:'No external similarity report is attached.'},
  references:{content:'Kado, P. (2025). A study of practical attendance. College Press.'}
};
for(const item of reportPrerequisites(book)){
  const [section,key]=item.split('.');
  if(key)book[section][key]='Reviewed protocol text.';
}
const [a,b]=reviewObjectives(book);
book._dataQuestions=[['A1',a,'Was attendance required?'],['A2',a,'Was attendance recorded?'],['B1',b,'Were there placement barriers?']]
  .map(([code,objective,prompt])=>({code,objective,prompt,options:['Yes','No']}));
const batch=responseBatch(book,dataset([['record_id','A1','A2','B1'],['T1','1','1','2'],['T2','2','1','1']]),'');
assert.deepEqual(batch.errors,[]);
const chapters=publishAnalysis(book,batch.findings,'table');
const choices=['attendance','barriers'].map((measure,i)=>({
  code:i?'B1':'A2',sentence:statements[i],population:'Trainees',measure,
  rationale:'Both surveys cover '+measure+' but settings differ.'
}));
const title='Placement survey',project={course:'Diploma in Midwifery'};
const ask=(input,c=chapters,p=project)=>reportRequest(title,c,false,input,p);
const prompt=ask(choices);
assert.match(prompt,/Diploma in Midwifery/);
assert.match(prompt,/follow directly from findings/);
assert.doesNotMatch(prompt,/nursing|record_id/i);
const evidence=JSON.parse(prompt.split('\n').at(-1)).evidence;
assert.equal(evidence[0].mainMeasure,'A2');
assert.equal(String(evidence[0].year),'2025');
assert.equal(evidence[1].population,'Trainees');
assert.match(ask(choices,chapters,{course:'Clinical Medicine'}),/Clinical Medicine/);
for(const patch of [{code:'B1'},{code:''},{population:''},{measure:''},{rationale:'same'},{sentence:statements[2]},{sentence:statements[1]}])
  assert.throws(()=>ask([{...choices[0],...patch},choices[1]]),/objective/i);
assert.throws(()=>ask(choices,{...chapters,responseDataOrigin:'simulated'}),/simulated/);
assert.throws(()=>ask(choices,chapters,{responseDataOrigin:'simulated'}),/simulated/);
assert.throws(()=>ask(choices,{...chapters,_responseAnalysis:{...chapters._responseAnalysis,origin:'simulated'}}),/simulated/);
assert.throws(()=>reportRequest('Simulated data only',chapters,false,choices),/simulated/);
const raw=JSON.stringify({aim:'This exercise describes placement experiences.',objectives:choices.map(()=>({
  discussion:'The settings and response categories differ between surveys.',
  conclusion:'Responses were limited to this sample.',
  recommendation:'Tutors could check the register before the next placement.',
  implication:'Self reports cannot establish actual behaviour or its causes.'
}))});
const draft=assembleReport(title,chapters,true,choices,raw,'',project).chapters;
const named=raw.replace('The settings','For A2 the settings');
assert.doesNotThrow(()=>assembleReport(title,chapters,true,choices,named,'',project));
for(const invalid of ['A20','B1','A2 33%','A2 with 40 records']) {
  assert.throws(()=>assembleReport(title,chapters,true,choices,named.replace('A2',invalid),'',project),/unsupported wording/);
}
assert.match(draft.chapter5.recommendations,/For training only/);
assert.match(draft.preliminaryPages.abstract,/For training only/);
const instruction=raw.replace('Tutors could check the register before the next placement.', 'The hospital team should change its service using a new register this week.');
assert.throws(()=>assembleReport(title,chapters,true,choices,instruction,'',project),/cannot justify service changes/);
assert.doesNotMatch(assembleReport(title,chapters,false,choices,instruction,'A signed survey of attendance.',project).chapters.chapter5.recommendations,/For training only/);
assert.equal(draft.chapter2?.introduction,chapters.chapter2?.introduction,'Never insert a generic literature introduction');
assert.match(draft.preliminaryPages.abstract,/A2 .*2 of 2/);
assert.doesNotMatch(draft.preliminaryPages.abstract,/A1 /);
assert.match(draft.chapter4.objectiveFindings,/A1:/);
assert.match(draft.chapter5.discussionOfFindings,/attendance recorded/);
assert.equal(draft.responseDataOrigin,'simulated');
assert.equal(needsReportWriting(draft),false);
assert.equal(needsReportWriting({...draft,chapter4:{}}),true);
const status=reportReadiness(title,draft);
assert.ok(status.writing.every(w=>w.written&&!w.reviewed));
assert.ok(status.evidence.every(e=>!e.attached));
assert.equal(status.approval.key,'approval');
assert.equal(draft.appendices.similarityReport,book.appendices.similarityReport);
const collected=assembleReport(title,chapters,false,choices,raw,'An anonymous placement survey was used.',project);
assert.equal(collected.chapters.responseDataOrigin,'collected');
assert.ok(!collected.changes.some(change=>change.key==='similarityReport'));
const table='<table><tr><td><p>Students will return booklets.</p></td></tr></table>';
const cite='<a href="https://example.org/will">Kado (2025)</a>';
const original={
  ...draft,chapter1:{...draft.chapter1,scope:'<p><strong>Time scope:</strong> The study will run from March to June.</p>',
    background:'<p>The survey will describe attendance. '+cite+'</p>'},
  chapter2:{...draft.chapter2,body:'<p>Future research will compare trainees.</p><p>This survey will ask about barriers.</p>'},
  chapter3:{...draft.chapter3,studyDesign:'<p>The team will collect forms.</p>',dataPresentation:table+'<p>Each table will show exclusions.</p>',
    ethicalConsiderations:'<p>Written consent will be obtained.</p>'},
  _sectionReviews:{'chapter3.studyDesign':true,'chapter1.specificObjectives':true}
};
const before=JSON.stringify(original);
const measures={1:'No',2:'Yes'};
const revisions=reportRevisions(original,title,measures);
const after=applyRevisions(original,revisions).chapters;
assert.equal(JSON.stringify(original),before);
assert.equal(after._writingUndo['chapter3.studyDesign'],original.chapter3.studyDesign);
assert.deepEqual(after._sectionReviews,{'chapter1.specificObjectives':true});
assert.ok(after.chapter3.dataPresentation.startsWith(table));
assert.ok(after.chapter1.background.includes(cite));
assert.ok(after.chapter1.scope.includes('<strong>Time scope:</strong>'));
assert.match(after.chapter2.body,/Future research will compare/);
assert.match(after.chapter3.ethicalConsiderations,/consent would be obtained/);
assert.equal(after._tableFigureRegister,original._tableFigureRegister);
assert.equal(after.references,original.references);
assert.equal(after.appendices,original.appendices);
assert.deepEqual(plannedMethods(after).map(g=>g.key),['dataPresentation']);
for(const section of [after.chapter4.objectiveFindings,after.chapter5.discussionOfFindings,after.preliminaryPages.abstract]){
  assert.match(section,/“No” accounted for 0 of 2 valid simulated responses \(0%\)/);
  assert.match(section,/“Yes” accounted for 1 of 2 valid simulated responses \(50%\)/);
  assert.deepEqual(reportNumbers(section),[]);
}
assert.equal(reportNumbers('6 of 29 valid simulated responses (31%)').length,1);
assert.deepEqual(reportRevisions(after,title,measures),[]);
const changedFocus={1:'Yes',2:'Yes'};
const switched=applyRevisions(after,reportRevisions(after,title,changedFocus)).chapters;
for(const section of [switched.preliminaryPages.abstract,switched.chapter4.objectiveFindings,switched.chapter5.discussionOfFindings])
  assert.match(section,/A2: .*?“Yes” accounted for 2 of 2 valid simulated responses/);
assert.deepEqual(reportRevisions(switched,title,changedFocus),[]);
assert.match(after.chapter5.discussionOfFindings,/“No” accounted for 0 of 2 valid simulated responses/);
assert.equal(reportRevisions({...original,_dataQuestions:[]},title,measures).some(r=>r.section==='chapter4'),false);
assert.equal(reportRevisions({...original,chapter5:{discussionOfFindings:'My original wording.'}},title,measures).some(r=>r.section==='chapter5'),false);
assert.equal(reportRevisions(collected.chapters,title,measures).some(r=>r.body.includes('simulated')),false);
console.log('PASS Phase 34: preserved plans, fieldwork boundary, evidence, undo, stale results and selected denominators');
const second={sentence:'Mena (2024) described self-reported attendance among college trainees.',population:'College trainees',measure:'Attendance',rationale:'Both studies describe attendance but the populations differ.'};
const richer={...chapters,chapter2:{body:book.chapter2.body+'<p>'+second.sentence+'</p>'},references:{content:book.references.content+'\nMena, A. (2024). Attendance and training at college. Training Press.'}};
const enhanced=[{...choices[0],response:'No',second},choices[1]];
assert.match(ask(enhanced,richer),/secondStudy/);
assert.throws(()=>ask(enhanced,chapters),/second statement/);
assert.throws(()=>ask([{...choices[0],second:choices[0]},choices[1]],richer),/different paper/);
assert.throws(()=>ask([{...choices[0],response:'Never'},choices[1]],richer),/current response/);
const ready=assembleReport(title,richer,true,enhanced,raw,'',project).chapters;
const conflicting=JSON.parse(raw);
conflicting.objectives[0].discussion='Yes was the selected answer for the placement question.';
const responses=[enhanced[0],{...choices[1],response:'Yes'}];
const training=assembleReport(title,richer,true,responses,JSON.stringify(conflicting),'',project);
assert.match(training.chapters.chapter5.conclusions,/“No” was less frequent than “Yes”/);
assert.match(training.chapters.chapter5.conclusions,/equally frequent/);
assert.doesNotMatch(training.chapters.chapter5.discussionOfFindings,/Yes was the selected/);
assert.ok(training.notices.some(note=>note.includes('wrong selected answer')));
const inventedTie=JSON.parse(raw);
inventedTie.objectives[0].discussion='The recorded responses were tied for this item.';
inventedTie.objectives[1].discussion='Participation was not reported by any respondents.';
const corrected=assembleReport(title,richer,true,responses,JSON.stringify(inventedTie),'',project);
const benefits=reportRevisions({...training.chapters,chapter1:{...training.chapters.chapter1,significance:'<p>The findings will give context. The researcher will gain experience.</p>'}},title,{});
assert.match(benefits.find(r=>r.key==='significance').body,/These uses require actual fieldwork.*could gain experience/);
assert.doesNotMatch(corrected.chapters.chapter5.discussionOfFindings,/were tied for this item|Participation was not reported/);
assert.throws(()=>assembleReport(title,richer,false,responses,JSON.stringify(conflicting),'An anonymous placement survey was used.',project),/selected response is No/);
assert.match(ready.chapter5.discussionOfFindings,/Mena \(2024\)/);
for(const text of [ready.preliminaryPages.abstract,ready.chapter4.objectiveFindings,ready.chapter5.discussionOfFindings])
  assert.match(text,/“No” accounted for 0 of 2 valid simulated responses/);
const main=c=>synthesisPreviews(c,'chapter5','discussionOfFindings').find(p=>p.code==='A2');
assert.equal(main(ready).supported,true);
assert.equal(main({...ready,chapter4:{objectiveFindings:ready.chapter4.objectiveFindings.replace('0 of 2','1 of 2')}}).supported,false);
assert.equal(chapterFiveReview({...ready,references:{}}).checks.length>=2,true);
assert.deepEqual(recommendationGaps('The tutor should review attendance using registers before each placement.'),[]);
assert.deepEqual(recommendationGaps('For training only: Tutor to assign students a comparison using a checklist during the next session.'),[]);
assert.ok(recommendationGaps('Tutor to student ratio by district.').includes('the action'));
assert.deepEqual(recommendationGaps('Supervisors should compare the items using a checklist in a March 2027 tutorial.'),[]);
assert.deepEqual(recommendationGaps('By the end of the term, tutors should review timing against card examples.'),[]);
assert.match(plannedMethods({chapter1:{significance:'<p>The proportions will allow the team to plan.</p>'}})[0].items[0].suggestion,/proportions would allow/);
assert.equal(recommendationGaps('Changes are needed.').length,4);
assert.ok(chapterFiveReview(ready).actions.some(t=>t.includes('distinct action')));
const mixed={...ready,chapter5:{...ready.chapter5,recommendations:'Tutor should review attendance using registers before each placement.<div>Students should compare timing with the checklist during the next tutorial.</div>'}};
assert.ok(!chapterFiveReview(mixed).actions.some(t=>t.includes('distinct action')));
const links=chapterFiveReview(ready).evidenceLinks();
assert.equal(links[0].studies.length,2);
assert.equal(links[0].action,'');
assert.match(links[0].findings[0],/0 of 2/);
assert.equal(chapterFiveReview({...ready,references:{}}).evidenceLinks()[0].studies.length,0);
assert.equal(chapterFiveReview({...ready,chapter4:{objectiveFindings:ready.chapter4.objectiveFindings.replace('0 of 2','1 of 2')}}).evidenceLinks()[0].findings.length,0);
console.log('PASS Phase 35 checked comparisons, response alignment, stale evidence and recommendation gaps');
console.log('PASS full report: objective comparisons, main measures, course, origin, evidence and draft readiness');
