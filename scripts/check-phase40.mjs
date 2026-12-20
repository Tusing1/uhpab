// Run from a disposable checkout. Never writes to a student's project.
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22 || major===22 && minor<13)throw Error('Install Node 22.13 or later before testing.');
const out=resolve('tmp/phase40');
mkdirSync(out,{recursive:true});
const log=[];
const say=line=>{log.push(line);console.log(line);writeFileSync(resolve(out,'result.txt'),log.join('\n')+'\n')};
const git=spawnSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8'});
say('UHPAB Phase 40 | '+(git.stdout?.trim()||'source archive')+' | Node '+process.versions.node);
say('Offline test data only. No student sign-in or paid generation.');
const tests=[
  ['TypeScript','node_modules/typescript/bin/tsc','-p','tsconfig.app.json','--noEmit'],
  ...['phase40','apa-sources','guideline-reconciliation','assisted-drafting','student-writing','academic-profile','academic-consistency','academic-evidence','response-batch','result-review','response-origin','full-report','synthesis','report-defence'].map(name=>[name,'scripts/test-'+name+'.mjs']),
  ['Public build with test settings','scripts/build-public.mjs','--out-dir','tmp/phase40/build']
];
const failures=[];
for (const [label,...args] of tests) {
  console.log('Checking '+label+' ...');
  const env={...process.env};
  if(args[0]==='scripts/build-public.mjs'){
    env.VITE_SUPABASE_URL='https://phase40.example.invalid';
    env.VITE_SUPABASE_ANON_KEY='offline-public-test';
    delete env.CF_PAGES_BRANCH;
  }
  const r=spawnSync(process.execPath,args,{env,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  const details=[r.stdout,r.stderr,r.error?.message].filter(Boolean).join('\n');
  const file=String(tests.findIndex(t=>t[0]===label)+1).padStart(2,'0')+'.log';
  writeFileSync(resolve(out,file),details);
  if(r.status===0){
    say('PASS '+label);
    if(label==='phase40') for(const l of r.stdout.split(/\r?\n/)) if(l.startsWith('PASS '))say('  '+l);
  }else{
    failures.push(label);
    say('FAIL '+label+' ('+file+')');
    const summary=(r.error?.message||r.stderr?.trim()||r.stdout?.trim()||'Process stopped').split(/\r?\n/);
    for(const l of summary.filter(Boolean).slice(0,12))say('  '+l.split(process.cwd()).join('.').slice(0,240));
  }
}
say((failures.length?'CHECK FAILED':'SUCCESS')+' - '+(tests.length-failures.length)+'/'+tests.length+' checks passed.');
console.log('Results and review documents: '+out);
if(failures.length)process.exitCode=1;
