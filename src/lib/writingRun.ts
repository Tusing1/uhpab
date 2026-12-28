import {readAnswers,taskPrompt,type Answers,type WritingTask} from './annualStudy';

export type Provider='DeepSeek'|'Gemini';
export type Run={
  owner:string;id:string;binding:string;parts:Answers[];providers:Provider[];
  requests:number;last:number;pending:boolean;
};
export function newRun(owner:string,binding:string):Run{
  return {owner,id:crypto.randomUUID(),binding,parts:[],providers:[],requests:0,last:0,pending:false};
}

// Bind to the validated plan and prompt version, not to file names or record identifiers.
export async function runBinding(plan:unknown,tasks:WritingTask[],revision=''){
  const bytes=new TextEncoder().encode(JSON.stringify([plan,tasks,revision]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export function validateRun(run:Run,owner:string,binding:string,tasks:WritingTask[]){
  if(!owner||run.owner!==owner||run.binding!==binding||run.parts.length>tasks.length||
    run.requests>2*tasks.length)throw Error('The study or results changed. Use the original inputs or start a separate draft.');
  for(const [i,answers] of run.parts.entries()){
    const checked=readAnswers(tasks[i],JSON.stringify(answers));
    if(Object.keys(checked.errors).length)throw Error('The saved draft no longer passes the writing checks. Start again.');
    run.parts[i]=checked.answers;
  }
}

type Reply={remaining:number;provider?:string;text?:string;code:string};
type Options={
  run:Run;tasks:WritingTask[];check:()=>void;checkpoint:()=>void;status:(value:string)=>void;
  send:(prompt?:string)=>Promise<Reply>;cooldown:(error:unknown)=>boolean;
  pause?:(ms:number)=>Promise<void>;
};
export async function writeStages({run,tasks,check,checkpoint,status,send,cooldown,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}:Options){
  check();
  if(run.parts.length===tasks.length)return;
  status('Checking writing allowance...');
  const usage=await send();
  check();
  let remaining=usage.remaining;
  const limit=tasks.length*2;
  function budget(){
    const need=tasks.length-run.parts.length;
    if(limit-run.requests<need)throw Error('Draft request limit reached. Check your inputs before starting a new draft.');
    if(!Number.isInteger(remaining)||remaining<need||usage.code==='shared_limit')
      throw Error(usage.code==='shared_limit'?'The shared writing allowance is used up. Try after midnight in Kampala.':
        'At least '+need+' requests needed, '+remaining+' left today. Resume after midnight in Kampala.');
  }
  for(const task of tasks.slice(run.parts.length)){
    let answers:Answers={},errors:Answers={};
    for(let pass=0;pass<3;pass++){
      const prompt=taskPrompt(task,errors);
      if(prompt.length>32000)throw Error('Shorten the study notes for '+task.label+'.');
      let reply:Reply;
      for(let wait=0;;wait++){
        check();budget();
        const ms=run.last+11000-Date.now();
        if(ms>0){status('Waiting for the next writing slot: '+task.label);await pause(ms);check()}
        status((pass?'Correcting: ':'Drafting: ')+task.label);
        run.last=Date.now();run.requests++;run.pending=true;checkpoint();
        try{reply=await send(prompt);break}
        catch(e){
          // Only the server's explicit pre-dispatch refusal is safe to retry.
          if(!cooldown(e))throw e;
          run.requests--;run.pending=false;checkpoint();
          if(wait)throw e;
        }
      }
      if(reply.provider!=='DeepSeek'&&reply.provider!=='Gemini')throw Error('Unrecognised writing provider. No text was inserted.');
      run.pending=false;
      remaining=Math.min(remaining-1,reply.remaining);
      ({answers,errors}=readAnswers(task,reply.text||'',answers));
      if(!run.providers.includes(reply.provider))run.providers.push(reply.provider);
      if(!Object.keys(errors).length){run.parts.push(answers);checkpoint();check();break}
      checkpoint();
    }
    if(Object.keys(errors).length)throw Error(task.label+': '+Object.values(errors)[0]);
  }
}
