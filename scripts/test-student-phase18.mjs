import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {unzipSync, strFromU8} from 'fflate';

// Keep both the test bundle and all six Word files in memory.
const libs = ['api', 'reportDraft', 'projectPersistence', 'academicDraftRules', 'academicMethods'];
const {outputFiles} = await build({
  stdin: {contents: libs.map(n => 'export * from "@/lib/' + n + '"').join('\n'), resolveDir: process.cwd()},
  write: false, bundle: true, format: 'esm', platform: 'node',
  // An in-memory module needs absolute URLs for external packages.
  plugins: [{name: 'external-urls', setup(builder) {
    builder.onResolve({filter: /^(?:[\w-]|@[^/])/}, ({path}) =>
      ({path: import.meta.resolve(path), external: true}));
  }}],
  alias: {'@': resolve('src')}, define: {'import.meta.env': '{}'}, loader: {'.ttf': 'empty'},
});
const a = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

async function wordText(project) {
  const file = await a.buildTemplateDocx(project.type, project);
  const zip = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const xml = strFromU8(zip['word/document.xml']);
  assert.match(xml, /<w:document\b/);
  assert.doesNotMatch(xml, /PrivateTestNote/);
  return xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

{
  const log='<p>C. Session log</p><p>Position: ____ Time: ____:____ Patients ahead: ____ Active rooms: ____</p>';
  const mock=tools=>({type:'proposal',title:'Outpatient visit timing',reviewCopy:true,chapters:{
    appendices:{tools},references:{content:'Example Agency. (2025, May 19). Service notes. https://example.org/notes\n\nTest, J. (2024). A paper. Sample Journal, 11(1), 1-3.'},
    chapter1:{background:'Earlier service notes (Example Agency, 2025).'}
  }});
  const raw=await a.buildTemplateDocx('proposal',mock('<table><tr><th>Code</th><th>Question</th><th>Response options</th></tr><tr><td>EX01</td><td>First visit?</td><td>Yes / No</td></tr></table>'+log));
  const xml=strFromU8(unzipSync(new Uint8Array(await raw.arrayBuffer()))['word/document.xml']);
  assert.match(xml,/Table A1: Clinic session record/);
  assert.match(xml,/w:anchor="manuscript_ref_1"/);
  assert.match(xml,/<w:i\/>[^<]*(?:(?!<\/w:r>).)*Sample Journal, 11<\/w:t>/);
  const filled=await wordText(mock(log.replace('Position: ____','Position: 123')));
  assert.match(filled,/Position: 123/);
  assert.doesNotMatch(filled,/Clinic session record/);
  console.log('PASS journal styling, dated citation link, blank log grid and retained filled observations');
}
// Fictional teaching cases. Each row gives an objective focus, a finding and its numerator.
const cases = [
  {
    id: 'antenatal', topic: 'Early antenatal attendance', population: 'pregnant women',
    site: 'Naluba Hill Health Centre', total: 80, planned: 90,
    rows: [
      ['first trimester attendance', 'attended during the first trimester', 48],
      ['transport barriers to attendance', 'reported high transport costs', 24],
    ],
  },
  {
    id: 'hygiene', topic: 'Hand hygiene practices', population: 'ward nurses',
    site: 'Kisera Valley Hospital', total: 60, planned: 65,
    rows: [
      ['access to soap', 'had access to soap on every shift', 45],
      ['use of hand rub', 'used hand rub before patient contact', 33],
      ['attendance at hygiene training', 'attended hygiene training', 12],
    ],
  },
  {
    id: 'followup', topic: 'Hypertension follow-up', population: 'adult outpatients',
    site: 'Luwala Grove Clinic', total: 120, planned: 135,
    rows: [
      ['missed appointments', 'missed a scheduled appointment', 42],
      ['use of appointment reminders', 'received a reminder by telephone', 78],
    ],
  },
];

const timestamp = '2026-12-10T00:00:00.000Z';
const design = 'Quantitative cross-sectional design';
const plannedMethods = 'Data will be collected using a structured questionnaire.';
const completedMethods = 'Data were collected using a structured questionnaire.';
const reports = new Set();

for (const {id, topic, population, site, planned, total, rows} of cases) {
  const title = topic + ' among ' + population + ' at ' + site;
  const objectives = rows.map(([focus]) => 'To assess ' + focus + ' among ' + population + ' at ' + site + '.');
  const proposal = {
    id, title, type: 'proposal', userId: 'learner', schoolId: 'school',
    createdAt: timestamp, updatedAt: timestamp, progress: a.defaultProjectProgress('proposal'),
    chapters: {
      chapter1: {
        background: 'Local evidence about ' + topic.toLowerCase() + ' remains limited at ' + site + '.',
        specificObjectives: '<ol>' + objectives.map(o => '<li>' + o + '</li>').join('') + '</ol>',
      },
      chapter2: {body: 'The review examines ' + rows.map(([focus]) => focus).join(' and ') + '.'},
      chapter3: {
        studyDesign: 'A quantitative cross-sectional design will be used to assess current practices.',
        sampleSize: 'The target sample size is ' + planned + '.', dataCollection: plannedMethods,
        researchInstruments: 'Structured questionnaire',
      },
      appendices: {budget: 'Questionnaire printing allowance: UGX 45000.'},
      _objectiveCount: rows.length,
      _studyContext: {design, population, setting: site, notes: 'PrivateTestNote'},
      _dataQuestions: objectives.map((objective, i) => ({objective, response: 'single', label: rows[i][0]})),
    },
  };
  const saved = structuredClone(proposal);
  assert.match(a.draftRules('chapter3', 'studyDesign', 'proposal'), /65 words/);
  assert.match(a.draftRules('chapter3', 'studyDesign', 'proposal'), /rationale/);
  assert.deepEqual(a.reviewDraft('chapter1', 'specificObjectives', 'proposal', objectives.join('\n')), []);
  assert.match(a.reviewDraft('chapter3', 'dataCollection', 'proposal', completedMethods).join(), /future tense/);
  const methods = a.academicMethods(proposal.chapters, 'chapter3', 'dataCollection', 'proposal');
  assert.deepEqual(methods.warnings, []);
  assert.equal(methods.findings, false);
  assert.match(methods.prompt, /cannot establish causality/);
  assert.equal(methods.prompt.match(/"items":1/g)?.length, rows.length);
  const before = await wordText(proposal);
  assert.ok(before.includes(site) && before.includes(plannedMethods));
  assert.match(before, /Questionnaire printing allowance/);
  assert.doesNotMatch(before, /CHAPTER FOUR/i);
  console.log('PASS proposal DOCX:', title);

  const report = a.draftFromSavedProposal(proposal, saved, proposal.userId);
  reports.add(report.id);
  assert.equal(report.type, 'report');
  assert.equal(report.chapters._reportOrigin.proposalId, id);
  const chapters = report.chapters;
  assert.deepEqual(chapters.chapter1, saved.chapters.chapter1);
  assert.deepEqual(chapters.chapter4, {});
  assert.deepEqual(chapters.chapter5, {});
  assert.equal(chapters.appendices.budget, undefined);
  chapters.chapter3.studyDesign = 'A quantitative cross-sectional design was used to assess current practices.';
  chapters.chapter3.dataCollection = completedMethods;
  chapters.chapter3.sampleSize = 'Of the planned ' + planned + ', ' + total + ' respondents participated.';
  chapters.chapter4.demographicCharacteristics = 'Of ' + total + ' respondents, ' + total/2 + ' (50%) were aged 25 to 34.';
  const missing = a.academicMethods(chapters, 'chapter5', 'discussionOfFindings', 'report');
  assert.equal(missing.findings, false);
  assert.match(missing.warnings.join(), /Chapter Four/);

  const findings = rows.map(([, result, n]) => n + ' of ' + total + ' (' + (100*n/total) + '%) ' + result + '.');
  chapters.chapter4.objectiveFindings = findings.map(line => '<p>' + line + '</p>').join('');
  chapters.chapter5.conclusions = 'The survey documented ' + rows[0][0] + ' at ' + site + '.';
  const evidence = a.academicMethods(chapters, 'chapter5', 'discussionOfFindings', 'report');
  assert.equal(evidence.findings, true);
  assert.deepEqual(evidence.warnings, []);
  const review = text => a.reviewMethods(chapters, 'chapter5', 'discussionOfFindings', 'report', text);
  for (const line of findings) {
    assert.ok(evidence.prompt.includes(line), line);
    assert.deepEqual(review(line), []);
    assert.match(review(line.replace(/\d+%/, '99%')).join(), /Unsupported figures/);
    assert.match(review(line.replace('of ' + total, 'of ' + planned)).join(), /Unsupported figures/);
    assert.ok(!before.includes(line));
  }
  assert.match(a.reviewDraft('chapter3', 'dataCollection', 'report', plannedMethods).join(), /past tense/);
  assert.match(a.reviewDraft('preliminaryPages', 'abstract', 'report', 'word '.repeat(301)).join(), /300 words/);
  assert.match(a.reviewDraft('chapter1', 'background', 'report', '1.1 Background\n' + (title + '. ').repeat(3)).join(), /heading.*repeated/i);
  const after = await wordText(report);
  assert.ok(after.includes(site) && after.includes(completedMethods));
  assert.match(after, /CHAPTER FOUR/i);
  assert.doesNotMatch(after, /Questionnaire printing allowance|Data will be collected/);
  for (const line of findings) assert.ok(after.includes(line), line);
  assert.deepEqual(proposal, saved);
  console.log('PASS conversion, Chapter Four figures and report DOCX:', title);
}
assert.equal(reports.size, cases.length);
console.log('PASS Phase 18: 3 proposal conversions, 6 DOCX exports');
