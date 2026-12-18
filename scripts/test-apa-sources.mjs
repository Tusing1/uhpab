import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
mkdirSync('tmp/sources-checks',{recursive:true});
async function bundle(src){
  const outfile=resolve('tmp/sources-checks/'+src.split('/').pop().split('.')[0]+'.mjs');
  await build({entryPoints:[src],bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',define:{'import.meta.env':'{}'},outfile,alias:{'@':resolve('src')}});
  return import(pathToFileURL(outfile));
}
const pub=await bundle('src/lib/publicStudies.ts'),apa=await bundle('src/lib/apaEvidence.ts');
const chapter=await bundle('src/lib/chapterWorkspace.ts'),flow=await bundle('src/lib/projectWritingFlow.ts');
const draft=await bundle('src/lib/assistedChapterDraft.ts'),ui=await bundle('src/components/research/StudyFinder.tsx');
const notes=await bundle('src/lib/proposalNotes.ts'), engine=await bundle('src/lib/uhpabWritingEngine.ts');
const authors=['Kato','Okello','Apio'].map(lastName=>({lastName,initials:'JD'}));
const fixture={title:'Hand hygiene among nurses in Uganda.',abstractText:'Methods: We interviewed nurses at facilities in Uganda. Results: Nurses reported that water shortages prevented handwashing during 30% of night shifts. Conclusions: Action is needed.',source:'MED',id:'99999998',pubYear:'2024',doi:'10.12345/SYNTHETIC',authorList:{author:authors},journalInfo:{journal:{title:'Example Journal'},volume:'7',issue:'2'},pageInfo:'41-52'};
const title='Factors associated with handwashing among nurses at Private Example Hospital, Uganda';
const terms=pub.topicPhrases(title);
assert(terms.includes('hand hygiene'));
const requests=[];
const studies=await pub.searchStudies(terms,async (url,options)=>{
  requests.push(url);assert.doesNotMatch(url,/private|example|hospital|nurses/i);
  assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
  return Response.json({resultList:{result:[fixture,fixture]}});
});
assert.equal(studies.length,1);assert.equal(requests.length,3);
const s=studies[0];
assert.equal(s.citationText,'(Kato et al., 2024)');
assert.equal(s.apaReference,'Kato, J. D., Okello, J. D., & Apio, J. D. (2024). Hand hygiene among nurses in Uganda. Example Journal, 7(2), 41–52. https://doi.org/10.12345/synthetic');
assert.equal(pub.publishedStudy({...fixture,authorList:{author:authors.slice(0,2)}},terms).citationText,'(Kato & Okello, 2024)');
assert.equal(pub.publishedStudy({...fixture,doi:'',authorList:{author:authors.slice(0,1)}},terms).url,'https://pubmed.ncbi.nlm.nih.gov/99999998/');
for(const change of [{abstractText:''},{pubYear:'2099'},{pubYear:'2000'},{authorList:{}},{isRetracted:'Y'},{pubTypeList:{pubType:['Retracted Publication']}},{source:'PPR'},{title:'Study protocol: Handwashing.'}]){
  assert.equal(pub.publishedStudy({...fixture,...change},terms),null);
}
assert.equal(pub.publishedStudy(fixture,['malaria']),null);
assert.deepEqual(pub.topicPhrases('Confidential project at Jane Facility'),[]);
assert.equal(apa.usableStudy(s),true);
const good='<p>Handwashing among nurses depends on the availability of water. In Uganda, water shortages prevented nurses from washing their hands during 30% of night shifts (Kato et al., 2024).</p>';
for(const change of [good.replace('30%','90%'),good.replace('Kato','Kizza'),good.replace('et al.','& Other'),good.replace(s.citationText,'[citation needed]'),good.replace(s.citationText,''),good+'<p>Prevalence was 55%.</p>','<p>Most mothers ate fruit (Kato et al., 2024).</p>']){
  assert.throws(()=>apa.checkedAttribution(change,studies),/withheld/);
}
assert.throws(()=>apa.checkedAttribution(good,[s,{...s,id:'else',apaReference:s.apaReference.replace('synthetic','other')}]),/ambiguous/);
const w=chapter.newChapterWorkspace('example','proposal','chapter2',title,['introduction','body']);
w.context.objectives='To identify individual factors.\nTo establish facility factors.';
w.context.additional='private notes';
const run=(workspace,id,answer)=>draft.assistedChapterDraft(workspace,id,'draft',{
  search:async phrases=>{assert.deepEqual(phrases,terms);return studies},
  research:async()=>{throw Error('Unexpected Google request')},
  generate:async prompt=>{assert.match(prompt,/Kato et al., 2024/);assert.doesNotMatch(prompt,/\[citation needed\]/);assert(prompt.length<=32000);return answer}
});
const outcome=await run(w,'introduction',good);
assert.equal(outcome.cited[0].id,s.id);
assert.equal(w.sources.length,0);
const original={title,chapters:{},progress:{}};
const accepted=flow.updateProjectStudyWorkspace(original,outcome.workspace);
const next=flow.mergeActiveWriting(accepted,'proposal','chapter2','introduction',outcome.text,false);
assert.match(next.chapters.references.content,/<em>Example Journal, 7<\/em>/);
const api=await bundle('src/lib/api.ts');
const {default:JSZip}=await import('jszip');
const file=await api.buildTemplateDocx('proposal',next);
const zip=await JSZip.loadAsync(await file.arrayBuffer());
const xml=await zip.file('word/document.xml').async('string');
assert.match(xml,/Kato et al., 2024/);
assert.match(xml,/Example Journal/);
assert.match(xml,/10\.12345\/synthetic/);
assert.doesNotMatch(xml,/Abstract mentions Uganda/);
const again=flow.mergeActiveWriting(next,'proposal','chapter2','body',good,false);
assert.equal(again.chapters.references.content,next.chapters.references.content);
const report=flow.mergeActiveWriting(accepted,'report','chapter5','discussionOfFindings',good,false);
assert.equal(report.chapters.references.content,next.chapters.references.content);
assert.equal(flow.mergeActiveWriting(accepted,'proposal','chapter2','introduction','Uncited text.',false).chapters.references,undefined);
const c1=chapter.newChapterWorkspace('example','proposal','chapter1',title,['background','statementOfProblem']);
for (const [workspace,id] of [[c1,'background'],[c1,'statementOfProblem'],[w,'body']]) {
  const result=await run(workspace,id,good);
  assert.equal(result.cited.length,1);
  await assert.rejects(run(workspace,id,'<p>Unsupported [citation needed].</p>'));
}
let calls=0;
for(const search of [async()=>[],async()=>{throw Error('offline')}]){
  await assert.rejects(draft.assistedChapterDraft(w,'introduction','draft',{search,research:async()=>{},generate:async()=>{calls++;return good}}),/Draft withheld/);
}
assert.equal(calls,0);
assert.deepEqual(await apa.prepareStudies(title,'introduction',studies,[],async()=>{calls++;return []}),studies);
assert.equal(calls,0);
const html='<p>Water shortages limited handwashing [citation needed].</p><p>Water shortages limited handwashing [citation needed].</p>';
const claims=ui.reviewClaims(html);
assert.equal(claims.length,2);
assert.equal(html.slice(claims[1].start,claims[1].end),'[citation needed]');
assert.deepEqual(ui.reviewClaims(good).filter(c=>c.marked),[]);
assert.equal(engine.sectionCitationPolicy('chapter1','specificObjectives'),'none');
assert.equal(engine.sectionCitationPolicy('chapter5','discussionOfFindings'),'evidence');
assert(notes.notesPrompt(notes.proposalGroups[1],title,'notes').includes('APA'));
console.log('PASS Phase 39: public queries, exclusions, author lists, abstracts, numbers, evidence, cost guard, old drafts, APA matching, references and duplicates.');
