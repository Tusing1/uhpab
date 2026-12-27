import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

await build({
  entryPoints: ['src/pages/Dashboard.tsx'], outfile: 'tmp/dashboard-render-qa.mjs',
  bundle: true, packages: 'external', platform: 'node', format: 'esm', jsx: 'automatic',
  alias: { '@': resolve('src') },
  external: ['react', 'react/jsx-runtime', 'react-router-dom'],
  plugins: [{ name: 'dashboard-fixtures', setup(build) {
    build.onResolve({ filter: /^@\/(contexts\/(AuthContext|ProjectContext)|lib\/documentAnalysisStore|components\/layout\/DashboardLayout)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    build.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents:
      path.endsWith('AuthContext') ? 'export const useAuth=()=>({user:globalThis.dashboardFixture.user});' :
        path.endsWith('ProjectContext') ? 'export const useProjects=()=>globalThis.dashboardFixture;' :
          path.endsWith('documentAnalysisStore') ? 'export const listAnalysisRecords=async()=>[];' :
            'export default function Layout({children}){return children;}', loader: 'js' }));
  } }],
});
const { default: Dashboard } = await import(pathToFileURL(resolve('tmp/dashboard-render-qa.mjs')));
const render = (overrides = {}) => {
  globalThis.dashboardFixture = { user: { id: 'qa', name: 'Student' }, projects: [], isLoading: false, ...overrides };
  return renderToStaticMarkup(React.createElement(StaticRouter, { location: '/dashboard' }, React.createElement(Dashboard)));
};
const project = (id, updatedAt, progress) => ({ id, title: `Research ${id}`, type: 'proposal', updatedAt,
  progress: { chapter1: progress, chapter2: progress, chapter3: progress, appendices: progress }, chapters: {} });

assert.match(render(), /Find my research topic/);
assert.match(render(), /I already have a topic/);
console.log('PASS First-time students get topic generation and an existing-topic alternative');
assert.match(render({ user: { id: 'qa', researchTopic: 'An existing topic' } }), /Start my proposal/);
assert.doesNotMatch(render({ user: { id: 'qa', researchTopic: 'An existing topic' } }), /Find my research topic/);
console.log('PASS A saved topic leads directly to starting a proposal');
const working = render({ projects: [project('older', '2026-09-01', 25), project('recent', '2026-10-18', 40)] });
assert.match(working, /Continue writing/);
const chapters = html => [...html.matchAll(/href="\/projects\/([^"/]+)\/edit\?section=(chapter\d+)&amp;component=introduction"/g)]
  .map(([,id,chapter]) => id + '/' + chapter);
assert.deepEqual(chapters(working), ['recent/chapter1','recent/chapter2','recent/chapter3']);
assert.deepEqual(chapters(render({ projects: [{...project('report','2026-10-18',30), type:'report'}] })),
  [1,2,3,4,5].map(n => 'report/chapter' + n));
assert.deepEqual(chapters(render({ projects: [project('stale','2026-10-18',30)], loadError:'Offline' })), []);
assert.deepEqual(chapters(render()), []);
console.log('PASS Chapter shortcuts target only the active manuscript, with additional chapters for reports');
assert.match(working, /40% self-reviewed/);
assert.ok(working.indexOf('Research recent') < working.indexOf('Research older'));
assert.equal((working.match(/>Continue writing</g) || []).length, 1);
console.log('PASS Active research is prioritised with one primary continue action');
assert.match(render({ projects: [project('done', '2026-10-18', 100)] }), /Open my project/);
assert.doesNotMatch(render({ projects: [project('done', '2026-10-18', 100)] }), /Continue writing/);
console.log('PASS Completed projects are opened rather than presented as unfinished');
assert.match(render({ isLoading: true }), /Loading your research/);
assert.doesNotMatch(render({ isLoading: true }), /Find my research topic/);
console.log('PASS Loading does not briefly show the wrong next action');
for (const removed of ['Command center', 'Workspace status', 'Human review', 'Originality check', 'Full access']) assert.ok(!working.includes(removed));
assert.match(working, /href="\/projects\?view=archive"/);
assert.match(working, /Check structure and missing sections/);
assert.match(working, /No grade is given/);
assert.doesNotMatch(working, /practice marking/i);
console.log('PASS Saved reviews stay reachable and structural feedback does not promise a grade');
assert.match(render(), /research-notebook\.webp/);
assert.doesNotMatch(working, /research-notebook\.webp/);
assert.doesNotMatch(working, /research-paper/);
assert.equal(working.split('Research recent').length-1, 1);
assert.match(working, /href="\/projects\/recent\/edit"/);
assert.match(working, /href="\/projects\/recent"/);
assert.match(working, /href="\/projects\/older"/);
const saved = { ...project('draft','2026-12-13',20), chapters: { _activeWritingStep: {section:'chapter2',component:'introduction'} } };
assert.match(render({projects:[saved]}), /Resume at <strong>2.0 Introduction/);
assert.doesNotMatch(render({projects:[{...saved,chapters:{_activeWritingStep:{section:'bad',component:'unknown'}}}]}),/Resume at/);
assert.match(render({projects:[{...saved,type:'report'}]}),/Resume at/);
assert.match(render({projects:[project('done','2026-12-13',100),saved]}),/Continue writing/);
console.log('PASS One active title, validated resume cues, project overview and other projects stay reachable');

