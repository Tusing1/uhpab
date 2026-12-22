// Phase 40. Fixed review examples, never submitted as model generations.
// Test only. No account, network calls, student projects or provider credits.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import JSZip from 'jszip';
import {DOMParser} from '@xmldom/xmldom';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const out=resolve('tmp/phase40');
mkdirSync(out,{recursive:true});
const outfile=resolve(out,'academic.mjs');
await build({
  stdin:{resolveDir:process.cwd(),contents:[
    "export {assistedChapterDraft} from '@/lib/assistedChapterDraft';",
    "export {exampleWorkspace,exampleManuscript} from './scripts/phase40-fixture';",
    "export {mergeActiveWriting} from '@/lib/projectWritingFlow';",
    "export {buildTemplateDocx} from '@/lib/api';",
    "export {dataset,summarise} from '@/lib/studyData';",
    "export {fitsOpeningPage} from '@/lib/manuscriptPdfRuntime';",
    "export {findingIssue} from '@/lib/findingCheck';",
    "export {proposalBatches,reviewBatch,withReviewProgress} from '@/lib/proposalBatches';",
    "export {planEvidenceRepair,repairAllowance,repairPreview,contextualStudy,synthesisPlan} from '@/lib/evidenceRepair';",
    "export {backgroundEvidence,timingRate} from '@/lib/apaEvidence';",
    "export {questionFocus,questionsFromSpecificObjectives} from '@/lib/researchFormulation';",
    "export {citationAudit} from '@/lib/studentPlan';",
    "export {majorityLabel,reasoningIssue,withoutProtocolBounds} from '@/lib/reportReasoning';",
    "export {withoutSourceBounds,causalClaim} from '@/lib/reportReasoning';",
    "export * from '@/lib/manuscriptReadiness';",
    "export * from '@/lib/manuscriptPrecision';",
    "export {checkedDraftTables} from '@/lib/proposalNotes';",
    "export {plannedMethods} from '@/lib/reportTransition';",
    "export {recommendationGaps} from '@/lib/chapterFiveReview';",
    "export * from '@/lib/practicePlans';",
    "export * from '@/lib/practiceManuscript';",
    "export {synthesisIssues,unsupportedReach,problemProse} from '@/lib/evidenceParagraphs';",
    "export {lifetimeConflict} from '@/lib/reportReasoning';",
    "export {instrumentChecks} from '@/lib/draftQuality';",
    "export {currentAnalysis} from '@/lib/responseAnalysis';",
  ].join('\n')},
  bundle:true,platform:'node',format:'esm',packages:'external',alias:{'@':resolve('src')},
  define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'},outfile
});
const app=await import(pathToFileURL(outfile));
const lifetime='Have you ever undergone cervical cancer screening?';
assert.equal(app.lifetimeConflict(lifetime,'The records do not distinguish never-screened from unscreened within the defined period.'),true);
assert.equal(app.lifetimeConflict(lifetime,'Screening offered elsewhere that the item did not capture.'),true);
assert.equal(app.lifetimeConflict(lifetime,'A self-report cannot establish when the last screening took place.'),false);
assert.equal(app.lifetimeConflict('Did you attend screening last month?','The item is limited to screening during March.'),false);
for(const topic of app.practicePlans){
  const c=app.practiceBase(topic);
  const manuscript=structuredClone(c);
  manuscript.chapter1.statementOfProblem='<p>Consequences and the local gap. The estimate is unknown, so the precise local gap cannot yet be stated.</p>';
  manuscript.chapter5={discussionOfFindings:'<p>The EVER screening item measures reported history.</p>',recommendations:'<p>For training only: A tutor should check responses during the next clinical placement.</p>'};
  const beforeProof=JSON.stringify(manuscript);
  const proof=app.practiceCopy(topic,manuscript,'report',[]);
  assert.equal(proof.project.chapters.chapter1.statementOfProblem,'<p>The estimate is unknown.</p>');
  assert.match(proof.project.chapters.chapter5.recommendations,/A1 frequency table/);
  assert.ok(proof.issues.some(s=>s.includes('classroom review task')));
  assert.ok(!proof.issues.some(s=>s.includes('expansion of EVER')));
  assert.equal(JSON.stringify(manuscript),beforeProof);
  assert.deepEqual(app.synthesisIssues('Across different populations, the surveys vary. No reviewed evidence establishes what proportion have ever been screened.'),[]);
  assert.deepEqual(app.instrumentChecks(c.appendices.tools,topic.notes),[]);
  assert.equal(app.instrumentItems(c).length,3);
  const sectioned={...c,chapter3:{researchInstruments:'<p>Section A has one question. Section B has two questions: A1 and B1.</p>'}};
  assert.equal(app.instrumentDiscrepancy(sectioned),undefined);
  assert.equal(app.instrumentCountPreview(sectioned),undefined);
  sectioned.chapter3.researchInstruments+='<p>The instrument consists of five questions.</p>';
  assert.match(app.instrumentCountPreview(sectioned),/Section A has one question.*consists of 3 coded questions/);
  const {report}=app.practiceFindings(c,topic);
  assert.deepEqual(app.currentAnalysis(report).map(f=>[f.valid,f.missing,f.rows[0].frequency]),[[29,1,topic.yes[0]],[30,0,topic.yes[1]]]);
  assert.equal(c.chapter4,undefined);
  const preview=app.practiceCopy(topic,c,'proposal',[]);
  const long=app.practiceCopy(topic,{...c,chapter3:{studyDesign:'<p>'+'Long description. '.repeat(40)+'</p>'}},'proposal',[]);
  assert.ok(long.issues.some(message=>message.startsWith('Study design is 80 words')));
  assert.equal(long.lengths.find(row=>row.label==='Study design').words,80);
  assert.ok(c.appendices.tools.includes(topic.boundary));
  assert.match(preview.project.chapters.appendices.budget,/73,100/);
  assert.match(preview.project.chapters.preliminaryPages.acronyms,/Ugandan shilling/);
  assert.match(preview.project.chapters.preliminaryPages.declaration,/Not for submission/);
  assert.equal(c.appendices.budget,undefined);
  await assert.rejects(app.practise(topic,[],8,()=>assert.fail(),()=>assert.fail()),/Fewer than 20/);
}
const instrumentRows=questions=>'<table>'+questions.map((q,i)=>'<tr><td>A'+i+'</td><td>'+q+'</td><td>Tick one</td></tr>').join('')+'</table>';
assert.match(app.instrumentChecks(instrumentRows(['How old are you?','Age band']),'').join(),/age is requested twice/);
assert.deepEqual(app.instrumentChecks(instrumentRows(['How old are you?','Age at first visit?']),' '),[]);
assert.deepEqual(app.instrumentChecks(instrumentRows(['Have you ever attended?'])+'<h3><strong>Analyst key</strong></h3>'+instrumentRows(['Have you ever attended?']),' '),[]);
assert.ok(app.synthesisIssues('The topic is important.').length===3);
assert.deepEqual(app.synthesisIssues('Both studies report difficulties, but the surveys differ in timing. Whether these constraints apply here remains unclear.'),[]);
console.log('PASS 40.5: questionnaire boundaries, synthesis and simulated denominators');
const {findingIssue}=app;
const questionnaire='<table><tr><th>Item</th><th>Question</th><th>Answer choices</th></tr><tr><td>E2</td><td>March 2027</td></tr></table>';
assert.match(app.checkedDraftTables(questionnaire,'during March 2027',true),/March 2027<\/td><td>No response required/);
assert.throws(()=>app.checkedDraftTables(questionnaire,'during March 2027',false));
assert.throws(()=>app.checkedDraftTables(questionnaire,'',true));
assert.throws(()=>app.checkedDraftTables(questionnaire.replace('March 2027','Attend?'),'Attend?',true));
const styles=['normal','bold','italics','bolditalics'];
const fonts=paths=>Object.fromEntries(paths.map((file,i)=>[styles[i],new Uint8Array(readFileSync(file))]));
const tinos=['400Regular','700Bold','400Regular_Italic','700Bold_Italic'].map(s=>
  resolve('node_modules/@expo-google-fonts/tinos',s,'Tinos_'+s+'.ttf'));
