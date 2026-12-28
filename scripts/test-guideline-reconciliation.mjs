import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import JSZip from 'jszip';

async function load(path) {
  const bundled = await build({ entryPoints: [path], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const rules = await load('src/data/researchGuidelineRules.ts');
const proposal = (await load('src/data/proposalStructure.ts')).default;
const report = (await load('src/data/reportStructure.ts')).default;
const engine = await load('src/lib/uhpabWritingEngine.ts');
const {specificQuestionLines} = await load('src/lib/researchFormulation.ts');
const {reviewDraft} = await load('src/lib/academicDraftRules.ts');
const {inspectManuscript} = await load('src/lib/manuscriptCorrection.ts');
let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
await check('Preliminary order is shared and removes retired pages', () => {
  for (const [type, structure] of [['proposal', proposal], ['report', report]]) {
    assert.deepEqual(Object.keys(structure.preliminaryPages.sections), rules.preliminaryKeys(type));
    assert.ok(!Object.keys(structure.preliminaryPages.sections).some(key => /commitment|authorization/i.test(key)));
    assert.ok(structure.preliminaryPages.sections.approval);
  }
  assert.equal(Object.keys(report.preliminaryPages.sections).indexOf('abstract'), 9);
});
await check('Appendix order, ethical documents and report-only similarity are correct', () => {
  assert.deepEqual(Object.keys(proposal.appendices.sections), ['tools', 'ethicalRequirements', 'maps', 'pictures', 'informationSheets', 'budget', 'workPlan']);
  assert.deepEqual(Object.keys(report.appendices.sections), ['tools', 'ethicalRequirements', 'maps', 'pictures', 'informationSheets', 'similarityReport']);
});
await check('Training snapshots no longer require title-page supervisor details', () => {
  for (const file of ['uhpab_code.json', 'uhpab_report_guidelines.json', 'uhpab_proposal_guidelines.json']) {
    const rows = JSON.parse(readFileSync(`src/data/${file}`));
    assert.ok(!rows.some(row => /supervisor_commitment|copyright|authorization/.test(row.section_id)));
    const title = rows.find(row => /title_page$|titlePage$/.test(row.section_id));
    assert.ok(!title.rules_and_guidelines.some(rule => /supervisor|qualifications/i.test(rule)));
  }
});
await check('Gemini receives canonical rules and retains approval but not retired sections', () => {
  const prompt = engine.buildUhpabGenerationPrompt({ projectType: 'proposal', sectionKey: 'chapter3', componentId: 'studyDesign', componentLabel: '3.1 Study design' }, 'draft');
  assert.ok(prompt.includes(rules.GUIDELINE_VERSION)); assert.ok(prompt.includes('Supervisor/principal approval remains required'));
  assert.ok(prompt.includes('similarity report')); assert.ok(prompt.includes('distinguish study design'));
});
const context = { projectType: 'report', sectionKey: 'preliminaryPages', componentId: 'abstract', componentLabel: 'Abstract' };
await check('Abstract citations and excessive length are rejected', () => {
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('The study found a gap (WHO, 2024).', context), /Citations/);
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('word '.repeat(301), context), /300-word/);
});
await check('Retired sections and report-only proposal sections are rejected', () => {
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('text', { ...context, componentId: 'supervisorCommitment' }), /not part/);
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('text', { ...context, projectType: 'proposal' }), /report-only/);
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('text', { ...context, sectionKey: 'appendices', componentId: 'workPlan' }), /proposal only/);
});
await check('A quantitative approach alone cannot pass as a design', () => {
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('The study design is quantitative.', { ...context, sectionKey: 'chapter3', componentId: 'studyDesign' }), /actual study design/);
});
await check('Unknown citations are rejected; saved citations are allowed', () => {
  const c = { ...context, sectionKey: 'chapter1', componentId: 'background' };
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('Evidence supports the study (WHO, 2024).', c), /not linked/);
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('According to WHO (2024), evidence supports the study.', c), /not linked/);
  assert.throws(() => engine.normalizeUhpabGeneratedDraft('Evidence supports the study (WHO, 2024; Smith, 2023).', { ...c, knownSources: [{ organization: 'WHO', year: '2024' }] }), /not linked/);
  assert.ok(engine.normalizeUhpabGeneratedDraft('Evidence supports the study (WHO, 2024).', { ...c, knownSources: [{ organization: 'WHO', year: '2024' }] }).includes('WHO'));
});
mkdirSync('tmp', { recursive: true });
await check('Optional general question stays separate without excusing unlabelled extras',()=>{
  const two = 'What barriers were reported?\nWhich supports were available?';
  const general = 'General research question: What influences attendance?';
  assert.deepEqual(specificQuestionLines(general+'\n'+two),two.split('\n'));
  assert.equal(specificQuestionLines(two+'\nWhat else?').length,3);
  assert.deepEqual(reviewDraft('chapter1','researchQuestions','report',general+'\nSpecific research questions:\n'+two),[]);
  const result=inspectManuscript({chapters:{chapter1:{specificObjectives:'To assess attendance.\nTo describe barriers.',researchQuestions:general+'\nWhat barriers were reported?'}}});
  assert.ok(result.some(i=>i.title==='Research questions' && i.blocking && i.after===undefined));
});
await check('Scope review checks time without making labels compulsory',()=>{
  assert.deepEqual(reviewDraft('chapter1','scope','report','The study examined attendance among trainees at Kito School from April to June 2026.'),[]);
  assert.ok(reviewDraft('chapter1','scope','proposal','Content scope: Attendance. Geographical scope: Kito School.').some(s=>s.includes('research period')));
});
await build({ entryPoints: ['src/lib/api.ts'], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: 'tmp/guideline-export.mjs', define:{'import.meta.env':'{}'} });
const { buildTemplateDocx } = await import('../tmp/guideline-export.mjs');
const data = { title: 'FACTORS ASSOCIATED WITH TREATMENT COMPLETION AMONG ADULT PATIENTS AT KIYUMBA HEALTH CENTRE IV, KAMPALA', student: { name: 'QA Student', htin: 'JAN26/U001/001', className: 'Diploma in Nursing' }, chapters: { preliminaryPages: { titlePage: '<p>SUPERVISOR: OLD NAME</p>', supervisorCommitment: '<p>OLD COMMITMENT</p>', ivDedication: '<p>Legacy dedication preserved.</p>' }, chapter1: { statementOfProblem: '<p>Existing research problem preserved.</p>' }, appendices: { consentForm: '<p>Legacy consent preserved.</p>', tools: '<p>Saved questionnaire preserved.</p>' } } };
for (const type of ['proposal', 'report']) await check(`${type} DOCX has corrected structure, numbering and preserved legacy work`, async () => {
  const context = { projectType:type, sectionKey:'chapter1', componentId:'scope', componentLabel:'1.6 Scope of the Study', projectTitle:data.title };
  const scope = engine.getUhpabLocalStarterDraft(context);
  assert.match(scope, type==='proposal' ? /will examine/ : /examined/);
  assert.match(scope, /Geographical scope:.*KIYUMBA HEALTH CENTRE IV/);
  const draft = engine.normalizeUhpabGeneratedDraft(scope.replace('[start month and year]', 'March 2026').replace('[end month and year]', 'May 2026'),context);
  assert.equal((draft.match(/<p>/g)||[]).length,3);
  const blob = await buildTemplateDocx(type, {...data,chapters:{...data.chapters,chapter1:{...data.chapters.chapter1,scope:draft}}});
  const buffer = Buffer.from(await blob.arrayBuffer());
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml').async('string');
  const paragraphs=xml.split('</w:p>').filter(p=>/(Content|Geographical|Time) scope:/.test(p));
  assert.deepEqual(paragraphs.map(p=>p.match(/(Content|Geographical|Time) scope:/)[1]),['Content','Geographical','Time']);
  assert.match(paragraphs[2],/March 2026 to May 2026/);
  assert.ok(!xml.includes('OLD NAME') && !xml.includes('OLD COMMITMENT') && !xml.includes('AUTHORIZATION AND COPYRIGHT'));
  const lines=xml.split('</w:p>').map(line=>line.replace(/<[^>]*>/g,'').trim());
  const approval=lines.indexOf('APPROVAL');
  assert.ok(approval>=0);
  for(const role of ['Supervisor','Principal']){
    const i=lines.indexOf(role,approval+1);
    assert.ok(i>approval,role+' block is missing');
    assert.match(lines[i+1],/^Name: _+$/);
    assert.match(lines[i+2],/^Signature: _+\s+Date: _+$/);
  }
  assert.ok(xml.includes('Existing research problem preserved.') && xml.includes('Legacy consent preserved.'));
  assert.ok(xml.includes('w:fmt="lowerRoman"') && xml.includes('w:fmt="decimal"'));
  assert.equal((xml.match(/<w:sectPr/g) || []).length, 3);
  assert.ok(!xml.includes('w:sz w:val="28"'));
  assert.ok(xml.indexOf('Appendix 1: Data collection tools') < xml.indexOf('Appendix 2: Ethical requirements'));
  if (type === 'proposal') { assert.ok(xml.includes('Proposed budget') && xml.includes('Work plan')); assert.ok(!xml.includes('Similarity index report') && !xml.includes('ABSTRACT')); }
  else { assert.ok(!xml.includes('Proposed budget') && !xml.includes('Work plan')); assert.ok(xml.includes('Similarity index report') && xml.includes('Legacy dedication preserved.')); assert.ok(xml.includes('5.2 Recommendations') && xml.includes('5.4 Implications')); }
  writeFileSync(`tmp/uhpab-${type}-reconciled-qa.docx`, buffer);
});
console.log(`${passed} guideline reconciliation checks passed.`);