await build({
  entryPoints: ['src/components/layout/DashboardLayout.tsx'], outfile: 'tmp/dashboard-layout-qa.mjs',
  bundle: true, packages: 'external', platform: 'node', format: 'esm', jsx: 'automatic', alias: { '@': resolve('src') },
  plugins: [{ name: 'role-fixtures', setup(build) {
    build.onResolve({ filter: /^@\/components\/school\/SchoolNotice$/ }, args => ({ path: args.path, namespace: 'school' }));
    build.onLoad({ filter: /.*/, namespace: 'school' }, () => ({ contents: 'export const SchoolNotice=()=>null;' }));
    build.onResolve({ filter: /^@\/lib\/manuscriptReview$/ }, args => ({ path: args.path, namespace: 'alerts' }));
    build.onLoad({ filter: /.*/, namespace: 'alerts' }, () => ({ contents: 'export const useReviewAlerts=()=>({data:[]});' }));
    build.onResolve({ filter: /^@\/(contexts\/AuthContext|lib\/runtimeConfig)$/ }, args => ({ path: args.path, namespace: 'role' }));
    build.onLoad({ filter: /.*/, namespace: 'role' }, ({ path }) => ({ loader: 'js', contents: path.endsWith('runtimeConfig') ? 'export const isSupabaseConfigured=false;' : `export const useAuth=()=>({
      user:globalThis.dashboardFixture.user,logout:async()=>{},
      isPremium:()=>globalThis.dashboardFixture.user.role==='premium',
      isSchoolAdmin:()=>globalThis.dashboardFixture.user.role==='school-admin',
      isSchoolSupervisor:()=>globalThis.dashboardFixture.user.role==='school-supervisor',
      isSchoolStudent:()=>globalThis.dashboardFixture.user.role==='school-student'
    });` }));
  } }],
});
const { default: Layout } = await import(pathToFileURL(resolve('tmp/dashboard-layout-qa.mjs')));
const renderLayout = (role = 'free', location = '/dashboard') => {
  globalThis.dashboardFixture = { user: { id: 'qa', name: 'QA Student', email: 'qa@example.invalid', role } };
  return renderToStaticMarkup(React.createElement(StaticRouter, { location }, React.createElement(Layout, null, 'Workspace')));
};
const compact = renderLayout();
assert.match(compact, /href="\/guidelines"/);
assert.match(compact, /href="\/feedback"/);
globalThis.window = { localStorage: { getItem: key => key === 'uhpab-sidebar-default' ? 'expanded' : null } };
const navigation = renderLayout();
assert.match(navigation, /<details><summary[^>]*>Guidance/);
assert.match(navigation, /<details><summary[^>]*>Help/);
assert.match(renderLayout('free','/guidelines'), /<details open=""><summary[^>]*>Guidance/);
assert.match(renderLayout('free','/feedback'), /<details open=""><summary[^>]*>Help/);
delete globalThis.window;
console.log('PASS Optional sidebar groups open automatically for the current page');
assert.ok(navigation.indexOf('aria-label="Settings"') > navigation.indexOf('aria-label="Start here"'));
assert.ok(navigation.indexOf('aria-label="Account menu"') > navigation.indexOf('aria-label="Settings"'));
for (const removed of ['Today', 'Human review', 'Originality check', 'Improve writing']) assert.ok(!navigation.includes(removed));
for (const label of ['My research work', 'Marking guide', 'Improve my writing', 'Polish wording', 'Check source use']) assert.ok(navigation.includes(`aria-label="${label}"`));
assert.ok(!navigation.includes('lg:w-20'));
console.log('PASS Labelled writing/review/guidance navigation keeps Settings and account at the bottom');
for (const [role, route] of [['school-admin', '/school-dashboard'], ['school-supervisor', '/supervisor-students'], ['school-student', '/student-workspace']]) {
  assert.ok(renderLayout(role).includes(`href="${route}"`));
}
console.log('PASS School administrator, supervisor and student workspaces remain reachable');

// Static visual fixtures exercise long real-world titles without changing a
// student's browser storage, profile or saved projects.
const title = 'FACTORS ASSOCIATED WITH TREATMENT COMPLETION AMONG DRUG-SENSITIVE TUBERCULOSIS PATIENTS AT KIYUMBA HEALTH CENTRE IV, KAMPALA';
for (const [scenario, topic, fixtureProjects] of [
  ['active', undefined, [{ ...project('active', '2026-10-18', 40), title }]],
  ['saved-topic', title, []],
]) {
  globalThis.dashboardFixture = { user: { id: 'qa', name: 'QA Student', role: 'free', researchTopic: topic }, projects: fixtureProjects, isLoading: false };
  const content = renderToStaticMarkup(React.createElement(StaticRouter, { location: '/dashboard' }, React.createElement(Layout, null, React.createElement(Dashboard))));
  writeFileSync(`tmp/dashboard-${scenario}-qa.html`, `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dashboard visual QA</title><link rel="stylesheet" href="/src/index.css?direct"></head><body>${content}</body></html>`);
}
console.log('PASS Long-title visual fixtures generated without changing user data');
