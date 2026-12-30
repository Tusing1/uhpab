import {build} from "esbuild";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
// Build first, then supply a local playwright-core directory if not installed here.
// Providers are replaced before bundling; no account, service, or live feedback is used.
const {chromium}=await import(process.argv[2]?pathToFileURL(resolve(process.argv[2],'index.mjs')):'playwright-core');
const app=await build({stdin:{contents:`
import React from "react";
import { createRoot } from "react-dom/client";
import {SectionCorrection} from "@/components/projects/SectionCorrection";
import {ManuscriptDownload} from "@/components/projects/ManuscriptDownload";
import {FeedbackContext} from "@/contexts/feedbackContextValue";
import {MemoryRouter} from "react-router-dom";
import PracticePage from "@/pages/Projects/PracticePage";
import {studentPlan} from "@/lib/studentPlan";
const ctx={type:"report",section:"chapter3",id:"studySetting",refs:"",notes:"",sources:[],html:"<p>The tutor used a register in order to describe attendance. The register contained no names.</p>"};
const chapters={chapter4:{objectiveFindings:"15 out of 24 respondents (18.75%) were recorded."},chapter1:{background:"(UBOS, 2024)"}};
const plan=studentPlan({title:"Test",chapters},"report");
window.calls=0;
window.files=0;
window.practice=slug=>createRoot(document.querySelector('article')).render(<MemoryRouter initialEntries={['/projects/practice?pilot=43&topic='+slug]}><FeedbackContext.Provider value={v=>window.feedback=v}><PracticePage/></FeedbackContext.Provider></MemoryRouter>);
createRoot(document.querySelector('main')).render(<FeedbackContext.Provider value={v=>window.feedback=v}>
<SectionCorrection context={ctx} busy={()=>{}} apply={html=>window.changed=html} disabled={false}/>
<ManuscriptDownload projectType="report" title="Test" plan={plan} chapters={chapters} openStep={s=>window.opened=s.section} reviewCopy={true} setReviewCopy={()=>{}} busy={false}/>
</FeedbackContext.Provider>);
`,loader:"tsx",resolveDir:process.cwd()},plugins:[{name:'fixture',setup(b){
b.onResolve({filter:/^@\/lib\/(studentWriting|personalWritingProvider)$/},a=>({path:a.path,namespace:'fake'}))
b.onResolve({filter:/^@\/(contexts\/AuthContext|components\/(layout\/DashboardLayout|workspace\/WorkspacePage)|lib\/(aiKeys|readingList|practiceManuscript|manuscriptPdfFonts|api))$/},a=>a.importer.endsWith('PracticePage.tsx')?{path:a.path,namespace:'fake'}:null)
b.onLoad({filter:/.*/,namespace:'fake'},()=>({contents:`
export default ({children})=>children;
export const WorkspacePage=({children})=>children, WorkspacePageHeader=()=>null;
export const useAuth=()=>({user:{id:'tester'}}),getKeyOwner=()=>'tester',getKeyRevision=()=>1;
export const readingList=async()=>[],selectedManuscriptFonts=()=>true,configureBundledFonts=async()=>{};
export const practise=async(t,p,c,g,ready)=>ready({kind:'proposal',project:{chapters:{}},issues:[]}),finishPracticeReport=async()=>{};
export const practiceCopy=()=>({kind:'proposal',lengths:[],issues:[],project:{}});
export const generateReport=async()=>{window.files++;return {url:URL.createObjectURL(new Blob(['fixture']))}};
export class WritingCooldown extends Error {}
export const managedWriting=true,generateWriting=()=>{},writingNotice=()=>'9 of 10 requests left today.',studentWriting=async prompt=>{if(prompt)window.calls++;return {text:JSON.stringify({from:'in order to',to:'to'}),remaining:9,provider:'Test'}};
`}))
}}],write:false,bundle:true,alias:{'@':resolve('src')},format:'iife',jsx:'automatic',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'},loader:{'.ttf':'empty'}})
const browser=await chromium.launch({headless:true});
try{
for(const [width,slug,topic] of [[320,'hand-hygiene','Hand hygiene'],[390,'cervical-screening','Cervical screening'],[1280,'antenatal-care','Antenatal care']]){
const page=await browser.newPage({viewport:{width,height:850},offline:true});
await page.route('**/*',route=>route.abort());
page.setDefaultTimeout(3500);
page.on('pageerror',e=>console.error(e.message));
await page.setContent('<main style="padding:12px"></main>');
await page.addStyleTag({content:readFileSync('dist/assets/'+readdirSync('dist/assets').find(n=>/^index-.*css$/.test(n)),'utf8')});
await page.addScriptTag({content:app.outputFiles[0].text});
const click=name=>page.getByRole("button",{name}).click();
const note=page.getByLabel('Supervisor feedback');
await note.fill('Only for sentence one.');
await page.getByLabel('Sentence to regenerate').selectOption("1");
assert.equal(await note.inputValue(),'');
await page.getByLabel('Sentence to regenerate').selectOption("0");
assert.ok(await page.getByRole('button',{name:/Suggest wording/}).isDisabled());
await page.context().setOffline(false);
await click(/Suggest wording/);
await click('Keep original');
await click(/Reopen suggestion/);
assert.equal(await page.evaluate(()=>window.calls),1);
await click('Report a wording problem');
assert.equal((await page.evaluate(()=>window.feedback)).stage,'generate');
await click("Accept into editor");
assert.match(await page.evaluate(()=>window.changed),/register to describe/);
await click('Review reference list');
assert.equal(await page.evaluate(()=>window.opened),'references');
await click("Report a Word or PDF issue");
assert.deepEqual(await page.evaluate(()=>window.feedback),{tool:"projects",stage:"export"});
assert.ok((await page.locator('main').innerText()).includes('62.5%'));
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
console.log('PASS',width,'offline, note scope, single request, reopen, accept, arithmetic, feedback, reference navigation, no overflow');
await page.evaluate(slug=>{document.querySelector('main').hidden=true;document.body.appendChild(document.createElement('article'));window.practice(slug)},slug);
assert.equal(await page.getByRole('button',{name:topic,exact:true}).getAttribute('aria-pressed'),'true');
await page.getByText('Questionnaire and simulated results').click();
assert.match(await page.locator('article').innerText(),/\/29 \(\d+\.\d%\).*One blank excluded/);
await page.getByRole('checkbox',{name:/Use my writing allowance/}).check();
await click('Start practice');
const first=page.waitForEvent('download');
await click('Download proposal docx');
const second=page.waitForEvent('download');
await page.getByRole('link',{name:/Save prepared file/}).click();
assert.equal((await first).suggestedFilename(),(await second).suggestedFilename());
assert.equal(await page.evaluate(()=>window.files),1);
await page.getByLabel('Word download').selectOption('Blocked');
await click('Review feedback');
assert.deepEqual(await page.evaluate(()=>window.feedback.pilot.answers),{word:'Blocked'});
assert.equal(await page.evaluate(()=>window.feedback.pilot.topic),topic);
await click(topic==='Antenatal care'?'Hand hygiene':'Antenatal care');
assert.equal(await page.getByRole('link',{name:/Save prepared file/}).count(),0);
assert.equal(await page.getByLabel('Word download').inputValue(),'');
console.log('PASS',width,'practice result percentage, prepared download reuse and topic-specific feedback');
await page.close();
}
}finally{await browser.close()}
