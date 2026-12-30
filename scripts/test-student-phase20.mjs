import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {DOMParser} from '@xmldom/xmldom';
import {createCanvas} from '@napi-rs/canvas';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';

const out=resolve('tmp/phase20');
const modules=['api','researchInstrument','instrumentBridge','studyData','reportDraft','responseBatch','responseAnalysis','researchSynthesis','reportDefence','projectWritingFlow','projectPersistence','academicProfile','manuscriptPdfModel','manuscriptPdfRuntime'];
modules.push('researchCompanion','studentPlan','manuscriptCorrection','surveyStatistics','renderedGuidance','objectiveDisplays');
modules.push('respondentProfile','fullReport','chapterFiveReview');
await build({stdin:{contents:modules.map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile:out+'/study.mjs',bundle:true,platform:'node',format:'esm',packages:'external',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(out+'/study.mjs'));
const practice=[91,93,89,93,92].map((total,i)=>({type:'Table',title:'Moment '+(i+1),number:'Table 4.'+(i+1),objectiveKey:'objective2',total,
  rows:[{label:'Never',frequency:total-42},{label:'Always',frequency:42}],note:'Explanation '+i}));
const beforeMerge=structuredClone(practice);
const combo=a.objectiveDisplays(practice,'');
assert.equal(combo.hidden.size,4);
assert.deepEqual(combo.combined.get(practice[0]).rows[0],['Moment 1','91','49 (53.8%)','42 (46.2%)']);
assert.equal(combo.combined.get(practice[0]).notes.length,5);
assert.deepEqual(practice,beforeMerge);
assert.equal(a.objectiveDisplays(practice,'See Table 4.3').hidden.size,0);
const paired=practice.flatMap((entry,i)=>{
  const table={...entry,id:'t'+i,code:'P'+(i+1),managedBy:'reviewed-responses-v1'};
  return [table,{...table,id:'f'+i,type:'Figure',tableId:table.id,number:'Figure 4.'+(i+1)}];
});
const compact=a.objectiveDisplays(paired,'',true);
assert.equal(compact.hidden.size,9);
assert.equal(compact.combined.get(paired[0]).rows[0][0],'P1: Moment 1');
assert.equal(a.objectiveDisplays(paired,'',false).hidden.size,0);
assert.equal(a.objectiveDisplays(paired,'See Figure 4.2',true).hidden.size,0);
assert.equal(a.objectiveDisplays(paired.map((item,i)=>i===1?{...item,rows:[]}:item),'',true).hidden.size,0);
for(const change of [{total:20},{rows:[]},{rows:practice[0].rows.slice().reverse()}]){
  assert.equal(a.objectiveDisplays([{...practice[0],...change},...practice.slice(1)],'').hidden.size,0);
}
globalThis.DOMParser=DOMParser;
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return createCanvas(1,1)}};
const title='Session attendance and scheduling barriers among trainees at fictional Luma College';
const liveQuestions=['What was practical attendance among Kito nursing trainees in July 2026?', 'Which scheduling barriers did Kito nursing trainees report in July 2026?'];
const alignment=questions=>a.inspectManuscript({type:'report',chapters:{chapter1:{
  specificObjectives:'1. To determine practical attendance among Kito nursing trainees in July 2026.\n2. To describe scheduling barriers among Kito nursing trainees in July 2026.',
  researchQuestions:questions.map((q,i)=>(i+1)+'. '+q).join('\n'),
}}}).some(i=>i.component==='researchQuestions'&&i.blocking);
assert.equal(alignment(liveQuestions),false);
for(const pair of [[...liveQuestions].reverse(),[liveQuestions[0]],[liveQuestions[0],liveQuestions[0]],...['July','Kito','trainees'].map(x=>[liveQuestions[0],liveQuestions[1].replace(x,'different')])])assert.equal(alignment(pair),true);
const objectives=['To describe session attendance among trainees at Luma College.','To identify scheduling barriers among trainees at Luma College.'];
const clock='2026-12-14T10:00:00Z';
const project={title,id:'synthetic-only',userId:'student-test',schoolId:'school-test',type:'proposal',createdAt:clock,updatedAt:clock,progress:a.defaultProjectProgress('proposal'),chapters:{
  chapter1:{introduction:'This study considers attendance at supervised practice.',specificObjectives:objectives.join('\n'),researchQuestions:'What is the session attendance among trainees at Luma College?\nWhat are the scheduling barriers among trainees at Luma College?'},
  chapter2:{body:'The literature review distinguishes session attendance from reported scheduling barriers.'},
  chapter3:{studyDesign:'A descriptive cross-sectional survey will be used to summarise attendance without inferring causation.'},
  _objectiveCount:2,_studyContext:{objectives:objectives.join('\n'),population:'trainees',setting:'Luma College',design:'Descriptive cross-sectional survey'},
}};
const student={name:'Synthetic candidate',htin:'TEST-020',className:'Diploma in Nursing'};
{
  const questions=objectives.flatMap((objective,i)=>[1,2,3].map(j=>({
    code:(i?'B':'A')+j,objective,prompt:'During your last practical placement, did you report item '+(i+1)+'-'+j+' to the tutor?',options:['Yes','No']
  })));
  const input={...project.chapters,_dataQuestions:questions};
  const sample=a.dataset([['record_id',...questions.map(q=>q.code)],['T1',1,1,2,1,2,1],['T2',2,2,1,1,2,2]].map(r=>r.map(String)));
  const batch=a.responseBatch(input,sample,'');
  assert.deepEqual(batch.errors,[]);
  const c=a.publishAnalysis(input,batch.findings,'bar','simulated');
  c.chapter4={objectiveFindings:objectives.map((objective,i)=>'<p>Objective '+(i+1)+': '+objective+'</p><p>Interpretation '+(i+1)+' from the simulation.</p>').join('')};
  for(const scope of [undefined,{chapterKey:'chapter4',sectionIds:['objectiveFindings']}]){
    const doc=await a.buildTemplateDocx('report',{title,chapters:c,student,compactResults:true,reviewCopy:true},scope);
    const xml=strFromU8(unzipSync(new Uint8Array(await doc.arrayBuffer()))['word/document.xml']);
    let last=-1;
    const grid=xml.slice(xml.indexOf('Table 4.1:')).split('</w:tbl>')[0];
    assert.ok((grid.match(/<w:keepNext\b/g)||[]).length>=12,'keep compact response rows together');
    for(const label of ['4.2 '+objectives[0],'Table 4.1:','A3:','Interpretation 1','4.3 '+objectives[1],'Table 4.2:','B3:','Interpretation 2']){
      const position=xml.indexOf(label,last+1);
      assert.ok(position>last,label);
      last=position;
    }
  }
  console.log('PASS Phase 34 objective headings, compact tables and immediate interpretations in both export scopes');
  const group={name:'Year of study',categories:[{label:'Year one',frequency:'1'},{label:'Year two',frequency:'1'}],missing:'0'};
  const build=(g,n='2')=>a.buildRespondentProfile(c,title,n,[g]);
  assert.throws(()=>build(group,'3'),/reviewed analysis/);
  assert.throws(()=>build({...group,missing:'1'}),/add to/);
  assert.throws(()=>build({...group,name:'Phone number'}),/anonymous/);
  assert.throws(()=>build({...group,categories:[group.categories[0],group.categories[0]]}),/distinct/);
  for(const frequency of ['','1.5','-1','1e2'])assert.throws(()=>build({...group,categories:[{label:'A',frequency},group.categories[1]]}),/whole/);
  const profile=a.buildRespondentProfile(c,title,'2',[group,{name:'Placement area',categories:[{label:'Ward',frequency:'1'},{label:'Clinic',frequency:'0'}],missing:'1'}]);
  assert.match(profile.narrative,/tied at 1 of 2 \(50%\)/);
  assert.match(profile.narrative,/1 of 1 \(100%\)/);
  assert.match(profile.html,/Missing.*Not included/);
  assert.doesNotMatch(profile.html,/Total/);
  assert.match(profile.html,/SIMULATED DATA ONLY/);
  c.chapter4.demographicCharacteristics=profile.html;
  const fresh=JSON.parse(JSON.stringify(c));
  const reportDoc=await a.buildTemplateDocx('report',{title,chapters:fresh,student,compactResults:true,reviewCopy:true});
  const bytes=new Uint8Array(await reportDoc.arrayBuffer());
  const xml=strFromU8(unzipSync(bytes)['word/document.xml']);
  const sequence=['Table 4.1: Socio-demographic','Year one','Not included','4.2 '+objectives[0],'Table 4.2:','A3:','4.3 '+objectives[1],'Table 4.3:','B3:'];
  let last=-1;
  for(const label of sequence){
    const position=xml.indexOf(label,last+1);
    assert.ok(position>last,label);
    last=position;
  }
  assert.equal((xml.match(/<w:tbl>/g)||[]).length,3);
  const stale={...c.chapter4,demographicCharacteristics:profile.html.replace('n=2','n=3')};
  await assert.rejects(a.buildTemplateDocx('report',{title,chapters:{...c,chapter4:stale},student}),/no longer matches/);
  if(process.argv.includes('--pdf')){
    const model=await a.manuscriptPdfModel(reportDoc,title);
    const fonts=Object.fromEntries(Object.entries({normal:'times',bold:'timesbd',italics:'timesi',bolditalics:'timesbi'}).map(([k,v])=>[k,new Uint8Array(readFileSync(resolve(process.env.TIMES_DIR||'C:/Windows/Fonts',v+'.ttf')))]));
    const pdf=await a.renderManuscriptPdf(model,fonts);
    writeFileSync(out+'/phase35.docx',bytes);
    writeFileSync(out+'/phase35.pdf',new Uint8Array(await pdf.blob.arrayBuffer()));
  }
  console.log('PASS Phase 35 demographic table, valid n, no fabricated totals and shifted objective captions');
}
assert.equal(a.instrumentBridge(project.chapters,title,'proposal').items.length,2);
const tool={version:1,kind:'questionnaire',instructions:'Answer about the most recent teaching block. Do not give your name.',objectiveSignature:a.instrumentSignature(project,'proposal'),questions:[
  {id:'a',objective:1,text:'Did you attend the last session?',response:'single',options:['Yes','No']},
  {id:'b',objective:2,text:'Which scheduling barrier did you experience?',response:'single',options:['Placement overlap','Late notice','None']},
  {id:'c',objective:1,text:'How many sessions did you attend in the last block?',response:'number',options:[]},
  {id:'d',objective:2,text:'What schedule change would you suggest?',response:'text',options:[]}
]};
project.chapters._researchInstrument=tool;
project.chapters.appendices={tools:a.instrumentHtml(tool,objectives)};
const bridge=a.instrumentBridge(project.chapters,title,'proposal');
assert.equal(bridge.items.length,3,bridge.messages.join());
assert.match(bridge.messages.join(),/open text/);
project.chapters._dataQuestions=bridge.items;
const snapshot=structuredClone(project);
const roundTrip=p=>a.projectFromDatabase(JSON.parse(JSON.stringify(a.projectToDatabase(p)),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).reverse()):v));
const report=a.draftFromSavedProposal(project,roundTrip(project),project.userId);
const routed=structuredClone(project);
const q1={code:'Q1',prompt:'Attended the session?',options:['Yes','No'],objective:objectives[0],score:{domain:'Practice',points:[1,0]}};
const q2={code:'Q2',prompt:'Missed a session?',options:['Yes','No'],objective:objectives[0],score:{domain:'Practice',points:[0,1]}};
const qs=[q1,q2,...['Timetable overlap','Placement conflict'].map((label,i)=>({
  code:'Q3_'+(i+1),prompt:'Reported barriers / '+label,objective:objectives[1],options:['Yes','No'],
  askIf:{code:'Q2',answer:'Yes',signature:a.gateSignature(q2)}
}))];
delete routed.chapters._researchInstrument;
routed.chapters._dataQuestions=qs;
routed.chapters.appendices.tools=qs.map(q=>q.prompt+' '+a.optionText(q)).join('\n');
const follow=a.draftFromSavedProposal(routed,roundTrip(routed),routed.userId);
assert.deepEqual(follow.chapters._dataQuestions,qs);
const answers=a.parseSurvey('record_id,Q1,Q2,Q3_1,Q3_2\nPRIVATE_1,1,1,1,1\nPRIVATE_2,2,1,1,2\nPRIVATE_3,1,2,,\nPRIVATE_4,2,1,2,1\nPRIVATE_5,1,2,,');
const subset=a.responseBatch(follow.chapters,answers,'');
assert.deepEqual(subset.errors,[]);
follow.chapters=a.publishAnalysis(follow.chapters,subset.findings,'bar');
const analyses=[a.analyse('Practice',qs.slice(0,2),answers,''),a.analyse('Multiple responses',qs.slice(2),answers,''),a.analyse('Cross-tabulation',qs.slice(0,2),answers,'',true)];
follow.chapters.chapter4.objectiveFindings=analyses.map(v=>'<p>'+v.summary+'</p>').join('');
const draftHtml=text=>text.split('\n').map(s=>'<p>'+s+'</p>').join('');
const guided=(section,id)=>a.synthesisPreviews(follow.chapters,section,id);
follow.chapters.chapter4.objectiveFindings+=guided('chapter4','objectiveFindings').map(p=>draftHtml(a.guidedDraft(p))).join('');
const reference='Ali, A. (2022). Attendance in a fictional teaching block. Fictional Press.';
follow.chapters.chapter2.body+=' Ali (2022) described differences in attendance between blocks.';
follow.chapters._sourcesLibrary=[{id:'ali',title:'Attendance in a fictional teaching block',apaReference:reference}];
follow.chapters.references={content:reference};
follow.chapters._literatureNotes=[{objective:objectives[0],findings:[{sourceId:'ali',finding:'Attendance differed between teaching blocks.',location:'Table 2'}]}];
for(const [id,inputs] of Object.entries({
  discussionOfFindings:{source:0,comparison:'This survey covered one block rather than several.',interpretation:'It cannot establish a trend.'},
  recommendations:{actor:'Tutors',action:'review attendance',method:'checking registers',timing:'before the next block'},
  conclusions:{interpretation:'Attendance was not universal in this group.'},
  implicationsToNursingPractice:{application:'review placement schedules',limit:'Patient outcomes were not measured.'},
})){
  const preview=guided('chapter5',id)[0];
  assert.equal(preview.blocked,'');
  const draft=a.guidedDraft(preview,inputs);
  assert.ok(draft,id);
  follow.chapters.chapter5[id]=draftHtml(draft);
}
assert.equal(Object.values(follow.chapters.chapter5).filter(text=>String(text).includes('most frequent response')).length,1);
const restored=roundTrip(follow);
assert.equal(a.currentAnalysis(restored.chapters).length,4);
assert.doesNotMatch(JSON.stringify(restored),/PRIVATE_/);
const studioDoc=await a.buildTemplateDocx('report',{...restored,student});
writeFileSync(out+'/studio.docx',new Uint8Array(await studioDoc.arrayBuffer()));
const studioModel=await a.manuscriptPdfModel(studioDoc,title);
const rendered=JSON.stringify(studioModel);
assert.match(rendered,/Fisher exact/);
assert.match(rendered,/Multiple responses/);
for(const passage of ['Patient outcomes were not measured','Tutors should review attendance','Attendance was not universal','It cannot establish a trend']){
  assert.ok(rendered.includes(passage),passage);
  assert.ok(strFromU8(unzipSync(new Uint8Array(await studioDoc.arrayBuffer()))['word/document.xml']).includes(passage));
}
assert.match(rendered,/Ali, 2022/);
assert.match(rendered,/Only if Q2/);
assert.doesNotMatch(rendered,/PRIVATE_|"points":|Practice points/);
assert.equal(studioModel.blocks.filter(b=>b.kind==='image').length,4);
console.log('PASS routing and scoring settings through conversion, reviewed text, charts and anonymous Word output');
assert.deepEqual(report.chapters._researchInstrument,tool);
assert.notEqual(project.id,report.id);
console.log('PASS objectives to instrument, reviewed codebook, conversion and JSON persistence');
const data=[['record_id',...bridge.items.map(q=>q.code)],...Array.from({length:30},(_,i)=>['PRIVATE_'+i,i<18?1:2,i===29?'':i<12?1:i<22?2:3,i%6])];
const sheet=a.parseSurvey(a.csv(data));
const {findings,errors}=a.responseBatch(report.chapters,sheet,'');
assert.deepEqual(errors,[]);
assert.equal(findings[0].rows[0].percentage,60);
assert.equal(findings[1].missing,1);
assert.equal(findings[1].rows[0].percentage,41.4);
assert.match(findings[2].summary,/Mean 2.5/);
assert.ok(a.responseBatch(report.chapters,sheet,'1').errors.length);
const invalid=structuredClone(sheet);invalid.rows[0][1]='invalid';
assert.equal(a.responseBatch(report.chapters,invalid,'').findings.length,0);
report.chapters=a.publishAnalysis(report.chapters,findings,'bar');
const c=roundTrip(report).chapters;
assert.equal(a.currentAnalysis(c).length,3);
assert.equal(c._tableFigureRegister.length,5);
assert.doesNotMatch(JSON.stringify(c),/PRIVATE_/);
assert.equal(a.publishAnalysis(c,findings,'pie')._tableFigureRegister.length,5);
console.log('PASS 30 records, valid denominators, means, missing and invalid cases, replacement without duplicate tables');
assert.ok(a.synthesisPreviews(c,'chapter5','conclusions').every(p=>p.blocked));
const sections=(id,component,comments=[])=>{
 const previews=a.synthesisPreviews(c,id,component);
 assert.equal(previews.length,3);
 assert.ok(previews.every(p=>!p.blocked));
 return previews.map(p=>a.synthesisText(p,comments[bridge.items.findIndex(q=>q.code===p.code)])).join('\n').split('\n').map(line=>'<p>'+line+'</p>').join('');
};
c.chapter4.objectiveFindings=sections('chapter4','objectiveFindings');
assert.ok(a.synthesisPreviews(c,'chapter4','objectiveFindings').every(p=>p.blocked.includes("already") && !a.synthesisText(p)));
c.chapter5.discussionOfFindings=sections('chapter5','discussionOfFindings',['The last session does not establish a trend.','Reported barriers are not proof of causation.','The average masks variation in attendance.']);
c.chapter5.conclusions=sections('chapter5','conclusions',['Most respondents attended the last session.','Placement overlap was the most commonly reported barrier.','Participation varied across trainees.']);
c.chapter5.recommendations=sections('chapter5','recommendations',['Tutors should monitor the next teaching block.','The placement team should compare timetables before allocation.','Tutors should compare attendance across sessions.']);
c.chapter3.studyDesign='A descriptive cross-sectional survey was used to summarise attendance without inferring causation.';
assert.match(c.chapter5.conclusions.replaceAll('</p><p>','\n'),/How many sessions[^\n]+\nParticipation varied/);
assert.match(c.chapter5.conclusions.replaceAll('</p><p>','\n'),/Which scheduling barrier[^\n]+\nPlacement overlap/);
const saved=roundTrip({...report,chapters:c});
const check=chapters=>a.companion(chapters,a.studentPlan({...saved,chapters},'report'),true);
const before=structuredClone(c);
const review=check(c);
assert.deepEqual(review.coverage.map(row=>row.results.length).sort(),[1,2]);
assert.ok(!review.actions.some(r=>r.title.startsWith('Compare Chapter Four')||r.title.startsWith('Recalculate')));
assert.deepEqual(c,before);
assert.deepEqual(a.percentageChecks('12 of 29 (41.4%); 15/24 = 62.5%; 1 out of 3 (33%).'),[]);
assert.match(a.percentageChecks('15 of 24 (18.75%)')[0],/62.5%/);
assert.match(a.percentageChecks('15 of 0 (18%)')[0],/denominator/);
const inconsistent=structuredClone(c);
inconsistent.chapter5.discussionOfFindings='This demonstrated a causal link. 15 of 24 (18.75%). Kado (2025) disagreed.';
inconsistent.chapter1.researchQuestions+='\nWhat else happened?';
inconsistent.chapter3.sampleSize='Sample size was 40.';
for(const title of ['Trace Kado','Limit the claim','Recalculate','Check the question count','Explain the response count'])
 assert.ok(check(inconsistent).actions.some(a=>a.title.startsWith(title)),title);