const times=['times','timesbd','timesi','timesbi'].map(s=>resolve(process.env.TIMES_DIR||'C:/Windows/Fonts',s+'.ttf'));
const families=[['Tinos',fonts(tinos)]];
if(times.every(path=>existsSync(path))) families.push(['Times New Roman',fonts(times)]);
else console.log('Times New Roman unavailable. Only the bundled Tinos layout will be checked.');
const paragraph=text=>({runs:[{text}],spaceAfter:6,single:false,alignment:'justify'});
const examples=JSON.parse(readFileSync('scripts/phase40-cases.json','utf8'));
assert.equal(examples.length,3);

for(const example of examples){
  const {key,pmid,doi,citation,opening,rate}=example;
  const workspace=app.exampleWorkspace(example);
  const before=JSON.stringify(workspace);
  const noNetwork=async()=>{throw Error('Unexpected network request in offline checks')};
  const run=answer=>app.assistedChapterDraft(workspace,'introduction','draft',{
    search:noNetwork,research:noNetwork,
    generate:async prompt=>{
      assert.match(prompt,/UHPAB p\. 40/);
      assert.match(prompt,/half a page/i);
      assert.ok(prompt.includes(citation),key+' source missing in prompt');
      return '<p>'+answer+'</p>';
    }
  });
  const draft=await run(opening);
  assert.equal(draft.cited.length,1);
  assert.equal(draft.cited[0].pmid,pmid);
  for(const swap of example.bad){
    await assert.rejects(run(opening.replace(rate,swap)),/figur|finding|measure/i);
  }
  await assert.rejects(run(opening.replace(citation,'[citation needed]')),/unsupported|citation|evidence/i);
  assert.equal(JSON.stringify(workspace),before,'A rejected draft changed saved work');
  const accepted=app.exampleManuscript(draft);
  const saved=app.mergeActiveWriting(accepted,'proposal','chapter2','introduction',draft.text,false);
  const doc=await app.buildTemplateDocx('proposal',saved);
  const bytes=new Uint8Array(await doc.arrayBuffer());
  const zip=await JSZip.loadAsync(bytes);
  const xml=await zip.file('word/document.xml').async('string');
  const plain=xml.replace(/<[^>]+>/g,'').replaceAll('&amp;','&');
  assert.ok(plain.includes(citation)&&plain.includes(rate),key+' citation or result missing in DOCX');
  assert.equal(plain.split(doi).length-1,1,key+' should export one reference after two saves');
  const paragraphs = Array.from(new DOMParser().parseFromString(xml,'application/xml').getElementsByTagName('w:p'));
  const readable = node => (node.textContent||'').replace(/\s+/g,' ').trim();
  const body = paragraphs.map(readable);
  const at = body.findIndex(text=>text.includes(citation) && text.includes(rate));
  const refs = body.findIndex(text=>text==='REFERENCES');
  const entry = body.findIndex(text=>text.includes(doi));
  assert.ok(at>=0 && refs>at && entry>refs,key+' needs one cited finding before the reference list');
  assert.ok(body[entry].includes(example.reference) && body[entry].includes('https://doi.org/'+doi),
    key+' incomplete author list, title, journal details or DOI in the Word reference');
  assert.doesNotMatch(plain,/citation needed|verify local statistic|Missing reference for/i);
  writeFileSync(resolve(out,key+'-review-only.docx'),bytes);

  for(const [name,family] of families){
    assert.equal(await app.fitsOpeningPage([paragraph(opening)],family),true,key+' overflow in '+name);
    assert.equal(await app.fitsOpeningPage([paragraph((opening+' ').repeat(12))],family),false,name+' failed to flag overflow');
  }
  // Synthetic aggregates only. Keep each subgroup denominator separate.
  for(const [yes,total,expected] of example.groups){
    const data=app.dataset([['Q1'],...Array.from({length:total},(_,i)=>[i<yes?'Yes':'No'])]);
    const result=app.summarise(data,0,false,'',['Yes','No']);
    assert.equal(result.valid,total);
    assert.equal(result.rows[0].frequency,yes);
    assert.equal(result.rows[0].percentage,expected);
  }
  console.log('PASS',key,'| 2.0 | DOCX reference | half-page layout | subgroup counts');
}

