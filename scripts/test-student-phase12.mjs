import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';

mkdirSync('tmp/phase12-tests',{recursive:true});
const outfile = resolve('tmp/phase12-tests/student.mjs');
await build({stdin:{contents:[
  'export * from "@/lib/studentPlan"', 'export * from "@/lib/projectWritingFlow"',
  'export * from "@/lib/projectReferences"', 'export * from "@/lib/projectSectionNavigation"',
  'export * from "@/components/projects/StudentChecks"','export * from "@/pages/Projects/ProjectEditorContent"'
].join('\n'),resolveDir:process.cwd()},outfile,bundle:true,packages:'external',platform:'node',format:'esm',jsx:'automatic',alias:{'@':resolve('src')}});
const api=await import(pathToFileURL(outfile));
const {studentPlan,savedProgress,citationAudit,mergeActiveWriting,referenceParagraph,replaceReferenceEntry}=api;
const check=(label,fn)=>{fn();console.log('PASS '+label)};
const empty={title:'Example student study',progress:{},chapters:{}};
const sample={...empty,chapters:{chapter2:{introduction:'<p>First study (WHO, 2022).</p>'},references:{content:'<p>Other, S. (2021). Example publication title. Press.</p>'}}};
const ref='World Health Organization. (2022). Example publication about a study. Press.';
const plan=studentPlan(sample,'proposal');
for(const type of ['proposal','report']){
  const model=studentPlan(empty,type);
  check(type+' includes one navigable step for each real component',()=>{
    const ids=new Set();
    for(const {section,component} of model.steps){
      const target={section,component};
      assert.deepEqual(api.projectWritingTarget(type,'?'+new URLSearchParams(target)),target);
      ids.add(section+'.'+component);
    }
    assert.equal(ids.size,model.steps.length);
    assert.equal(ids.has('chapter5.conclusions'),type==='report');
    assert(!ids.has('chapter1.researchObjectives'));
    assert.equal(model.next.section,'chapter1');
    assert.equal(model.reviewed,0);
  });
  check(type+' counts each reviewed section once and ignores stale cached completion',()=>{
    const a=mergeActiveWriting(empty,type,'chapter2','body','<p>Study evidence.</p>',true);
    const data={...a,type,progress:{chapter2:100}};
    assert.equal(studentPlan(data,type).reviewed,1);
    assert.equal(savedProgress(data),Math.round(100/model.steps.length));
    const changed={...data,title:'Another project title'};
    assert.equal(savedProgress(changed),0);
    assert.equal(studentPlan(changed,type).next.status,'Review again');
  });
}
check('Draft, blank HTML and placeholder states cannot inflate self-review',()=>{
  assert.equal(plan.reviewed,0);
  assert.equal(plan.drafted,2);
  const a=mergeActiveWriting(sample,'proposal','references','content','<p>[[Details needed]]</p>',true);
  assert.equal(studentPlan(a,'proposal').next.status,'Check placeholder');
  assert.equal(a.progress.references,0);
  assert.equal(studentPlan({...empty,chapters:{chapter1:{background:'<p>&nbsp;</p>'}}},'proposal').drafted,0);
});
check('A citation issue opens the writing section and leaves the source text alone',()=>{
  assert.equal(plan.missing.length,1);
  assert.equal(plan.missing[0].step.section,'chapter2');
  assert.equal(plan.missing[0].step.component,'introduction');
  assert.equal(plan.audit.unused.length,1);
  assert.equal(sample.chapters.chapter2.introduction,'<p>First study (WHO, 2022).</p>');
});
check('Group aliases, same author in different years and unreadable entries are kept separate',()=>{
  const audit=citationAudit('(WHO, 2022, 2023; Other, 2020)',ref+'\n\nOther, S. (2020). [[Add full source details]]');
  assert.deepEqual(audit.missing.map(c=>c.year),['2023','2020']);
  assert.equal(audit.incomplete.length,1);
  assert.equal(audit.unused.length,0);
});
check('Repeated author-year keys and sources with no detected citation are reported',()=>{
  const audit=citationAudit('WHO (2022)',ref+'\n\n'+ref+'\n\nOther, S. (2020). Example report on student writing.');
  assert.equal(audit.repeated.length,1);
  assert.equal(audit.missing.length,0);
  assert.equal(audit.unused.length,1);
});
check('Reference editing preserves pasted text and refuses ambiguous edits',()=>{
  const pasted='<p><em>Keep this.</em></p>\n', old=referenceParagraph(ref);
  assert.equal(replaceReferenceEntry(pasted+old,ref),pasted);
  assert.equal(replaceReferenceEntry(pasted+old,ref,'A & B <example>'),pasted+referenceParagraph('A & B <example>'));
  assert.match(referenceParagraph('A & B <example>'),/A &amp; B &lt;example&gt;/);
  assert.equal(replaceReferenceEntry(old+old,ref),null);
  assert.equal(replaceReferenceEntry(pasted,ref),null);
});
check('Legacy manuscript field names are visible in the plan',()=>{
  const legacy=studentPlan({...empty,chapters:{chapter2:{literatureReview:'<p>Context from earlier work.</p>'}}},'proposal');
  assert.equal(legacy.steps.find(s=>s.section==='chapter2'&&s.component==='body').status,'Draft');
});
check('Submission checks include human decisions, matching issues and action labels',()=>{
  const next=renderToStaticMarkup(React.createElement(api.NextTask,{plan,open(){}}));
  assert.match(next,/0 of 42 self-reviewed/);
  assert.match(next,/2 of 42 sections filled/);
  const html=renderToStaticMarkup(React.createElement(api.StudentChecks,{plan,open(){}}));
  for(const term of ['No complete matching reference','WHO, 2022','participant identifiers','supervisor','Open references'])assert(html.includes(term));
});
check('Writing stages and reference advice change with the active draft',()=>{
  const render=props=>renderToStaticMarkup(React.createElement(api.ProjectEditorContent,{label:'Introduction',description:'Plan the introduction',currentValue:'',allowCitation:true,evidenceExpected:true,referenceText:ref,checkPrompt:'Check the objectives.',...props}));
  assert.match(render({}),/aria-current="step"[^>]*>1. Plan/);
  const draft=render({isEditing:true,temporaryContent:'<p>See (WHO, 2021).</p>'});
  assert.match(draft,/aria-current="step"[^>]*>2. Write/);
  assert.match(draft,/Check these references/);
  const review=render({currentValue:'<p>See (WHO, 2022).</p>'});
  assert.match(review,/aria-current="step"[^>]*>3. Check/);
  assert.match(review,/Author and year matched/);
  assert.doesNotMatch(review,/Check these references/);
  const cover=render({sectionKey:'preliminaryPages.titlePage',isAutoFilled:true,currentValue:'<p>BY</p><p>[[HTIN]]</p>',onReview:()=>{}});
  assert.match(cover,/Add cover details/);
  assert.doesNotMatch(cover,/Ready to review|review-confirmation/);
  assert.match(render({sectionKey:'preliminaryPages.titlePage',isAutoFilled:true,currentValue:'<p>BY</p><p>TEST-41</p>',onReview:()=>{}}),/review-confirmation/);
});