inconsistent.chapter5.discussionOfFindings='These findings cannot establish causation.';
assert.ok(!check(inconsistent).actions.some(a=>a.title.startsWith('Limit the claim')));
console.log('PASS companion coverage, arithmetic, causality, sources and cross-chapter review');
const changed=structuredClone(c);
changed.chapter1.specificObjectives='To assess satisfaction.\n'+objectives[1];
assert.equal(a.analysisState(changed),'stale');
assert.equal(check(changed).actions[0].title,'Recheck the response file');
assert.deepEqual(a.synthesisPreviews(changed,'chapter4','objectiveFindings'),[]);
await assert.rejects(a.buildReportDefence(title,changed),/analysis/i);
await assert.rejects(a.buildTemplateDocx('report',{...saved,chapters:changed}),/out of date/);
for(const mutate of [x=>x._dataQuestions[0].options.reverse(),x=>x._researchInstrument.questions[0].text='Changed',x=>x._tableFigureRegister[0].total=85]){
 const stale=structuredClone(c);mutate(stale);assert.equal(a.analysisState(stale),'stale');
}
assert.deepEqual(project,snapshot);
console.log('PASS synthesis, duplicate detection, stale evidence and original proposal preservation');
const deck=await a.buildReportDefence(title,saved.chapters);
const bytes=new Uint8Array(await deck.arrayBuffer());
writeFileSync(out+'/report.pptx',bytes);
const slides=Object.entries(unzipSync(bytes)).filter(([key])=>/^ppt\/slides\/slide\d+\.xml$/.test(key)).map(([,v])=>strFromU8(v)).join('');
assert.match(slides,/41\.4%/);assert.match(slides,/Placement overlap/);assert.doesNotMatch(slides,/PRIVATE_/);
for(const source of [project,saved]){
 const copy=structuredClone(source);
 copy.chapters.chapter1.background=(copy.chapters.chapter1.background||'')+'<p>Practice citation (UBOS, 2024).</p>';
 copy.chapters.references={...copy.chapters.references,content:(copy.chapters.references?.content||'')+'<p>Uganda Bureau of Statistics. (2024). Practice reference for link testing. https://example.org/fixture</p>'};
 const doc=await a.buildTemplateDocx(source.type,{...copy,student});
 const path=out+'/'+source.type;
 writeFileSync(path+'.docx',new Uint8Array(await doc.arrayBuffer()));
 const model=await a.manuscriptPdfModel(doc,title);
 const paragraphs=model.blocks.filter(b=>b.kind==='paragraph');
 const citation=paragraphs.flatMap(b=>b.runs).find(r=>r.text.includes('UBOS') && r.linkToDestination);
 assert.ok(citation,'The abbreviated citation should be linked in Word');
 const reference=paragraphs.find(b=>b.bookmarks.includes(citation.linkToDestination));
 assert.ok(reference?.runs.some(r=>r.link==='https://example.org/fixture'),'A linked reference should also point to the original publication');
 assert.doesNotMatch(JSON.stringify(model),/PRIVATE_/);
 if(source.type==='report'){
   assert.equal(model.blocks.filter(b=>b.kind==='image').length,2);
   assert.match(JSON.stringify(model),/41\.4%/);
   assert.match(JSON.stringify(model),/Mean 2.5/);
 }
 if(process.argv.includes('--pdf')){
   const fonts=Object.fromEntries(Object.entries({normal:'times',bold:'timesbd',italics:'timesi',bolditalics:'timesbi'}).map(([k,v])=>[k,new Uint8Array(readFileSync(resolve(process.env.TIMES_DIR||'C:/Windows/Fonts',v+'.ttf')))]));
   const pdf=await a.renderManuscriptPdf(model,fonts);
   const warnings=a.renderedGuidance(source.type,model,pdf);
   const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
   const task=getDocument({data:new Uint8Array(await pdf.blob.arrayBuffer()),isEvalSupported:false});
   try{
     const file=await task.promise;
     const links=[];
     for(let i=1;i<=file.numPages;i++)links.push(...await (await file.getPage(i)).getAnnotations());
     assert.ok(links.some(link=>link.url==='https://example.org/fixture'),'PDF publication link missing');
     assert.ok(links.some(link=>link.dest===reference.id),'PDF citation link missing');
     assert.ok(await file.getDestination(reference.id),'PDF reference destination missing');
   }finally{await task.destroy()}
   assert.ok(warnings.some(w=>w.includes('Chapter Two spans')),warnings.join());
   assert.ok(warnings.some(w=>w.includes('From Chapter One')));
   const headings={blocks:['TWO','THREE'].map(id=>({id,kind:'paragraph',region:'main',level:1,runs:[{text:'CHAPTER '+id}]}))};
   const rendered=(pageMap)=>a.renderedGuidance('report',headings,{mainStart:11,pages:40,pageMap});
   assert.match(rendered({TWO:15,THREE:20})[0],/manually/);
   headings.blocks.splice(1,0,{...headings.blocks[0],id:'BODY',level:2,runs:[{text:'2.1 Body'}]});
   assert.deepEqual(rendered({TWO:15,BODY:15,THREE:20}),[]);
   assert.match(rendered({TWO:15,BODY:16,THREE:20})[0],/2.1 spans only 4/);
   assert.equal(a.renderedGuidance('report',headings,{mainStart:11,pages:39,pageMap:{TWO:15,THREE:19}}).length,2);
   const family=['400Regular','700Bold','400Regular_Italic','700Bold_Italic'];
   const tinos=Object.fromEntries(['normal','bold','italics','bolditalics'].map((k,i)=>[k,new Uint8Array(readFileSync(resolve('node_modules/@expo-google-fonts/tinos',family[i],'Tinos_'+family[i]+'.ttf')))]));
   // The two fixtures have identical word and character counts. Only the
   // second should overflow when laid out using the actual manuscript fonts.
   const sample=(letter)=>({runs:[{text:(letter.repeat(10)+' ').repeat(90)}],alignment:'justify',spaceAfter:6,single:false});
   for (const familyFonts of [fonts,tinos]) {
     assert.equal(await a.fitsOpeningPage([sample('i')],familyFonts),true);
     assert.equal(await a.fitsOpeningPage([sample('W')],familyFonts),false);
     assert.equal(await a.fitsOpeningPage(Array(15).fill({...sample('i'),runs:[{text:'Line.'}]}),familyFonts),false);
   }
   const section=model.blocks.findIndex(b=>b.region==='main' && b.kind==='paragraph' && b.runs.map(r=>r.text).join('').startsWith('2.0 Introduction'));
   assert.ok(section>=0);
   const openingModel=structuredClone(model);
   const prose=openingModel.blocks[section+1];
   const over=source.type==='report';
   prose.runs=sample(over?'W':'i').runs;
   const measured=await a.renderManuscriptPdf(openingModel,fonts);
   assert.equal(measured.openingFit,over?'over':'fits');
   assert.equal(a.renderedGuidance(source.type,openingModel,measured).some(s=>s.includes('2.0 exceeds half a page')),over);
   console.log('PASS',source.type,'half-page text check', measured.openingFit);
   if(source.type==='proposal'){
     // At 12 pt Tinos, 29 lines fit the page, but a trailing 24 pt gap does not.
     const lines=Array.from({length:30},(_,i)=>({
       id:'manuscript-gap-'+i,kind:'paragraph',region:'main',level:0,alignment:'left',
       runs:[{text:i===29?'Next chapter':'A single line of prose.'}],spaceAfter:i===28?24:0,breakBefore:i===29
     }));
     const boundary=await a.renderManuscriptPdf({title:'Chapter break',version:model.version,blocks:lines},tinos);
     assert.equal(boundary.pages,2,'A trailing space must not create a footer-only page.');
     assert.equal(boundary.pageMap[lines[29].id],2);
   }
   const alternate=await a.renderManuscriptPdf(model,tinos);
   if(source.type==='report'){
     const studio=await a.renderManuscriptPdf(studioModel,tinos);
     writeFileSync(out+'/studio.pdf',new Uint8Array(await studio.blob.arrayBuffer()));
     console.log('PASS statistical report PDF',studio.pages,'pages');
   }
   assert.ok(alternate.pages>5 && alternate.blob.size>10000);
   writeFileSync(path+'-tinos.pdf',new Uint8Array(await alternate.blob.arrayBuffer()));
   console.log('PASS',source.type,alternate.pages,'Tinos PDF pages');
   writeFileSync(path+'.pdf',new Uint8Array(await pdf.blob.arrayBuffer()));
   console.log('PASS',source.type,pdf.pages,'PDF pages');
 }
}
console.log('PASS proposal and report Word, PDF model and editable report defence');
