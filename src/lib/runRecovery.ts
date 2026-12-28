import {z} from 'zod';
import type {Run} from './writingRun';

import {runPrefix} from './sectionRecovery';
const lifetime=12*60*60*1000;
const schema=z.object({
  owner:z.string().min(1),id:z.string().uuid(),binding:z.string().regex(/^[a-f0-9]{64}$/),
  parts:z.array(z.record(z.string(),z.string())).max(7),
  providers:z.array(z.enum(['DeepSeek','Gemini'])).max(2),
  requests:z.number().int().min(0).max(14),last:z.number().int().nonnegative(),pending:z.boolean()
});
export function runKey(owner:string,route:string){
  return runPrefix+JSON.stringify([owner,route]);
}
export function loadRun(store:Storage,owner:string,route:string,now=Date.now()){
  const key=runKey(owner,route);
  const raw=store.getItem(key);
  if(!raw)return;
  try{
    const entry=JSON.parse(raw);
    const run=schema.parse(entry.run);
    if(entry.route===route&&owner&&run.owner===owner&&run.last<=now+11000&&
      run.parts.length<=run.requests&&(!run.parts.length||run.providers.length)&&
      Number.isFinite(entry.time)&&entry.time<=now&&now-entry.time<lifetime)
      return {run,plan:entry.plan as unknown};
  }catch{ /* Unreadable tab copies cannot be resumed. */ }
  store.removeItem(key);
}
export function saveRun(store:Storage,route:string,run:Run,plan:unknown,now=Date.now()){
  const key=runKey(run.owner,route);
  const prior=loadRun(store,run.owner,route,now);
  if(prior&&prior.run.id!==run.id)throw Error('Another draft is pending.');
  store.setItem(key,JSON.stringify({route,time:now,run:schema.parse(run),plan:route.startsWith('report:')?undefined:plan}));
}