const groupChanges=[
  ['Among male respondents, 35% had undergone screening.', 'Among female respondents, 35% had undergone screening.'],
  ['Among urban mothers, 23.5% completed eight contacts.', 'Among rural mothers, 23.5% completed eight contacts.'],
  ['In Western Uganda, 23.5% completed eight contacts.', 'In Eastern Uganda, 23.5% completed eight contacts.'],
];
for (const [claim,note] of groupChanges) {
  assert.match(findingIssue(claim,note),/group or region/);
  assert.match(findingIssue(note,claim),/group or region/);
  assert.equal(findingIssue(note,note),'');
}
assert.equal(findingIssue('35% of women had undergone screening.',groupChanges[0][1]),'');
assert.equal(findingIssue('In north-eastern Uganda, 23.5% completed eight contacts.', 'In northeastern Uganda, 23.5% completed eight contacts.'),'');
assert.ok(findingIssue('In Eastern Uganda, 23.5% completed eight contacts.', 'In north-eastern Uganda, 23.5% completed eight contacts.'));
const extra=[
  ['35% of all respondents were screened.', 'Among female respondents, 35% were screened.'],
  ['53.8% of nurses washed their hands.', 'Hands were cleaned on 53.8% of opportunities.'],
  ['35% of opportunities were missed.', '35% of nurses were absent.'],
  ['Women had never undergone cervical cancer screening.', 'Women had undergone cervical cancer screening.'],
  ['Women had undergone cervical cancer screening.', 'Women had never undergone cervical cancer screening.'],
  ['93.7% had undergone screening.', '35% had undergone screening and 93.7% were willing to attend.']
];
for(const [claim,note] of extra) assert.ok(findingIssue(claim,note),claim);
assert.equal(findingIssue('Among female respondents, 35% were screened.',extra[0][1]),'');
assert.equal(findingIssue('35% had undergone screening.',extra[5][1]),'');
console.log('PASS group, unit and meaning checks. Layout fonts:',families.map(([s])=>s).join(', '));

