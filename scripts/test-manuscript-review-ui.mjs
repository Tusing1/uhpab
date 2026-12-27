import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

mkdirSync('tmp/phase41',{recursive:true});
const outfile=resolve('tmp/phase41/review.mjs');
await build({stdin:{contents:`
  export {ReadingRoom,ReviewInbox} from "@/pages/ManuscriptReview";
  export * from "@/lib/schoolProgress";
  export {schoolNotices} from "@/components/school/SchoolNotice";
  export {invitationText} from "@/components/school/SchoolRoster";
  export * from "@/lib/manuscriptReview";
  export * from "@/components/school/SchoolReviews";
  export { SchoolPanel } from "@/pages/SchoolAccess";
  export * from "@/lib/schoolAccess";
  export {default as SignUp} from "@/pages/Auth/Register";
  export * from "@/lib/loginReturnPath";
  export * from "@/lib/workspaceNavigation";
`,resolveDir:process.cwd()},
  outfile,bundle:true,packages:'external',format:'esm',platform:'node',jsx:'automatic',alias:{'@':resolve('src')},
  define:{'import.meta.env':'{}'},loader:{'.ttf':'empty','.css':'empty'},
  plugins:[{name:'omit-outer-layout',setup(b) {
    b.onResolve({filter:/^@\/(components\/layout\/DashboardLayout|contexts\/AuthContext|contexts\/ProjectContext)$/},args=>({path:args.path,namespace:'shell'}));
    b.onLoad({filter:/.*/,namespace:'shell'},()=>({contents:'export default null; export const useAuth = ()=>({}); export const useProjects = undefined;'}));
  }}]
});
const {ReadingRoom,anchorIndex,threadsFor,Register,ReviewUpdates,RequestSupervisor,Due}=await import(pathToFileURL(outfile));
const section='chapter1.statementOfProblem';
const root={action:'comment',actor:'supervisor',version:1,section,paragraph:0,id:'request',quote:'Original simulated paragraph',message:'Specify the local setting.'};
const addressed={action:'addressed',actor:'student',version:2,parent:'request',id:'response',message:'Specified Kampala.'};
const resolved={action:'resolve',actor:'supervisor',version:2,parent:'request',id:'resolution',message:'Checked.'};
const review={version:2,latest:2,body:{[section]:['The simulated hand hygiene study is set in Kampala.']},
  copies:[2,1].map(version=>({version,title:'Simulated hand hygiene',kind:'report',sent:'2026-12-27T10:00:00Z'})),
  events:[root, addressed]};
function render(role, data=review,closed=false) {
  const client=new QueryClient();
  client.setQueryData(['review','assignment',role,undefined],data);
  const assignment={id:'assignment',partner:'Test partner',project:'hand-hygiene',role,closed};
  const html=renderToStaticMarkup(h(QueryClientProvider,{client},h(StaticRouter,{location:'/manuscript-review'},h(ReadingRoom,{assignment,thread:root.id}))));
  client.clear();
  return html;
}
const supervisor=render('supervisor');
assert.match(supervisor,/Comment on paragraph 1/);
assert.match(supervisor,/Ready to check · V2/);
assert.match(supervisor,/Original simulated paragraph/);
assert.match(supervisor,/Specified Kampala/);
assert.match(supervisor,/>Resolve</);
assert.doesNotMatch(supervisor,/Correct this section|Preview saved draft|Open project/);
const student=render('student');
assert.match(student,/section=chapter1&amp;component=statementOfProblem&amp;assignment=assignment&amp;correction=request/);
assert.match(student,/Preview saved draft/);
assert.doesNotMatch(student,/>Resolve<|Comment on paragraph/);
const done={...review,events:[...review.events,resolved]};
assert.match(render('supervisor',done),/>Reopen</);
assert.doesNotMatch(render('student',done,true),/>Reopen<|Preview saved draft|Correct this section|<textarea/);
assert.doesNotMatch(render('supervisor',{...review,version:1,events:[root]}),/Comment on paragraph|<textarea/);
const original=threadsFor(review)[0].root;
assert.equal(anchorIndex(review,original),-1);
assert.equal(anchorIndex({...review,body:{[section]:[root.quote,root.quote]}},original),-1);
assert.equal(anchorIndex({...review,body:{[section]:['New',root.quote]}},original),1);
console.log('PASS student and supervisor views, version labels, edit links, read-only history, changed and duplicate paragraphs');

