import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import JSZip from 'jszip';

mkdirSync('tmp/phase13-tests',{recursive:true});
const outfile=resolve('tmp/phase13-tests/checks.mjs');
await build({stdin:{contents:['literatureNotes','resultPresentation','reportDraft','sourceReview','researchQuality','studentPlan','api','projectSectionNavigation','writingFailure']
  .map(name=>'export * from "@/lib/'+name+'"').join('\n'),resolveDir:process.cwd()},
  outfile,bundle:true,packages:'external',platform:'node',format:'esm',jsx:'automatic',
  alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const app=await import(pathToFileURL(outfile));
const check=async (label,run)=>{await run();console.log('PASS '+label);};
const title='Factors associated with absenteeism among students at Example Health Centre IV, Kampala';
const objectives=['To determine transport factors associated with absenteeism among students at Example Health Centre IV, Kampala.',
 'To identify economic factors associated with absenteeism among students at Example Health Centre IV, Kampala.'];
const project={title,type:'proposal',chapters:{
  _objectiveCount:2,
  chapter1:{specificObjectives:objectives.join('\n'),researchQuestions:'What are the transport factors?'},
  chapter2:{body:'<p>Transport was studied (Example, 2021).</p>'},
  chapter3:{studyDesign:'Cross-sectional survey',sampleSize:'Sample size of 120',samplingMethod:'We enrolled 100 students.',researchInstruments:'Transport questionnaire.'},
  _literatureNotes:[{objective:objectives[0],findings:[],gap:'',comparison:''}],
}};
const review=p=>app.researchQuality(p,app.studentPlan(p,p.type));
await check('Report results reject ambiguous counts and identify planned language',()=>{
  for(const value of ['A,-3','A,2.4','A,4%','A,','B,4','A,2,4','A,1\nBad'])assert.deepEqual(app.parseCounts(value+'\nB,9'),[]);
  assert.deepEqual(app.parseCounts('A,15\nB,9\nTotal,24'),[]);
  const data=app.resultData(app.parseCounts('A,15\nB,9\nC,0'));
  assert.deepEqual(data.map(r=>r.percentage),[62.5,37.5,0]);
  assert.deepEqual(app.plannedPhrases('We will recruit trainees. We interviewed tutors.'),['We will recruit trainees.']);
});
const original=JSON.stringify(project);
await check('Conversion uses a stable separate ID, preserves sources and starts fresh results',()=>{
  const saved={...structuredClone(project),id:'fiction',userId:'student',updatedAt:'v1',schoolId:'school'};
  Object.assign(saved.chapters,{references:{content:'Example'},_sourcesLibrary:[{id:'source'}],chapter4:{results:'old'},_sectionReviews:{old:true}});
  const before=JSON.stringify(saved);
  const report=app.draftFromSavedProposal(saved,saved,'student');
  assert.notEqual(report.id,saved.id);
  assert.equal(report.id,app.draftFromSavedProposal(saved,saved,'student').id);
  assert.equal(app.originId(report),saved.id);
  assert.equal(report.schoolId,saved.schoolId);
  for(const key of ['chapter1','chapter2','chapter3','references','_sourcesLibrary'])assert.deepEqual(report.chapters[key],saved.chapters[key]);
  for(const key of ['chapter4','chapter5','_sectionReviews','preliminaryPages'])assert.deepEqual(report.chapters[key],{});
  assert.deepEqual(report.chapters._literatureNotes,saved.chapters._literatureNotes);
  report.chapters._literatureNotes[0].gap='Report only';
  report.chapters.chapter1.specificObjectives='changed';
  assert.equal(JSON.stringify(saved),before);
  assert.throws(()=>app.draftFromSavedProposal(saved,saved,'other'));
  assert.throws(()=>app.draftFromSavedProposal(saved,{...saved,updatedAt:'v2'},'student'));
  assert.throws(()=>app.draftFromSavedProposal(report,report,'student'));
});
const result=review(project);
const has=(pattern,r=result)=>r.advice.some(a=>pattern.test(a.title));
await check('Topic identifies focus and population and flags feasibility questions',()=>{
  assert.match(result.topic.issue,/absenteeism/i);
  assert.match(result.topic.population,/students/i);
  assert(has(/study period/));assert(has(/permissions/));
  assert(review({...project,title:'General enquiry'}).advice.some(a=>a.editTitle));
});
await check('Missing questions and distinctive measurement terms link to specific objectives',()=>{
  assert.equal(result.rows.length,2);assert(has(/Question 2/));
  assert.equal(result.rows[0].missingMeasure,false);assert.equal(result.rows[1].missingMeasure,true);
  assert(has(/Analysis for objective 2/));
});
await check('Gaps and missing evidence are tied to objectives',()=>{
  assert(has(/gap explicit/));assert(has(/Literature for objective 2/));assert(has(/Develop notes for objective 1/));
  assert(has(/Check Example, 2021/));
});
await check('Review detects stale notes and preserves manuscript content',()=>{
  const changed=structuredClone(project);
  changed.chapters.chapter1.specificObjectives=objectives[1];
  assert(has(/Reconnect earlier notes/,review(changed)));assert.equal(JSON.stringify(project),original);
});
await check('Renamed objective merges locations, comparisons and gaps without changing the original notes',()=>{
  const sources=[{id:'a',title:'First'},{id:'b',title:'Second'}];
  const groups=sources.map((source,i)=>({objective:objectives[i],findings:[{sourceId:source.id,location:'p. '+i,finding:source.title}],comparison:'compare '+i,gap:'gap '+i}));
  const before=structuredClone(groups);
  const merged=app.storeGroup(groups,objectives[0],{...groups[0],objective:objectives[1]});
  assert.deepEqual(groups,before);
  assert.equal(merged.length,1);
  assert.deepEqual(merged[0].findings,[...groups[1].findings,...groups[0].findings]);
  assert.equal(merged[0].comparison,'compare 1\n\ncompare 0');
  assert.equal(merged[0].gap,'gap 1\n\ngap 0');
  assert.equal(app.noteStatus(merged[0],sources),'Comparison and gap noted');
  assert.equal(app.noteStatus(merged[0],sources.slice(1)),'Check incomplete findings');
  assert.equal(app.noteStatus({...merged[0],gap:' '},sources),'Describe the gap');
  assert.equal(app.noteStatus(undefined,sources),'No notes yet');
});
await check('Manuscript wording and missing notes remain independent',()=>{
  const p=structuredClone(project);
  p.chapters._literatureNotes=[];
  assert.equal(review(p).rows[0].coverage,'Wording found');
  assert.equal(review(p).rows[0].studies,0);
  assert(!has(/Develop notes/,review(p)));
});
await check('Census, qualitative and invitation planning remain distinct',()=>{
  assert.equal(app.invitationCount(385,'10'),428);
  assert.equal(app.invitationCount(90,'10'),100);
  for(const rate of ['100','-1','abc','']) assert.equal(app.invitationCount(100,rate),null);
  const p=structuredClone(project);
  p.chapters.chapter3.sampleSize='Census of all eligible trainees';
  assert.equal(review(p).samplingRoute,'Census');
  assert(has(/census coverage/,review(p)));
  p.chapters.chapter3.sampleSize='Qualitative interviews';
  assert(has(/stopping criteria/,review(p)));
});
await check('Results, discussion and conclusion compare objective-specific counts without importing comparison studies',()=>{
  const p=structuredClone(project);p.type='report';
  const item={number:'Table 4.1',objectiveKey:'objective1',total:24,rows:[{label:'Yes',frequency:15},{label:'No',frequency:9}]};
  p.chapters._tableFigureRegister=[item];
  p.chapters.chapter4={objectiveFindings:'Objective 1: Transport was reported.'};
  p.chapters.chapter5={conclusions:'Objective 1: Transport was reported by 62.5%.',discussionOfFindings:'Objective 1: Our study found 62.5%. Kato (2021) found 90%.',recommendations:'Objective 1: Review transport.'};
  const trace=()=>review(p).advice.find(a=>a.title==='Trace objective 1');
  assert(!trace());
  item.objectiveKey='objective2';
  assert.equal(trace().target.component,'conclusions');
  item.objectiveKey='objective1';
  p.chapters.chapter5.discussionOfFindings='Objective 1: We found 45%.';
  assert.equal(trace().target.component,'discussionOfFindings');
  item.total=25;
  assert(has(/Table 4.1 presentation/,review(p)));
  const plan=app.studentPlan(p,'report');
  const checklist=app.reviewChecklist(review(p).advice,plan);
  assert.match(checklist,/Unreviewed sections/);
  assert.doesNotMatch(checklist,/We found|Example Health Centre|Kato/);
});
await check('Report exports use a reader-facing heading and exclude private planning notes',async()=>{
  const file=await app.buildTemplateDocx('report',{title,chapters:{chapter4:{objectiveFindings:'Attendance was 62.5%.'},_literatureNotes:[{gap:'PrivateGap'}]}});
  const xml=await (await JSZip.loadAsync(await file.arrayBuffer())).file('word/document.xml').async('string');
  assert.match(xml,/4\.2 Findings by research objective/);
  assert.doesNotMatch(xml,/4\.x|PrivateGap/i);
});
await check('Sample calculations round up and reject malformed percentages',()=>{
  assert.equal(app.sampleArithmetic('50','5','95').n,385);
  assert.equal(app.sampleArithmetic('50','4','95').n,601);
  assert.equal(app.sampleArithmetic('1','5','95').sparse,true);
  for(const invalid of ['0','100','-3','', 'NaN','1e-9'])assert.equal(app.sampleArithmetic('50',invalid,'95'),null);
  assert.equal(app.sampleArithmetic('50','5','80'),null);
});
await check('Only explicit and unambiguous participant counts are compared',()=>{
  assert.equal(app.statedCount('From 2021, 50% were contacted.'),undefined);
  assert.equal(app.statedCount('N=800, n=120'),120);
  assert.equal(app.statedCount('n=25.5'),undefined);
  assert.equal(app.statedCount('n=40, n=55'),undefined);
  assert.equal(app.statedCount('Sample size of 1,200.'),1200);
  assert(has(/different participant counts/));
});
await check('Qualitative design is not required to supply a proportion formula',()=>{
  const p=structuredClone(project);p.chapters.chapter3={studyDesign:'Qualitative study', sampleSize:'Recruit until saturation.'};
  assert(!has(/how the sample was determined/,review(p)));
});
await check('Explicit causal limits do not hide a separate causal claim',()=>{
  const p=structuredClone(project);p.type='report';
  for(const limit of ['This does not establish causation.', 'We cannot infer a causal effect.', 'Correlation does not imply causation.']){
    p.chapters.chapter5={conclusions:limit};
    assert(!has(/cause and effect/,review(p)));
    p.chapters.chapter5.conclusions+=' Transport caused absenteeism.';
    assert(has(/cause and effect/,review(p)));
  }
});
await check('Three objectives and four questions flag the extra question without deleting it',()=>{
  const p=structuredClone(project);
  p.chapters._objectiveCount=3;
  p.chapters.chapter1.specificObjectives+='\nTo identify timetable barriers.';
  p.chapters.chapter1.researchQuestions='What transport barriers exist?\nWhat economic barriers exist?\nWhat timetable barriers exist?\nWhat else?';
  const before=JSON.stringify(p);
  assert(review(p).advice.some(a=>a.title==='Question 4' && a.priority==='Fix'));
  assert.equal(JSON.stringify(p),before);
});
await check('Report conclusions with unmatched percentages direct students back to their evidence',()=>{
  const p=structuredClone(project);p.type='report';
  p.chapters.chapter4={objectiveFindings:'Objective 1: Transport was reported by 32%.'};
  p.chapters.chapter5={conclusions:'Objective 1: Transport was reported by 55%.'};
  const findings=review(p);
  assert(findings.advice.some(a=>a.reason.includes('55%') && a.target.component==='conclusions'));
  assert(!result.advice.some(a=>a.target.section==='chapter5'));
});
await check('All feedback links navigate to legal proposal and report destinations',()=>{
  for(const type of ['proposal','report'])for(const item of review({...project,type}).advice){
    const {section,component}=item.target;
    assert.deepEqual(app.projectWritingTarget(type,'?'+new URLSearchParams({section,component})),{section,component});
  }
});
const doi='10.1234/example.2021';
const work={DOI:doi,title:['Sample publication for testing'],author:[{family:'Example',given:'Jane'}],published:{'date-parts':[[2021]]},publisher:'Example Press'};
const req=app.lookupRequest('https://doi.org/'+doi);
const record=app.sourceCandidate(work,req);
await check('DOI records require exact identifiers and usable metadata',()=>{
  assert.equal(record.doi,doi);
  assert.equal(app.sourceCandidate({...work,DOI:'10.1234/another'},req),null);
  assert.equal(app.sourceCandidate({...work,author:[]},req),null);
  assert.equal(app.sourceCandidate({...work,published:null},req),null);
  assert.throws(()=>app.lookupRequest('https://example.invalid/article'));
  assert.throws(()=>app.lookupRequest('student@example.invalid'));
});
await check('Weak title matches and guessed website details are rejected',()=>{
  assert.equal(app.sourceCandidate(work,app.lookupRequest('Sample publication for testing in another location')),null);
  assert(app.sourceCandidate(work,app.lookupRequest('Sample publication for testing.')));
  assert.throws(()=>app.lookupRequest('www.example.invalid'));
  assert.equal(app.doiIn('https://doi.org/10.1000/a(b).'),'10.1000/a(b)');
});
await check('APA personal names preserve two authors and abbreviate three or more',()=>{
  assert.equal(app.citationByline('Kato, J., & Auma, P. '),'Kato & Auma');
  assert.equal(app.citationByline('Kato, J. K., Auma, P., & Okello, V.'),'Kato et al.');
  assert.equal(app.citationByline('World Health Organization'),'');
});
await check('Reference intelligence separates repeated identifiers, ambiguous years and missing uses',()=>{
  const refs=[record.reference,record.reference.replace('Sample','Another').replace(doi,'10.1234/other'),
    'Musa, J. (2020). Third publication. '+doi,'Kato, B. (2022a). Regional comparison.','Kato, B. (2022b). District comparison.'];
  const steps=['(Example, 2021; Kato, 2022a)','Example (2021)','(Musa, 2020)'].map((text,i)=>({section:i===2?'references':'chapter1',component:String(i),text}));
  const rows=app.referenceMap(refs.map((reference,id)=>({id,reference})),steps);
  assert.equal(rows[0].uses.length,2);
  assert(rows[0].ambiguous && rows[1].ambiguous);
  assert.match(rows[0].warnings[0],/Repeated DOI/);
  assert.match(rows[1].warnings[0],/Same first author/);
  assert.equal(rows[2].uses.length,0);
  assert.equal(rows[3].uses.length,1);
  assert(!rows[3].ambiguous);
  assert.equal(rows[4].uses.length,0);
  assert.deepEqual(rows.map(row=>row.item.reference),refs);
});
await check('A longer title is not an exact publication match',()=>{
  assert.deepEqual(app.compareRecord(record.reference.replace('for testing','for testing at a different site'),record),['title']);
});
await check('Citation comparison reports differing metadata without changing the entry',()=>{
  assert.deepEqual(app.compareRecord(record.reference,record),[]);
  assert.deepEqual(app.compareRecord('Another, B. (2023). Some other title. '+doi,record),['title','year','first author']);
});
await check('Unavailable Crossref does not invent a match or retry',async()=>{
  const saved=globalThis.fetch;
  let calls=0;
  try {
    globalThis.fetch=async()=>{calls++;return new Response(null,{status:503});};
    await assert.rejects(app.lookupSource(doi,new AbortController().signal),/Crossref could not/);
    assert.equal(calls,1);
  } finally {globalThis.fetch=saved;}
});
await check('Only the public identifier goes to the lookup service',async()=>{
  const saved=globalThis.fetch;
  try {
    globalThis.fetch=async (url,options)=>{
      assert.equal(url,'https://api.crossref.org/works/'+encodeURIComponent(doi));
      assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
      return Response.json({message:work});
    };
    assert.equal((await app.lookupSource(doi,new AbortController().signal))[0].doi,doi);
  }finally{globalThis.fetch=saved;}
});
await check('Generated additions require known sources and original drafts are preserved',()=>{
  assert.throws(()=>app.checkDraftSources('','(Invented, 2020)',record.reference,[]),/Draft withheld/);
  assert.throws(()=>app.checkDraftSources('','https://doi.org/10.5555/new','',[]),/DOI/);
  assert.throws(()=>app.checkDraftSources('','(Example, 2021)','Example. (2021). [[details needed]]',[]),/Draft withheld/);
  app.checkDraftSources('','(Example, 2021)',record.reference,[]);
  app.checkDraftSources('(Example, 2021)','(Example, 2021)','',[]);
  assert.equal(app.writingFailure(new Error('Draft withheld. Check the source.')).retryable,false);
});
await check('Mixed bibliography and repeated DOIs remain visible after eight entries',()=>{
  const entries=Array.from({length:10},(_,i)=>'<p>Author'+i+'. (2021). Title for source '+i+'.</p>').join('');
  const html=entries+'<p>'+record.reference+'</p>';
  const managed=[{id:'existing',reference:record.reference}];
  assert.equal(app.bibliographyRows(html,managed).length,11);
  assert.equal(app.bibliographyRows(html,managed,'example')[0].id,'existing');
  assert(app.referenceRisks(html+'<p>'+record.reference+'</p>').some(v=>v.includes('more than one')));
});
await check('Real DOCX output excludes note-only and out-of-scope citations',async()=>{
  const p={title,chapters:{chapter1:{background:'<p>Sample (Outside, 2020).</p>'},chapter2:{body:'<p>Paper (Example, 2021).</p>'},
    _studyContext:{rationale:'Notes (Hidden, 2024).'},_sectionReviews:{old:'(History, 2020)'},references:{content:''}}};
  const file=await app.buildTemplateDocx('proposal',p,{chapterKey:'chapter2',sectionIds:['body']});
  const xml=await (await JSZip.loadAsync(await file.arrayBuffer())).file('word/document.xml').async('string');
  assert.match(xml,/Missing reference for Example, 2021/);
  assert.doesNotMatch(xml,/Hidden|Outside|History/);
  assert.match(xml,/w:widowControl/);
});
await check('Whole DOCX preserves styled references, flags missing ones and excludes private notes',async()=>{
  const p={title,chapters:{chapter2:{body:'<p>Read (Example, 2021; Another, 2022).</p>'},_studyContext:{notes:'(PrivateNotes, 2024)'},
    references:{content:'<p>Example, J. (2021). <em>Sample publication for testing</em>. Example Press.</p>'}}};
  p.chapters._literatureNotes=[{objective:objectives[0],gap:'PrivateNotes gap',comparison:'PrivateNotes comparison',findings:[]}];
  const file=await app.buildTemplateDocx('proposal',p);
  const xml=await (await JSZip.loadAsync(await file.arrayBuffer())).file('word/document.xml').async('string');
  assert.match(xml,/Missing reference for Another, 2022/);
  assert.doesNotMatch(xml,/PrivateNotes|Missing reference for Example/);
  assert.match(xml,/w:hanging="720"/);
});