const goals=['To determine the proportion of nurses reporting barriers in March 2027.',
  'To determine the proportion of nurses reporting handwashing in March 2027.'];
const [question]=app.questionsFromSpecificObjectives(goals);
assert.match(question,/^What is the proportion/);
assert.equal(app.questionFocus(question),app.questionFocus('What proportion of nurses report barriers in March 2027?'));
for(const variant of ['women reporting barriers','nurses reporting no barriers','nurses reporting attendance']){
  assert.notEqual(app.questionFocus(question),app.questionFocus(question.replace('nurses reporting barriers',variant)));
}
const [first,second]=examples;
const refs=first.reference+'\n'+second.reference;
assert.equal(app.citationAudit(first.citation+' '+first.citation,refs).matchedCount,1);
assert.equal(app.citationAudit(first.citation,refs+'\n'+first.reference).matchedCount,0);
assert.equal(app.withoutProtocolBounds('by 12 completed weeks','by 12 completed weeks.'),'by ');
assert.match(app.withoutProtocolBounds('by 12 completed weeks','by 112 completed weeks'),/12/);
assert.match(app.withoutProtocolBounds('by 12%','12 completed weeks'),/12%/);
const lead=app.majorityLabel(29,[{frequency:17,label:'Yes'},{frequency:12,label:'No'}]);
assert.equal(app.reasoningIssue('Over half answered Yes without assuming cause.',lead,false),'');
assert.ok(app.reasoningIssue('Over half answered No.',lead,false));
assert.ok(app.reasoningIssue('Without assuming cause, this causes delays.',lead,true));
const comparisonSource='Most women were aware of screening, while high knowledge about screening was reported by just over half (Example, 2025).';
const citedClaim='The cited study reported awareness of screening, while high knowledge was reported by just over half.';
assert.equal(app.reasoningIssue(citedClaim,lead,true,comparisonSource),'');
for(const changed of [citedClaim.replace('high','low'),citedClaim.replace('screening','attendance'),
  citedClaim.replace('just over','more than'),citedClaim+' Over half answered No.',citedClaim+' This causes delays.']){
  assert.ok(app.reasoningIssue(changed,lead,true,comparisonSource));
}
assert.ok(app.reasoningIssue(citedClaim,lead,false,comparisonSource));
const instrument='The cited study measured awareness that smoking causes illness among adults.';
const matched='The survey measured awareness that smoking causes illness in a workplace.';
assert.equal(app.reasoningIssue(instrument,lead,true,matched),'');
assert.ok(app.reasoningIssue(instrument,lead,false,matched));
assert.ok(app.reasoningIssue(instrument,lead,true,'Another finding.'));
assert.ok(app.reasoningIssue(instrument+' This causes missed care.',lead,true,matched));
const sources=examples.map(e=>app.exampleWorkspace(e).sources[0]);
const theme=app.proposalBatches(1,first.title,'Study plan',goals.join('\n'),sources);
assert.equal(theme.length,2);
assert.equal(new Set(theme.flatMap(t=>t.papers)).size,sources.length);
const batch=app.proposalBatches(0,first.title,'Study plan',goals.join('\n'),sources)[0];
const raw=JSON.stringify({introduction:'This chapter introduces the proposal.',background:[{source:1,finding:'Hand hygiene compliance reached 999%.'}]});
const result=app.reviewBatch(batch,raw,'',first.title,'');
assert.deepEqual(result.items.map(i=>i.id),['introduction']);
assert.ok(result.problems.length);
assert.throws(()=>app.reviewBatch(batch,'{"background":','',first.title,''));
const repair=app.planEvidenceRepair(batch,raw);
assert.equal(repair.count,1);
assert.throws(()=>repair.merge('[]'));
const modified=JSON.parse(repair.merge(JSON.stringify([{index:0,source:2,lead:'',finding:'Hand hygiene compliance increased in the hospitals.',analysis:''}])));
assert.equal(modified.background[0].source,1);
assert.equal(modified.background[0].finding,'Hand hygiene compliance reached 999%.');
assert.deepEqual([0,4,5,6,100,NaN].map(n=>app.repairAllowance(n,4)),[0,0,1,2,2,0]);
const skippedBatch={...theme.at(-1),title:'Health practices',papers:[sources[0],sources[2],{...sources[2],id:'duplicate'}]};
assert.equal(app.contextualStudy('Hand hygiene among nurses',sources[2]),true);
assert.equal(app.contextualStudy('Hand hygiene among nurses',{...sources[0],title:'Handwashing among mothers'}),true);
assert.equal(app.contextualStudy('Hand hygiene among nurses',{...sources[0],title:'Handwashing among nurses'}),false);
assert.equal(app.contextualStudy('Timing of antenatal care attendance',{...sources[1],title:'Vaccine uptake among antenatal care attendees'}),true);
assert.equal(app.timingRate('Of antenatal attendees, 76.6% delivered in a health facility.'),false);
assert.equal(app.timingRate('The odds of attending antenatal care early were lower (95% CI: 0.2 to 0.6).'),false);
assert.equal(app.timingRate('Of mothers, 41% attended their initial ANC visit within the first trimester.'),true);
const timing={...sources[1],notes:'Of mothers, 41% attended their initial ANC visit within the first trimester.'};
const ageNote='A study among urban refugee adolescent mothers aged 10-19 years. Only 11.5% attended the recommended visits. In the first trimester, 41% attended their initial ANC visit.';
assert.ok(findingIssue('Awareness of past screening was limited.','Awareness of past screening matters.ResultsFew knew about risk factors.'));
assert.equal(findingIssue('Awareness of past screening was limited.','A survey.Results: Awareness of past screening was low.'),'');
const ageFinding='Among urban refugee adolescent mothers aged 10 to 19 years, 41% attended the initial ANC visit within the first trimester.';
assert.equal(findingIssue(ageFinding,ageNote),'');
for(const changed of ['10 to 18','11.5%','rural','nurses']){
  assert.ok(findingIssue(ageFinding.replace(changed==='rural'?'urban':changed==='nurses'?'mothers':changed.includes('%')?'41%':'10 to 19',changed),ageNote));
}
assert.ok(findingIssue(ageFinding,ageNote+' A second sample was aged 20-24 years.'));
const visitDraft=JSON.stringify({statementOfProblem:[{source:1,finding:'Mothers attended the recommended ANC visits.'}]});
const visitPlan=app.planEvidenceRepair({...batch,title:'Timing of antenatal attendance',papers:[timing]},visitDraft);
assert.equal(visitPlan.merge(JSON.stringify([{index:0,finding:'Mothers attended the recommended ANC visits.'}])),visitDraft);
const candidates=[...sources,...sources,timing];
assert.equal(app.backgroundEvidence('Timing of antenatal care attendance',candidates)[0],timing);
assert.equal(app.backgroundEvidence('Hand hygiene',candidates)[0],sources[0]);
assert.equal(candidates[0],sources[0]);
const originalRow={source:1,finding:'Observed hand hygiene compliance increased in the hospitals.'};
const labelled={...originalRow,lead:'The actual situation and its magnitude.',analysis:'Consequences and the local gap. The site estimate is unknown.'};
assert.deepEqual(app.problemProse(labelled),{...originalRow,lead:'',analysis:'The site estimate is unknown.'});
assert.equal(labelled.lead,'The actual situation and its magnitude.');
const sentenceLead='Expected practice and its relevance remain unclear.';
assert.equal(app.problemProse({lead:sentenceLead}).lead,sentenceLead);
assert.ok(app.unsupportedReach('This national multi-site finding describes all women.','Three sites in Kampala and Mbarara, Uganda.'));
assert.ok(app.unsupportedReach('A national survey showed a gap.','The study was not nationally representative.'));
assert.ok(!app.unsupportedReach('These findings do not establish a national rate.','Three sites in Kampala and Mbarara.'));
assert.ok(!app.unsupportedReach('A national survey described the sample.','Nationally representative survey.'));
assert.ok(app.planEvidenceRepair(batch,JSON.stringify({background:[{...originalRow,analysis:'This national estimate applies throughout Uganda.'}]})));
for(const [section,id,low,high] of [['chapter1','statementOfProblem',120,180],['chapter2','body',1550,1850]]){
  for(const n of [low-1,low,high,high+1])assert.equal(Boolean(app.precisionNotice(section,id,n)),n<low||n>high);
}
const reasoning='The local survey may clarify how nurses describe their practice. ';
const planRow={source:0,finding:''};
const problemDraft=JSON.stringify({fields:{statementOfProblem:[planRow,originalRow,planRow].map(r=>({...r,analysis:reasoning.repeat(8)})),background:[originalRow]}});
const lengthPlan=app.precisionPlan(batch,problemDraft);
assert.ok(lengthPlan.before>180);
const edits=[0,1,2].map(index=>({index,lead:'',analysis:reasoning.repeat(4)}));
const newProblem=lengthPlan.merge(JSON.stringify(edits));
const dated=JSON.parse(problemDraft);
dated.fields.statementOfProblem[0].analysis='The survey is planned for March 2027. '+reasoning.repeat(3);
const lockedPlan=app.precisionPlan(batch,JSON.stringify(dated));
const lockedResult=JSON.parse(lockedPlan.merge(JSON.stringify(edits))).fields;
assert.deepEqual(lockedResult.statementOfProblem[0],dated.fields.statementOfProblem[0]);
assert.equal(lockedResult.statementOfProblem[1].analysis,edits[1].analysis.trim());
assert.notEqual(newProblem,problemDraft);
const kept=JSON.parse(newProblem).fields;
assert.deepEqual(kept.background,[originalRow]);
assert.equal(kept.statementOfProblem[1].finding,originalRow.finding);
assert.equal(app.precisionPlan(batch,newProblem),undefined);
const hedge=lengthPlan.merge(JSON.stringify([{...edits[0],analysis:reasoning.replace('may','will')},...edits.slice(1)]));
assert.equal(JSON.parse(hedge).fields.statementOfProblem[0].analysis,reasoning.repeat(8));
for(const change of [{index:1},{source:2},{finding:'Different result.'},{analysis:reasoning+' 75%.'},{analysis:reasoning.repeat(18)}]){
  assert.equal(lengthPlan.merge(JSON.stringify([{...edits[0],...change},...edits.slice(1)])),problemDraft);
}
for(const total of [2,3]){
  const n=Math.ceil(20/total);
  const body={heading:'Practice',paragraphs:Array.from({length:n},(_,i)=>({...originalRow,source:i+1})),synthesis:'The measurements differ across studies.'};
  const papers=Array.from({length:n},(_,i)=>({...sources[0],citationText:'(Sample'+String.fromCharCode(97+i)+', 2024)',apaReference:'Sample'+String.fromCharCode(97+i)+', P. (2024). Study of practice.'}));
  const rawBody=JSON.stringify({body});
  const expand=app.precisionPlan({...theme[0],papers,total},rawBody);
  const proposal=Array.from({length:n},(_,index)=>({index,lead:'',analysis:'These measures depend on how practice was assessed.'}));
  const revised=JSON.parse(expand.merge(JSON.stringify(proposal))).body;
  assert.equal(revised.synthesis,body.synthesis);
  assert.deepEqual(revised.paragraphs.map(r=>r.finding),body.paragraphs.map(r=>r.finding));
  assert.ok(revised.paragraphs.every(r=>r.analysis===proposal[0].analysis));
  const invalid={source:1,finding:'Hand hygiene compliance reached 999%.'};
  const mixed=JSON.stringify({body:{...body,paragraphs:[invalid,...body.paragraphs,originalRow]}});
  const compact=app.precisionPlan({...theme[0],papers,total},mixed);
  assert.equal(compact.before,expand.before);
  const adjusted=JSON.parse(compact.merge(JSON.stringify(proposal))).body;
  assert.deepEqual(adjusted.paragraphs,[invalid,...revised.paragraphs,originalRow]);
  const synthesis=app.synthesisPlan({...theme[0],papers,total},mixed);
  assert.ok(synthesis&&!synthesis.prompt.includes('999%'));
  const sentence='Both surveys describe hand hygiene practice, but their populations and observation periods differ. A measure of routine compliance cannot establish whether nurses cleaned their hands before every contact. Practice during the last shift at this hospital remains unknown.';
  for(const bad of [{synthesis:sentence+' This proves the result.'},{synthesis:sentence,paragraphs:[]},{synthesis:sentence+' 99%.'}]){
    assert.equal(synthesis.merge(JSON.stringify(bad)),mixed);
  }
  assert.deepEqual(JSON.parse(synthesis.merge(JSON.stringify({synthesis:sentence}))).body,{...JSON.parse(mixed).body,synthesis:sentence});
}
const remainder=app.reviewBudget({...theme[1],previous:{words:984,works:9}});
assert.deepEqual(remainder,{min:566,max:866,target:716,studies:11});
assert.equal(app.reviewBudget({...theme[1],previous:{words:720,works:12}}).target,980);
const prior='<p>Observed hand hygiene compliance increased in the hospitals '+sources[0].citationText+'.</p>';
const progress=app.withReviewProgress(theme[1],prior+prior,sources);
assert.equal(progress.previous.works,1);
assert.ok(!theme[1].previous);
assert.ok(progress.prompt.length<=32000);
const failedStudy=JSON.stringify({body:{heading:'Practice',paragraphs:[{source:1,finding:'Compliance reached 999%.'}]}});
const affected=app.planEvidenceRepair({...skippedBatch,total:20},failedStudy,true);
assert.equal(affected.count,2);
assert.equal(affected.skipped,1);
const sparseFix={index:1,finding:'Female respondents had undergone cervical cancer screening.',analysis:'This was self-reported practice.'};
const recovered=JSON.parse(affected.merge(JSON.stringify([sparseFix]))).body.paragraphs;
assert.equal(recovered[0].source,1);
assert.equal(recovered[1].source,2);
assert.throws(()=>affected.merge('[{"index":99}]'),/ambiguous/);
assert.throws(()=>affected.merge('[null]'),/ambiguous/);
const checkpoint={chapters:app.practiceBase(app.practicePlans[0]),warnings:[],reason:'Review discussion',revision:1};
const noRequest=()=>assert.fail('Unexpected generation');
await assert.rejects(app.finishPracticeReport(app.practicePlans[0],[],checkpoint,0,noRequest,noRequest),/allowance/);
await assert.rejects(app.finishPracticeReport(app.practicePlans[0],[],checkpoint,2,noRequest,noRequest),/No suitable cited/);
assert.equal(checkpoint.revision,1);
assert.equal(checkpoint.chapters.chapter4,undefined);
const retryTopic=app.practicePlans[0];
const filled=app.practiceBase(retryTopic);
for(const key of ['background','statementOfProblem','justification','significance','scope'])filled.chapter1[key]='<p>Training example.</p>';
for(const key of ['studyDesign','studySetting','studyPopulation','sampleSize','samplingMethod','inclusionExclusion','studyVariables','researchInstruments','dataCollection','dataManagement','dataPresentation','qualityControl','ethicalConsiderations','limitations','dissemination'])filled.chapter3[key]='<p>Planned procedure.</p>';
filled.chapter2.body='<p>Nurses reported hand hygiene before patient contact (Kato, 2024).</p><p>Staff reported difficulty with hand hygiene due to water shortages (Musa, 2023).</p>';
filled.references.content='<p>Kato, P. (2024). Hygiene before patient contact among nurses. Example Journal, 4, 40-48.</p><p>Musa, S. (2023). Hand hygiene and water shortages among staff. Example Journal, 2, 23-36.</p>';
const restart={chapters:filled,warnings:[],reason:'',revision:0};
const captured=[],savedProposal=JSON.stringify(filled);
const invalidReport=async(prompt,stage)=>{captured.push({prompt,stage});return '{}'};
for(const limit of [1,2])await assert.rejects(app.finishPracticeReport(retryTopic,[],restart,limit,invalidReport,noRequest),/cover every objective/);
assert.deepEqual(captured.map(c=>c.stage),['Findings and discussion','Checking discussion','Checking discussion']);
assert.equal(new Set(captured.map(c=>c.prompt)).size,3);
assert.equal(JSON.stringify(filled),savedProposal);
console.log('PASS 40.7: retained evidence, shared review budget, synthesis and immutable findings');
const evidenceBody=JSON.stringify({body:{heading:'Practice',paragraphs:[originalRow],synthesis:'Measures differ.'}});
console.log('PASS Phase 40.4: section budgets, wording only, qualifiers, study groups, first visits and measured outcomes');
const skipped=app.planEvidenceRepair(skippedBatch,evidenceBody,true);
assert.equal(skipped.skipped,1);
assert.equal(skipped.count,1);
const suggestion={index:0,finding:'Female respondents had undergone cervical cancer screening.',analysis:'This was self-reported practice.'};
const revisedBody=JSON.parse(skipped.merge(JSON.stringify([suggestion]))).body;
assert.ok(app.reviewBatch({...theme[1],papers:sources},JSON.stringify({body:{...revisedBody,paragraphs:[originalRow,originalRow]}}),'',first.title,'').problems.some(x=>x.includes('already has a paragraph')));
assert.equal(revisedBody.paragraphs.length,2);
assert.deepEqual(revisedBody.paragraphs[0],originalRow);
assert.equal(revisedBody.paragraphs[1].source,2);
for(const invalid of [null,{...suggestion,index:1},{...suggestion,source:1},{...suggestion,finding:'Cervical cancer screening reached 999%.'}]){
  assert.equal(skipped.merge(JSON.stringify([invalid])),evidenceBody);
}
let attempts=0;
const noExtra=async()=>{attempts++;throw Error('Offline')};
assert.equal((await app.repairPreview(skippedBatch,evidenceBody,0,noExtra)).count,0);
assert.equal(attempts,0);
const retained=await app.repairPreview(skippedBatch,evidenceBody,2,noExtra);
assert.equal(attempts,1);
assert.equal(retained.raw,evidenceBody);
assert.equal(retained.notice,'Offline');
assert.equal((await app.repairPreview(skippedBatch,evidenceBody,2,async()=>'[null]')).count,1);
const prompts=[];
const twoPass=await app.repairPreview(batch,raw,99,async prompt=>{
  prompts.push(prompt);
  return JSON.stringify([{index:0,finding:'Hand hygiene compliance reached 999%.'}]);
});
assert.equal(prompts.length,2);
assert.notEqual(prompts[0],prompts[1]);
assert.equal(twoPass.raw,raw);
console.log('PASS Phase 40.3: unused studies, duplicate works, immutable source bindings, request reserve and interruption');
assert.equal(modified.introduction,JSON.parse(raw).introduction);
console.log('PASS question alignment, unique references, majority, timing and isolated paragraph repair');
const envelope={...JSON.parse(raw),title:first.title,_note:null,'':''};
assert.deepEqual(app.reviewBatch(batch,JSON.stringify(envelope),'',first.title,'').items,result.items);
const echoed={...envelope,...batch.input};
assert.deepEqual(app.reviewBatch(batch,JSON.stringify(echoed),'',first.title,'').items,result.items);
for(const extra of [{notes:'Changed'},{objectives:['To change the outcome']},{focus:'Different objective'},{unknown:1}]){
  assert.throws(()=>app.reviewBatch(batch,JSON.stringify({...echoed,...extra}),'',first.title,''),/Unexpected response fields/);
}
assert.throws(()=>app.reviewBatch(batch,JSON.stringify({...envelope,title:'Unrelated topic'}),'',first.title,''));
assert.throws(()=>app.reviewBatch(batch,JSON.stringify({...envelope,'':'Hidden claim'}),'',first.title,''));
const cited='The cited survey examined women aged 15 to 49 in the 2022 Uganda Demographic and Health Survey.';
assert.doesNotMatch(app.withoutSourceBounds(cited,cited),/\d/);
assert.match(app.withoutSourceBounds(cited.replace('15','18'),cited),/18/);
assert.match(app.withoutSourceBounds(cited.replace('cited','local'),cited),/2022/);
assert.match(app.withoutSourceBounds(cited+' Local uptake was 72%.',cited),/72%/);
assert.equal(app.causalClaim('No cause can be attributed. These are possibilities, not measured causes.'),false);
assert.equal(app.causalClaim('No cause can be attributed. This causes illness.'),true);
assert.equal(app.causalClaim('The pattern cannot be attributed to a specific cause.'),false);
assert.equal(app.causalClaim('It cannot be attributed to a specific cause, but transport cost causes delays.'),true);
assert.equal(app.causalClaim('It can be attributed to a specific cause.'),true);
const content={chapter1:{background:'WHO and HIV are mentioned. WHO again.'},chapter3:{researchInstruments:'It has four items: D1, A1, B1.'},
  appendices:{tools:'<table>'+[['D1','Age group?','Age bands'],['A1','Do you agree?','Yes; No'],['B1','Have you attended?','Yes<br>No'],['B1','Key','Code']].map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>'}};
assert.deepEqual(app.abbreviationEntries(content).map(e=>e.term),['HIV','WHO']);
assert.deepEqual(app.instrumentDefinitions(content).map(e=>e.term),['A1','B1']);
const boxes={appendices:{tools:content.appendices.tools.replace('Yes<br>No','Yes &nbsp; \u25a1 No \u2610')}};
assert.deepEqual(app.instrumentDefinitions(boxes).map(e=>e.term),['A1','B1']);
assert.equal(app.instrumentDefinitions({appendices:{tools:boxes.appendices.tools.replace('No \u2610','No or unsure')}}).length,1);
const quoted='The study will use a questionnaire. A1 will read, “Will you attend?”';
const transition=app.plannedMethods({chapter3:{researchInstruments:'<p>'+quoted+'</p>'}});
assert.match(transition[0].items[0].proposed,/would use.*would read, “Will you attend\?”/);
assert.ok(!app.recommendationGaps('Hospital nurses should check supplies fortnightly using a register.').includes('when'));
assert.ok(app.recommendationGaps('Hospital nurses should check supplies using a register.').includes('when'));
const benefits=app.plannedMethods({chapter1:{significance:'<p>The findings will benefit nurses.</p>'}});
assert.equal(benefits[0].items[0].suggestion,'The findings could benefit nurses.');
const causalLimit=app.plannedMethods({chapter1:{significance:'<p>They will not establish cause or explain the association.</p>'}});
assert.equal(causalLimit[0].items[0].suggestion,'They cannot establish cause or explain the association.');
assert.match(app.instrumentCountPreview(content),/3 coded questions/);
assert.match(content.chapter3.researchInstruments,/four items/);
assert.throws(()=>app.termPage('acronyms',[{term:'abc',meaning:'one'},{term:'ABC',meaning:'two'}]));
const line={item:'Forms & copies',quantity:'33',rate:'500',reason:'<test>'};
const budget=app.budgetPage([line,line]).html;
assert.match(budget,/33,000/);
assert.match(budget,/&lt;test&gt;/);
for(const quantity of ['','0','1.2','-9','9007199254740992'])assert.throws(()=>app.budgetPage([{...line,quantity}]));
const dates={task:'Data collection',start:'2026-12',end:'2027-01'};
const schedule=app.schedulePage([dates]).html;
assert.match(schedule,/Dec 2026.*Jan 2027.*<td>X<\/td><td>X<\/td>/);
assert.throws(()=>app.schedulePage([dates,{task:'Approval',start:'2027-01',end:'2027-01'}]));
assert.throws(()=>app.schedulePage([{...dates,end:'2026-10'}]));
assert.throws(()=>app.schedulePage([{...dates,end:'2027-14'}]));
console.log('PASS Phase 40.2: response envelopes, source boundaries, instruments, definitions, costs and schedules');