const row={project:'test',title:'Hand hygiene',registration:'DEMO-1',student:'Student test',kind:'report',requested:'2026-12-27T18:00:00Z'};
const school={role:'admin',register:[row],teachers:[{id:'t',name:'Research tutor'}],today:'2026-12-27'};
const renderRegister=()=>renderToStaticMarkup(h(Register,{school,refresh(){}}));
assert.match(renderRegister(),/>Assign</);
assert.match(renderRegister(),/DEMO-1/);
const tracked={...row,id:'a',version:1,supervisor:'Research tutor',outstanding:1,total:1,ready:0,deadline:'2026-12-26',target:2,overdue:true};
school.register=[tracked];
assert.match(renderRegister(),/Corrections open/);
assert.match(renderRegister(),/Overdue · V2/);
assert.match(renderRegister(),/>Manage</);
tracked.ready=1;
assert.match(renderRegister(),/Ready to check/);
tracked.outstanding=0;
tracked.ready=0;
assert.match(renderRegister(),/Corrections resolved/);
assert.match(renderToStaticMarkup(h(Due,{due:{...tracked,late:true},version:2})),/Submitted late/);
assert.match(renderToStaticMarkup(h(RequestSupervisor,{project:'test',requested:false})),/Request supervisor/);
assert.match(renderToStaticMarkup(h(RequestSupervisor,{project:'test',requested:true})),/Withdraw request/);
const client=new QueryClient();
client.setQueryData(['review-alerts','s'],[{id:'n',kind:'comment',created:row.requested,thread:'request',project:'test',assignment:'a',partner:'Tutor'}]);
const updates=renderToStaticMarkup(h(QueryClientProvider,{client},h(StaticRouter,{location:'/'},h(ReviewUpdates,{userId:'s'}))));
assert.match(updates,/Correction requested/);
assert.match(updates,/test\?assignment=a&amp;thread=request/);
client.clear();
console.log('PASS school progress, student request, deadline status and notification deep link');

const {SchoolPanel,candidateList}=await import(pathToFileURL(outfile));
const csv='email,HTIN,cohort\nA@example.invalid,dn/001,"Diploma, 2026"\n';
assert.deepEqual(candidateList(csv),[{role:'student',email:'a@example.invalid',registration:'DN/001',cohort:'Diploma, 2026'}]);
assert.equal(candidateList('\uFEFFEmail\tRegistration\tCohort\r\na@example.invalid\tDM-012\tDM 2026')[0].registration,'DM-012');
assert.throws(()=>candidateList(csv+'a@example.invalid,DN/002,DN'),/Repeated/);
assert.throws(()=>candidateList(csv+'b@example.invalid,DN/001,DN'),/Repeated/);
assert.throws(()=>candidateList(csv+'b@example.invalid,,DN'),/student 2/);
assert.throws(()=>candidateList('email,htin,cohort,notes\n'),/columns/);
assert.throws(()=>candidateList(csv+'b@example.invalid,DN/003,DN\n'.repeat(100)),/100/);
const access=(overrides={})=>renderToStaticMarkup(h(StaticRouter,{location:'/school-access'},h(SchoolPanel,{
  status:{offers:[],roster:[],verifier:false,queue:[],school:null,role:null,application:null,...overrides},run(){throw Error('unexpected mutation')}
})));
const offer={id:'invite',school:'Test college',role:'student',registration:'DN/001',cohort:'DN',expires:'2026-12-30',email:'student@example.invalid'};
assert.match(access(),/Register a school/);
assert.match(access({application:{id:'app',name:'Test',decision:null}}),/Withdraw application/);
assert.match(access({verifier:true,queue:[{id:'app',name:'Test'}]}),/Approve school/);
assert.match(access({offers:[offer]}),/Accept invitation/);
for(const role of ['owner','admin']){
  const markup=access({school:offer.school,role,capacity:50,roster:[offer,{...offer,id:'joined',active:true}]});
  for(const label of ['Invite members','Class list','Review register','Cancel invite','End access','Draft email']) assert.ok(markup.includes(label));
  assert.doesNotMatch(markup,/Approve school/);
}
for(const role of ['teacher','student']){
  const markup=access({school:offer.school,role,offers:[{...offer,role,active:true}],roster:[offer]});
  assert.match(markup,role==='teacher'?/Assigned reviews/:/My research work/);
  assert.match(markup,/Leave school/);
  assert.doesNotMatch(markup,/Invite members|Draft email|End access|Approve school|student@example/);
}
console.log('PASS verification, invitation, role separation, roster controls, HTIN and CSV validation');

