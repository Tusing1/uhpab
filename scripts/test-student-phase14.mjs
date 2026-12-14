import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
mkdirSync('tmp/phase14',{recursive:true});
const outfile=resolve('tmp/phase14/coach.mjs');
await build({entryPoints:['src/lib/writingCoach.ts'],outfile,bundle:true,packages:'external',platform:'node',
  format:'esm',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const app=await import(pathToFileURL(outfile));
const test=(label,fn)=>{fn();console.log('PASS '+label)};
const sentence='Students reported difficulty attending training because transport was unavailable during examinations.';
const objective='To assess transport barriers among students.';
const project={title:'Transport barriers among students at Example School',type:'proposal',chapters:{
  chapter1:{specificObjectives:objective,statementOfProblem:sentence},
  chapter2:{introduction:'<p>'+sentence+'</p><p>Other evidence (Kato, 2021).</p>'},
  chapter3:{sampleSize:'Sample size of 120',samplingMethod:'We enrolled 100 students.',studyDesign:'A survey.'},
  _private:'DO NOT INCLUDE',references:{content:''}
}};
const before=JSON.stringify(project);
const view=app.coachReview(project,'chapter2','introduction');
test('Reads the selected draft and separates paragraphs',()=>{
  assert.equal(app.paragraphs(view.active.text).length,2);
  assert.equal(app.paragraphs('<p>First.</p><p>Second.</p>')[1],'Second.');
  assert.deepEqual(app.paragraphs(''),[]);
});
test('Carries objectives into the active chapter without exposing private fields',()=>{
  assert.equal(view.objectives.length,1);assert.ok(view.objectives[0].includes('transport'));
  assert.ok(!JSON.stringify(view).includes('DO NOT INCLUDE'));
});
test('Reports repetition across sections with both locations',()=>{
  assert.equal(view.duplicates.length,1);
  assert.equal(view.duplicates[0].first.section,'chapter1');
  assert.equal(view.duplicates[0].again.section,'chapter2');
  assert.equal(app.repeats([{text:'Title. Title.'}]).length,0);
});
test('Shows discrepancies from another chapter and local missing citations',()=>{
  assert.ok(view.feedback.some(f=>f.reason.includes('120') && f.reason.includes('100')));
  assert.ok(view.missing.some(m=>m.citation.text.includes('Kato')));
});
const notes=[{objective,findings:[{sourceId:'a',finding:'First observation',location:'p. 3'},
  {sourceId:'b',finding:'Second observation',location:'p. 5'},
  {sourceId:'other',finding:'Unlinked',location:'p. 8'},{sourceId:'a',location:'',finding:'Missing page'}],
  comparison:'Opposing directions',gap:'Local data missing'}];
const sources=[{id:'a',title:'Study A'},{id:'b',title:'Study B'}];
test('Counts distinct, located sources and retains provenance',()=>{
  const result=app.evidenceFor(objective,notes,sources);
  assert.equal(result.count,2);assert.equal(result.rows[1].location,'p. 5');
  assert.equal(result.excluded,2);assert.equal(result.comparison,notes[0].comparison);
  assert.equal(result.gap,notes[0].gap);
});
test('Stale objectives and duplicated studies cannot create two-source synthesis',()=>{
  assert.equal(app.evidenceFor('Different aim',notes,sources).rows.length,0);
  assert.equal(app.evidenceFor(objective,notes,[sources[0],{id:'b',title:' Study A '}]).count,1);
});
test('Clarity prompts leave quoted text and parenthetical references alone',()=>{
  assert.deepEqual(app.wording('“In order to” (Due to the fact that, 2018)'),[]);
  assert.equal(app.wording('In order to study this…')[0].to,'to');
});
test('Defence cues follow project type and available evidence',()=>{
  const questions=app.practice(view,objective,false);
  assert.equal(questions.length,5);assert.equal(questions[3].step.text,'A survey.');
  assert.equal(questions[2].step,undefined);
  assert.equal(app.practice(view,objective,true).length,6);
});
test('Short sections do not receive long body instructions',()=>{
  assert.deepEqual(app.prompts('chapter2','introduction','Start','Check'),['Start','Check']);
  assert.ok(app.prompts('chapter2','body','Start','Check').some(s=>s.includes('Compare')));
});
test('Empty chapters work and review never mutates a manuscript',()=>{
  assert.equal(app.coachReview({type:'proposal',title:'',chapters:{}},'chapter1','introduction').objectives.length,0);
  assert.equal(JSON.stringify(project),before);
});
test('Objective links prioritise shared terms and skip the current chapter',()=>{
  const links=app.objectiveLinks(view.plan.chapters,'chapter2','To assess transport');
  assert.equal(links[0].step.section,'chapter1');
  assert.ok(links[0].matches.includes('transport'));
  assert.ok(!links.some(l=>l.step.section==='chapter2'));
});
