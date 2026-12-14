import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {unzipSync, strFromU8} from 'fflate';

// Keep both the test bundle and all six Word files in memory.
const libs = ['api', 'researchInstrument', 'manuscriptContent'];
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

const objectives = ['Describe travel time & cost.', 'Explore access to classes.'];
const instructions = 'The purpose is to understand travel to school.\nParticipation is voluntary. You may skip questions or stop.\nDo you consent? Yes / No. If no, do not continue.';
const question = (id, objective, text, response = 'text', options = []) => ({id, objective, text, response, options});
const questionnaire = {
  version: 1, kind: 'questionnaire', instructions, objectiveSignature: 'private-alignment-marker',
  questions: [
    question('a', 1, 'How many minutes did the last trip take?', 'number'),
    question('b', 0, 'Which class do you attend?', 'single', ['Year 1', 'Year 2']),
    question('c', 1, 'What costs did you pay?', 'multiple', ['Fare & luggage', 'Other (specify)', 'None']),
    question('d', 2, 'How did travel affect attendance?'),
  ],
};
const interview = {
  ...questionnaire, kind: 'interview', instructions: instructions.replace('Yes / No', '[ ] Yes   [ ] No'),
  questions: [
    question('e', 1, 'Describe your last journey.'),
    question('f', 2, 'What would make attending easier?'),
  ],
};

async function unpack(blob) {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = strFromU8(files['word/document.xml']);
  assert.match(xml, /Times New Roman/);
  assert.match(xml, /w:sz w:val="24"/);
  assert.match(xml, /w:line="480"/);
  assert.match(xml, /w:w="11906"/);
  assert.match(xml, /w:h="16838"/);
  assert.match(xml, /w:hanging="440"/);
  assert.doesNotMatch(xml, /private-alignment-marker/);
  // Compare visible Word text, not XML run boundaries.
  const text = a.manuscriptPlainText(xml.replace(/<w:br\b[^>]*\/>|<\/w:p>/g, ' ').replace(/<[^>]*>/g, ''));
  return {files, xml, text};
}

for (const instrument of [questionnaire, interview]) {
  const original = structuredClone(instrument);
  const html = a.instrumentHtml(instrument, objectives);
  const clean = a.cleanManuscriptSection(html, 'Appendix 1: Data collection tools', 'appendices', 'tools');
  assert.deepEqual(clean.problems, []);
  assert.doesNotMatch(html, /<table|<input|<script|private-alignment-marker/i);
  const plain = a.manuscriptPlainText(clean.html);
  assert.equal(plain, a.manuscriptPlainText(html));
  assert.equal(plain.match(/\[ \] Yes/g)?.length, 1);
  assert.equal(plain.match(/\[ \] No\b/g)?.length, 1);
  assert.ok(plain.indexOf('[ ] No') < plain.indexOf('Section A.'));
  assert.ok(plain.includes('Objective 1: ' + objectives[0]));
  assert.ok(plain.includes('Objective 2: ' + objectives[1]));
  const guide = instrument.kind === 'interview';
  if (guide) {
    assert.match(plain, /Section A\. Objective 1:.*1\. Describe your last journey\./);
    assert.doesNotMatch(plain, /Tick one|Tick all|Respondent characteristics/);
    assert.equal(plain.match(/Interviewer notes:/g)?.length, 2);
    assert.equal(plain.match(/\.{80,}/g)?.length, 10);
  } else {
    assert.match(plain, /Section A\. Respondent characteristics 1\. Which class.*Tick one option\. \[ \] Year 1 \[ \] Year 2/);
    assert.match(plain, /Section B\. Objective 1:.*2\. How many minutes.*Number: \.{20,}/);
    assert.match(plain, /3\. What costs.*Tick all that apply\. \[ \] Fare & luggage \[ \] Other \(specify\) \.{20,} \[ \] None \(tick this option only\)/);
    assert.match(plain, /Section C\. Objective 2:.*4\. How did travel.*Response: \.{80,} \.{80,}/);
  }
  const standalone = await unpack(await a.buildInstrumentDocx(instrument, objectives));
  assert.match(strFromU8(standalone.files['word/styles.xml']), /<w:keepLines\s*\/>/);
  const title = guide ? 'Interview guide' : 'Questionnaire';
  assert.equal(standalone.text, plain.replace(title, title.toUpperCase() + ' - DRAFT'));
  assert.doesNotMatch(standalone.xml, /<w:tbl\b/);
  assert.match(strFromU8(standalone.files['word/footer1.xml']), /PAGE.*NUMPAGES/s);
  for (const type of ['proposal', 'report']) {
    const project = {title: 'Travel and attendance at Lakeview College', type, chapters: {appendices: {tools: html}}};
    const embedded = await unpack(await a.buildTemplateDocx(type, project));
    assert.ok(embedded.text.includes('Appendix 1: Data collection tools ' + plain));
    assert.equal(embedded.text.split(plain).length, 2);
    assert.doesNotMatch(embedded.text, /QUESTIONNAIRE - DRAFT|INTERVIEW GUIDE - DRAFT/);
  }
  assert.deepEqual(instrument, original);
  console.log('PASS', title, 'HTML, standalone DOCX, proposal and report appendices');
}

const unsafe = '<script>unsafe()</script> & "quoted"';
const sample = structuredClone(questionnaire);
sample.instructions += '\n' + unsafe;
sample.questions[0].text = unsafe;
sample.questions[1].options[0] = unsafe;
const escaped = a.instrumentHtml(sample, [unsafe, objectives[1]]);
assert.doesNotMatch(escaped, /<script>/);
assert.equal(escaped.match(/&lt;script&gt;/g)?.length, 4);
assert.equal(a.manuscriptPlainText(escaped).split(unsafe).length, 5);
console.log('PASS escaped instructions, objectives, questions and choices');

const longForm = structuredClone(questionnaire);
const choices = Array.from({length: 12}, (_, i) => 'Route ' + (i + 1) + ': ' + 'via the market '.repeat(18) + 'to school');
longForm.questions = Array.from({length: 30}, (_, i) =>
  question(String(i), i < 15 ? 1 : 2, 'Which route did you take on day ' + (i + 1) + '?', 'single', choices));
const longHtml = a.instrumentHtml(longForm, objectives);
const longBody = a.cleanManuscriptSection(longHtml, 'Data collection tools', 'appendices', 'tools');
assert.deepEqual(longBody.problems, []);
const longWord = await unpack(await a.buildInstrumentDocx(longForm, objectives));
assert.equal(longWord.text.match(/Tick one option\./g)?.length, 30);
assert.equal(longWord.text.match(/\[ \] Route /g)?.length, 360);
assert.equal(longWord.text, a.manuscriptPlainText(longBody.html).replace('Questionnaire', 'QUESTIONNAIRE - DRAFT'));
console.log('PASS 30 questions with 12 long choices each');
