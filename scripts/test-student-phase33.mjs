import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const bundle=buildSync({stdin:{contents:[
  'lib/documentSectionDetection','lib/markingGuideScoring','data/markingGuide','utils/documentAnalysis/structuralEvidence'
].map(name=>'export * from "@/'+name+'";').join('\n'),resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'cjs',packages:'external',write:false,alias:{'@':resolve('src')}});
const mod={exports:{}};
new Function('module','require',bundle.outputFiles[0].text)(mod,createRequire(import.meta.url));
const a=mod.exports;
function check(text){
  const {chunks}=a.partitionPageLines(text.split('\n'),1);
  const sheet=a.checkMarkingGuideStructure({chunks},a.getDocumentMarkingGuide('report'));
  return new Set(sheet.sections.flatMap(s=>s.criteria.filter(c=>c.found.length).map(c=>c.id)));
}
const sample=`CHAPTER ONE: INTRODUCTION
1.3.1 Purpose of the study or general objective
To describe hand hygiene practices and barriers reported by students during five recent clinical shifts in Kampala.
CHAPTER THREE: METHODOLOGY
3.6 Inclusion and exclusion criteria
Eligible trainees are adults attending clinical placement who have completed at least five shifts.
3.12 Quality control
Two tutors independently checked the question wording and compared the coding sheet with the pilot returns.
3.15 Dissemination of results
The tutor team will share the report with the school and clinical coordinators during the term review.
CHAPTER FIVE: DISCUSSION
5.4 Implications to health profession practice
Tutors can use the five indications to guide discussions during practical training sessions at the school.
APPENDICES
Appendix 1: Data collection tools
Respondent page 1: Practice
How often did you clean your hands before touching a patient during clinical placement?
Appendix 2: Ethical requirements
Unsigned consent form
Participation is voluntary and you may withdraw before depositing your questionnaire without any penalty.`;
const matches=check(sample);
for(const id of ['purpose','inclusion','quality-assurance','dissemination','nursing-practice','instruments','consent-form'])assert.ok(matches.has(id),id);
assert.ok(!matches.has('exclusion'));
assert.ok(!check('CHAPTER THREE: METHODOLOGY\n3.12 Quality control').has('quality-assurance'));
assert.ok(!check('APPENDICES\nAppendix 2: Ethical requirements\nAn introductory letter from the school was supplied to the coordinator before any data collection.').has('consent-form'));
const entry='Šimşek, A., & Okuroğlu, B. (2024). A study of placement practices.';
assert.equal(a.countStructuralReferences(entry+'\n'+entry),1);
assert.equal(a.countStructuralReferences('Author, A., & Tutor, B.\n(2025). A study of placement practices.'),1);
assert.equal(a.countStructuralReferences('Author, A. (2025).\nA study of placement practices.'),1);
assert.equal(a.countStructuralReferences('Author, A. (2025).\n'+entry),1);
assert.equal(a.countStructuralReferences('Author, A. (2025).\nhttps://example.org/untitled'),0);
console.log('PASS native report headings, combined eligibility, Unicode references and negative controls');
