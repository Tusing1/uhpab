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
await build({stdin:{contents:'export {ReadingRoom} from "@/pages/ManuscriptReview"; export * from "@/lib/manuscriptReview";',resolveDir:process.cwd()},
  outfile,bundle:true,packages:'external',format:'esm',platform:'node',jsx:'automatic',alias:{'@':resolve('src')},
  define:{'import.meta.env':'{}'},loader:{'.ttf':'empty','.css':'empty'},
  plugins:[{name:'omit-outer-layout',setup(b) {
    b.onResolve({filter:/^@\/(components\/layout\/DashboardLayout|contexts\/AuthContext)$/},args=>({path:args.path,namespace:'shell'}));
    b.onLoad({filter:/.*/,namespace:'shell'},()=>({contents:'export default null; export const useAuth = undefined;'}));
  }}]
});
const {ReadingRoom,anchorIndex,threadsFor}=await import(pathToFileURL(outfile));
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
