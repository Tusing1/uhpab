import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src', import.meta.url));
const config = { bundle: true, write: false, platform: 'node', format: 'esm', alias: { '@': src } };
await build({ ...config, entryPoints: [src + '/components/research/ResearchSynthesis.tsx'], packages: 'external' });
const { outputFiles } = await build({ ...config, stdin: { resolveDir: src, contents: [
  'export * from "./lib/researchSynthesis";',
  'export { publishAnalysis } from "./lib/responseAnalysis";',
  'export { interpretation } from "./lib/studyData";',
].join('\n') } });
const { publishAnalysis, interpretation, synthesisPreviews, synthesisText, alreadyAppended } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const objective = 'Describe clinic access';
const four = c => synthesisPreviews(c, 'chapter4', 'objectiveFindings');
const five = (c, component = 'discussionOfFindings') => synthesisPreviews(c, 'chapter5', component);
const stages = ['discussionOfFindings', 'conclusions', 'recommendations'];
const html = text => text.split('\n').map(s => '<p>' + s.replace(/&/g, '&amp;') + '</p>').join('');
function project() {
  const measure = 'Access & availability';
  const question = { code: 'Q1', objective, prompt: 'Was access available?', options: ['Yes', 'No'] };
  const rows = [{ label: 'Yes', frequency: 3, percentage: 75 }, { label: 'No', frequency: 1, percentage: 25 }];
  const counts = { rows, valid: 4, missing: 1, total: 5 };
  const summary = interpretation({ ...counts, stats: null, invalid: [] });
  return publishAnalysis({ chapter1: { specificObjectives: objective }, _dataQuestions: [question] },
    [{ ...counts, code: question.code, objective, number: 1, measure, summary }], 'table');
}

function supported() {
  const c = project();
  c.chapter4 = { objectiveFindings: html(synthesisText(four(c)[0])) };
  return c;
}

test('only current analysis and intended chapter/component pairs produce previews', () => {
  assert.deepEqual(four({}), []);
  const c = supported();
  assert.deepEqual(five(c, 'objectiveFindings'), []);
  assert.deepEqual(synthesisPreviews(c, 'chapter4', 'conclusions'), []);
  c._tableFigureRegister[0].rows[0].frequency++;
  assert.deepEqual(four(c), []);
  assert.deepEqual(five(c), []);
  const changed = supported();
  changed.chapter1.specificObjectives = 'A different objective';
  assert.deepEqual(five(changed), []);
});

test('Chapter Four uses the exact interpretation and preserves input; no duplicate append', () => {
  const c = project();
  const before = structuredClone(c);
  const text = synthesisText(four(c)[0], 'Invented action');
  assert.equal(text, 'Objective 1: Access & availability\n' + c._responseAnalysis.findings[0].summary);
  assert.match(text, /4 of 5\. Missing: 1\./);
  assert.match(text, /3 of 4 \(75%\)/);
  assert.deepEqual(c, before);
  assert.equal(synthesisText(four(supported())[0]), '');
});

test('Chapter Five needs the same objective, measure and complete current summary', () => {
  const c = supported();
  const current = c.chapter4.objectiveFindings;
  for (const value of ['', '75%', current.replace('Objective 1', 'Objective 2'),
    current.replace('Access', 'Distance'), current.replace('4 of 5', '4 of 7'),
    current.replace('</p><p>', '</p><p>Objective 2</p><p>')]) {
    c.chapter4.objectiveFindings = value;
    for (const stage of stages) {
      const [preview] = five(c, stage);
      assert.ok(preview.blocked);
      assert.equal(synthesisText(preview, 'Student wording.'), '');
    }
  }
});

test('existing StudyData passages are valid Chapter Four support', () => {
  const c = project();
  c.chapter4 = { results: 'Objective 1 — Access & availability. ' + four(c)[0].summary };
  assert.equal(five(c)[0].blocked, '');
});

test('student supplies interpretation or action, never generated prose or placeholders', () => {
  const c = supported();
  for (const stage of stages) {
    const [preview] = five(c, stage);
    assert.ok(preview.prompt);
    for (const answer of ['', '  ', '[[insert action]]', '<script>bad</script>'])
      assert.equal(synthesisText(preview, answer), '');
    const answer = 'Student wording.';
    const text = synthesisText(preview, answer);
    assert.equal(text, [preview.title, ...(stage === 'discussionOfFindings' ? [preview.summary] : []), answer].join('\n'));
    c.chapter5 = { [stage]: html(text) };
    assert.ok(alreadyAppended(five(c, stage)[0], text));
  }
});

test('only current, located notes appear as reading aids, never automatic claims', () => {
  const c = supported();
  const reference = 'Ali, A. (2022). Synthetic study of access.';
  c._sourcesLibrary = [{ id: 's', title: 'Synthetic study of access', apaReference: reference, notes: 'PRIVATE' }];
  const row = { sourceId: 's', location: 'Table 2', finding: 'Recorded finding' };
  c._literatureNotes = [
    { objective: 'Earlier objective', findings: [{ ...row, finding: 'Stale finding' }] },
    { objective: 'DESCRIBE CARE', findings: [row] },
    { objective: objective.toUpperCase() + '.', findings: [
      row, { ...row, location: 'somewhere' }, { ...row, sourceId: 'removed' }, { ...row, sourceLabel: 'Old label' },
    ], comparison: 'Unverified comparison' },
  ];
  const [preview] = five(c);
  assert.deepEqual(preview.notes, [{ reference, finding: row.finding, location: row.location }]);
  assert.doesNotMatch(synthesisText(preview, 'Student comparison.'), /Recorded finding|Ali|Unverified|PRIVATE/);
  assert.deepEqual(five(c, 'recommendations')[0].notes, []);
  c._sourcesLibrary = [];
  assert.deepEqual(five(c)[0].notes, []);
});
