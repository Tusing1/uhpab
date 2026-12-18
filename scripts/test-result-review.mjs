import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const modules=['responseAnalysis','responseBatch','studyData','resultReview','studentPlan','projectWritingFlow'];
const bundle=buildSync({stdin:{contents:modules.map(n=>'export * from "./'+n+'";').join('\n'),resolveDir:resolve('src/lib')},
  bundle:true,platform:'node',format:'cjs',packages:'external',write:false,alias:{'@':resolve('src')},define:{'import.meta.env':'{}'}});
const mod={exports:{}};
new Function('module','require',bundle.outputFiles[0].text)(mod,createRequire(import.meta.url));
const a=mod.exports;
const objective='Assess attendance.', title='Attendance at practical training';
const c={chapter1:{specificObjectives:objective+'\nMeasure delays.'},
  _dataQuestions:[{code:'Q1',objective,prompt:'Attended?',options:['Yes','No']}]};
function batch(answer){
  const data=a.dataset([['record_id','Q1'],['private1','1'],['private2',answer],['private3','-99'],['private4','-99'],['private5','-99']]);
  const b=a.responseBatch(c,data,'-99');
  assert.deepEqual(b.errors,[]);
  return b.findings;
}
const chapters=a.publishAnalysis(c,batch('2'),'table','collected');
const sections=[['preliminaryPages','abstract','Attendance was 1 of 2 (50%).'],['chapter5','discussionOfFindings','Half attended. Preserve this wording.']];
function review(c,update){
  for (const [section,key,old] of sections){
    const text=update||old;
    c[section]={[key]:text};
    c._sectionReviews={...c._sectionReviews,[section+'.'+key]:a.reviewFingerprint(text,title,c,section,key)};
  }
}
const check=chapters=>a.reportReview(a.studentPlan({title,chapters},'report'),chapters);
review(chapters);
assert.equal(check(chapters).reason,'');
const corrected=JSON.parse(JSON.stringify(a.publishAnalysis(chapters,batch('1'),'table','collected')));
assert.doesNotMatch(JSON.stringify(corrected),/private/);
assert.deepEqual(a.changedMeasures(corrected)[0],{measure:'Q1: Attended? / Yes',old:'1 of 2 (50%)',now:'2 of 2 (100%)'});
assert.deepEqual(check(corrected).pending.map(s=>s.text),sections.map(s=>s[2]));
assert.match(check(corrected).reason,/Review/);
review(corrected);
assert.equal(check(corrected).discrepancies[0].linked,false);
assert.equal(check(corrected).discrepancies[0].old,'1 of 2 (50%)');
review(corrected,'Q1: Attended? Yes accounted for 1 of 2 valid responses (50%).');
assert.equal(check(corrected).pending.length,0);
assert.match(check(corrected).reason,/previous result/);
assert.match(check(corrected).discrepancies[0].now,/Yes 2 of 2/);
review(corrected,'Previous results for Q1: 1 of 2 (50%). The new figure is 2 of 2 (100%).');
assert.deepEqual(check(corrected).discrepancies,[]);
review(corrected,'Both attended (100%).');
assert.equal(check(corrected).reason,'');
assert.match(check({...corrected,responseDataOrigin:'simulated'}).reason,/practice/);
console.log('5 records / 2 valid: preserved writing, compared percentages, required fresh review and blocked simulation.');
