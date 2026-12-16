import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
const source = readFileSync('supabase/functions/student-writing/index.ts','utf8');
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2022});
let handler,status,quota,auth,providers;
const secrets={SUPABASE_URL:'https://test.local',SUPABASE_SERVICE_ROLE_KEY:'service-private',RESEARCH_GEMINI_API_KEY:'gem-private',RESEARCH_DEEPSEEK_API_KEY:'ds-private'};
const mock=async(url,options)=>{
  if(url.endsWith('/user'))return Response.json({id:'verified',email_confirmed_at:'yes'},{status:auth});
  const body=JSON.parse(options.body);
  if(url.endsWith('/student_writing_allowance')){
    assert.equal(body.p_student,'verified');
    assert.equal(options.headers.apikey,'service-private');
    return Response.json({code:quota,remaining:quota==='daily_limit'?0:15});
  }
  if(url.startsWith('https://api.deepseek.com/')){
    providers.push('ds');
    assert.equal(body.max_tokens,4096);
    assert.equal(options.headers.Authorization,'Bearer ds-private');
    if(status==='timeout')throw Error('timeout');
    return Response.json({choices:[{finish_reason:status==='partial'?'length':'stop',message:{content:'Good'}}]},{status:Number(status)||200});
  }
  assert.ok(url.startsWith('https://generativelanguage.googleapis.com/'));
  providers.push('gem');
  assert.equal(options.headers['x-goog-api-key'],'gem-private');
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'Backup'}]}}]});
};
new Function('Deno','fetch',js)({serve:f=>handler=f,env:{get:k=>secrets[k]}},mock);
async function test(expected,sequence,{ds=200,code='ok',user=200,action='draft',prompt='Draft study design',jwt=true}={}){
  providers=[];status=ds;quota=code;auth=user;
  const res=await handler(new Request('https://test.local',{method:'POST',headers:jwt?{Authorization:'Bearer test'}:{},body:JSON.stringify({action,prompt,student:'wrong'})}));
  const data=await res.json();
  assert.equal(res.status,expected);
  assert.deepEqual(providers,sequence);
  assert.ok(!JSON.stringify(data).includes('private'));
  return data;
}
await test(401,[],{jwt:false});
await test(401,[],{user:401});
await test(403,[],{code:'student_required'});
await test(400,[],{prompt:'x'.repeat(32001)});
await test(200,[],{action:'status'});
for(const code of ['wait','daily_limit','shared_limit'])await test(429,[],{code});
assert.equal((await test(200,['ds'])).provider,'DeepSeek');
for(const ds of [401,402,403,404,429])assert.equal((await test(200,['ds','gem'],{ds})).provider,'Gemini');
for(const ds of [500,503,'partial'])await test(502,['ds'],{ds});
await test(503,['ds'],{ds:'timeout'});
delete secrets.RESEARCH_DEEPSEEK_API_KEY;
await test(200,['gem']);
delete secrets.RESEARCH_GEMINI_API_KEY;
await test(503,[]);
console.log('PASS 20 protected writing checks');
