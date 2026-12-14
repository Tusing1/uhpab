import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const outdir = resolve('tmp/student-navigation-qa');
await mkdir(outdir, { recursive: true });
await build({ entryPoints: ['src/lib/projectSectionNavigation.ts', 'src/lib/projectWorkspaceNavigation.ts', 'src/lib/projectReferences.ts', 'src/lib/projectWritingFlow.ts'], outdir,
  bundle: true, platform: 'node', format: 'esm', packages: 'external', alias: { '@': resolve('src') } });
const { projectSectionLinks, projectWritingTarget } = await import(pathToFileURL(resolve(outdir, 'projectSectionNavigation.js')));
const { projectReferenceCount } = await import(pathToFileURL(resolve(outdir, 'projectReferences.js')));
const { writingSections } = await import(pathToFileURL(resolve(outdir, 'projectWritingFlow.js')));
let passed = 0;
const check = (name, run) => { run(); passed++; console.log(`PASS ${name}`); };
const project = { id: 'synthetic-student-nav', type: 'proposal' };
const resume = { section: 'chapter1', component: 'background' };
const {projectWorkspaceLinks}=await import(pathToFileURL(resolve(outdir,'projectWorkspaceNavigation.js')));
check('Proposal and report workspaces open their own defence type without leaking the review ID',()=>{
  for(const type of ['proposal','report']){
    const links=projectWorkspaceLinks({...project,type},'a'.repeat(64));
    assert.deepEqual(links.map(l=>l.area),['overview','write','sources','review','defence']);
    assert.equal(links[4].to,'/defence-slides?'+(type==='report'?'report':'project')+'='+project.id);
    assert.ok(links.slice(0,4).every(l=>l.to.includes('reviewInput=')));
  }
});

check('An empty proposal has all six required navigation groups without needing saved chapters', () => {
  assert.deepEqual(projectSectionLinks(project).map(link => link.section), ['preliminaryPages', 'chapter1', 'chapter2', 'chapter3', 'references', 'appendices']);
});
check('Reports expose findings and discussion as well as the shared groups', () => {
  const links = projectSectionLinks({ ...project, type: 'report' });
  assert.equal(links.length, 8);
  for (const section of ['chapter4', 'chapter5']) assert.ok(links.some(link => link.section === section));
});
check('Every generated link resolves to an allowed component for that document type', () => {
  for (const type of ['proposal', 'report']) for (const link of projectSectionLinks({ ...project, type })) {
    const url = new URL(link.to, 'https://example.invalid');
    assert.equal(url.pathname, `/projects/${project.id}/edit`);
    assert.deepEqual(projectWritingTarget(type, url.search), { section: link.section, component: link.component });
  }
});
check('Explicit section selection takes precedence without modifying the saved resume point', () => {
  const before = JSON.stringify(resume);
  assert.deepEqual(projectWritingTarget('proposal', '?section=chapter2', resume), { section: 'chapter2', component: 'introduction' });
  assert.equal(JSON.stringify(resume), before);
});
check('A plain editor or Sources link retains the valid saved resume point', () => {
  for (const query of ['', '?open=sources']) assert.deepEqual(projectWritingTarget('proposal', query, resume), resume);
});
check('Unknown, prototype, retired and wrong-document URL targets fall back to saved work', () => {
  for (const query of ['?section=chapter4', '?section=chapter5', '?section=__proto__', '?section=constructor', '?section=toString', '?section=chapter1&component=__proto__', '?section=preliminaryPages&component=copyright', '?section=chapter1&component=researchObjectives', '?section=chapter1&component=%3Cscript%3E', '?section=chapter1&component=']) {
    assert.deepEqual(projectWritingTarget('proposal', query, resume), resume, query);
  }
});
check('Invalid saved targets cannot become a fallback destination', () => {
  for (const saved of [null, [], 'chapter1', {}, { section: '__proto__', component: 'content' }, { section: 'chapter1' }, { section: 'chapter1', component: 'missing' }]) {
    assert.equal(projectWritingTarget('proposal', '', saved), null);
  }
});
check('References and appendices resolve to their actual single-content or structured section', () => {
  assert.deepEqual(projectWritingTarget('proposal', '?section=references'), { section: 'references', component: 'content' });
  assert.deepEqual(projectWritingTarget('proposal', '?section=appendices'), { section: 'appendices', component: 'tools' });
  assert.deepEqual(projectWritingTarget('report', '?section=references'), { section: 'references', component: 'content' });
  for (const type of ['proposal', 'report']) assert.equal(writingSections(type, 'references')[0][0], 'content');
});
check('Unsafe project identities never become section links', () => {
  for (const id of ['', 'a/b', '//outside', 'x?project=other']) assert.deepEqual(projectSectionLinks({ ...project, id }), []);
});
const first = 'Demonstration Training School. (2026). Synthetic navigation exercise. Test-only fixture.';
const second = 'Test Author. (2025). Another synthetic entry.';
check('Plain-text and HTML references are counted even with absent or empty structured items', () => {
  assert.equal(projectReferenceCount({ content: first }), 1);
  assert.equal(projectReferenceCount({ content: `<p>${first}</p><p>${second}</p>`, items: [] }), 2);
  assert.equal(projectReferenceCount({ content: `${first}\n\n${second}` }), 2);
});
check('Wrapped reference lines stay one entry and headings are not counted', () => {
  assert.equal(projectReferenceCount({ content: `REFERENCES\n\n${first}\nhttps://example.invalid/test` }), 1);
  assert.equal(projectReferenceCount({ content: '<h1>REFERENCES</h1><p></p>' }), 0);
});
check('Structured items and manuscript copies are deduplicated without dropping additional entries', () => {
  assert.equal(projectReferenceCount({ content: `<p>${first}</p>`, items: [{ reference: first }, { reference: second }] }), 2);
  assert.equal(projectReferenceCount({ items: [{ reference: first }, { reference: first }, null, {}, { reference: 42 }] }), 1);
  for (const value of [null, undefined, [], '', { items: 'invalid' }]) assert.equal(projectReferenceCount(value), 0);
});