const {SignUp,emailDestination,authLink,workspaceNavigation}=await import(pathToFileURL(outfile));
const signup=location=>renderToStaticMarkup(h(StaticRouter,{location},h(SignUp)));
assert.equal(emailDestination('/school-access'),'/school-access');
globalThis.window={sessionStorage:{getItem:()=>JSON.stringify({name:'Other Student',htin:'DN/1111'})}};
const join=signup(authLink('/register','/school-access'));
assert.match(join,/School access/);
assert.doesNotMatch(join,/Other Student|DN\/1111|HTIN number|School details|Research topic/);
delete globalThis.window;
assert.match(signup('/register'),/School details/);
for(const role of ['researcher','school-student','school-supervisor','school-admin']){
  const links=workspaceNavigation(role,true).groups.flatMap(group=>group.items.map(i=>i.to));
  for(const path of ['/school-access','/manuscript-review']) assert.equal(links.filter(url=>url===path).length,1);
}
console.log('PASS school sign-up isolation, confirmation return, student registration and role navigation');

const {schoolNotices,invitationText,ReviewInbox,workload,progressCsv,reviewQueue}=await import(pathToFileURL(outfile));
const applicant={id:'check',name:'School 1',email:'principal@example.invalid',district:'Kampala',code:'DN-1',created:row.requested};
const notice={offers:[offer],queue:[applicant],verifier:false,role:null};
assert.equal(schoolNotices(notice),'You have a school invitation');
assert.equal(schoolNotices({...notice,offers:[{...offer,active:true}]}),'');
assert.equal(schoolNotices({...notice,offers:[],verifier:true}),'1 school awaiting verification');
assert.match(schoolNotices({...notice,offers:[],application:{decision:'declined'}}),/declined/);
assert.match(access({...notice,verifier:true}),/School verification.*Invitation from/);
const message=invitationText(offer,'Test School','https://example.invalid/school-access');
assert.match(message,/Test School.*student.*EAT.*school-access/);
assert.doesNotMatch(message,/student@example|DN\/001|invite=/);
const expired=access({role:'admin',school:'Test',roster:[{...offer,expired:true}]});
assert.match(expired,/Invite again/);
assert.doesNotMatch(expired,/Draft email|Copy invite/);
console.log('PASS notice routing, verification queue, private invitation text, expired invitation renewal');

const pendingCopy={...tracked,teacher:'t',version:0,total:0,overdue:true,target:1};
const late={...tracked,teacher:'t',version:1,target:1,overdue:false,late:true,ready:1,outstanding:1};
school.teachers=[{id:'t',name:'Tutor'},{id:'u',name:'Tutor'}];
school.register=[row,pendingCopy,late];
assert.deepEqual(workload(school),[
  {id:'u',name:'Tutor',projects:0,open:0,waiting:0,ready:0,overdue:0},
  {id:'t',name:'Tutor',projects:2,open:1,waiting:1,ready:1,overdue:1}
]);
const report=renderRegister();
assert.match(report,/Supervisor workload/);
assert.match(report,/No open corrections/);
assert.match(report,/2 assigned/);
assert.match(report,/Export CSV \(3\)/);
assert.match(report,/Submitted late/);
const csvReport=progressCsv([{...late,title:' =SUM(2,4)\n"Study"',comment:'hidden review',email:'private@example.invalid'},pendingCopy]);
assert.equal(csvReport.trim().split('\r\n').length,3);
assert.ok(csvReport.includes('"\u0027=SUM(2,4) ""Study"""'));
assert.match(csvReport,/Submitted late/);
assert.match(csvReport,/Overdue/);
assert.doesNotMatch(csvReport,/hidden review|private@example/);
console.log('PASS separate supervisor loads, pending work, late vs overdue, private spreadsheet projection');

const task={role:'student',project:'p',id:'first',partner:'Tutor',title:'Simulated hand hygiene',open:0,version:0,closed:false};
const old={...task,id:'old',closed:true,version:2};
const tutor={...task,id:'review',role:'supervisor',version:1,open:2};
const due=[{...pendingCopy,id:'first'},{...late,id:'review'}];
assert.equal(reviewQueue([old,tutor,task],due,'student').length,1);
assert.equal(reviewQueue([{...task,id:'after',version:1},task],due,'student')[0].assignment.id,'first');
const queue=items=>renderToStaticMarkup(h(StaticRouter,{location:'/'},h(ReviewInbox,{items,deadlines:due})));
assert.match(queue([task,old]),/Submit your first copy.*Archive \(1\).*Version 2/);
assert.match(queue([tutor]),/Assigned submissions.*2 unresolved.*Review corrections/);
assert.doesNotMatch(queue([tutor]),/Export CSV|Assign supervisor|Approve school/);
console.log('PASS supervisor queue, student next action, archived hand hygiene submission separated');