const setup = await readFile('src/pages/Projects/NewProject.tsx', 'utf8');
check('Setup labels two required steps and clearly separates optional assessment', () => {
  assert.match(setup, /Step \$\{step\} of 2/);
  assert.match(setup, /Optional topic assessment/);
  assert.match(setup, /Assess topic \(optional\)/);
  assert.doesNotMatch(setup, /Step \{step\} of 4/);
});
const overview = await readFile('src/pages/Projects/ProjectView.tsx', 'utf8');
check('Overview does not hide section links when saved content is empty', () => {
  assert.match(overview, /projectSectionLinks\(projectData\)\.map/);
  assert.match(overview, /<Link key=\{section\} to=\{to\}/);
  assert.doesNotMatch(overview, /Object\.keys\(projectData.chapters\)\.length > 0/);
  assert.ok(overview.indexOf('id="research-content-heading"') < overview.indexOf('<CardTitle>Project details'));
  assert.match(overview, /<NextTask plan=\{plan\}/);
  assert.match(overview, /self-reviewed sections/);
});
const editor = await readFile('src/pages/Projects/ProjectEdit.tsx', 'utf8');
check('URL entry remains inside the one-time project load, not an unsaved-edit reset', () => {
  assert.match(editor, /if \(loadedProject.current !== project.id\) \{\s*loadedProject.current = project.id;\s*const entry = projectWritingTarget/);
  assert.match(editor, /if \(loadedProjectRevision.current === revision\) return;/);
});
const roadmap = await readFile('src/pages/GettingStarted.tsx', 'utf8');
check('Personal upgrade messaging excludes school roles without changing access checks', () => {
  assert.match(roadmap, /!hasPremiumAccess && !schoolAdmin && !schoolSupervisor && !isSchoolStudent\(\)/);
  assert.match(roadmap, /showPersonalUpgrade &&/);
  assert.match(roadmap, /if \(isSupabaseConfigured && \(schoolAdmin \|\| schoolSupervisor\)\) return <SchoolConnectionUnavailable/);
});
console.log(`${passed} student-navigation groups passed. Synthetic data only; no real-student usability claim.`);
