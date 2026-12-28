const prefix='uhpab:writing:v1:';
export const runPrefix='uhpab:stages:1:';
export function clearRunCopies(store:Storage){
  for(let i=store.length-1;i>=0;i--){
    const key=store.key(i);
    if(key?.startsWith(runPrefix))store.removeItem(key);
  }
}
const lifetime=12*60*60*1000;
export type Copy={revision:string;html:string;time:number};
export function recoveryKey(user:string,project:string,section:string,component:string){
  return [user,project,section,component].every(Boolean)?prefix+JSON.stringify([user,project,section,component]):'';
}
export function getCopy(storage:Storage,key:string,now=Date.now()):Copy|null{
  if(!key)return null;
  const raw=storage.getItem(key);
  if(!raw)return null;
  try{
    const entry=JSON.parse(raw);
    if(typeof entry?.revision==='string' && typeof entry.html==='string' && entry.html.length<=300000 &&
        Number.isFinite(entry.time) && entry.time<=now && now-entry.time<lifetime)return entry;
  }catch{/* Remove only the unreadable recovery copy. */}
  storage.removeItem(key);
  return null;
}
export function writeCopy(storage:Storage,key:string,revision:string,html:string,now=Date.now()){
  if(!key||!revision||html.length>300000)throw Error('Recovery unavailable');
  const prior=getCopy(storage,key,now);
  if(prior && prior.revision!==revision)throw Error('Earlier draft still pending');
  storage.setItem(key,JSON.stringify({revision,html,time:now}));
}
export function availableCopies(storage:Storage,user:string) {
  const copies:{project:string;section:string;component:string;time:number}[]=[];
  for(let i=storage.length-1;i>=0;i--){
    const key=storage.key(i);
    if(!key?.startsWith(prefix))continue;
    try{
      const [owner,project,section,component]=JSON.parse(key.slice(prefix.length));
      if(owner!==user||!user||key!==recoveryKey(owner,project,section,component))continue;
      const copy=getCopy(storage,key);
      if(copy)copies.push({project,section,component,time:copy.time});
    }catch{/* Ignore other data. */}
  }
  return copies.sort((a,b)=>b.time-a.time);
}
export let sessionEpoch=0;
export function clearSessionCopies(storage:Storage){
  sessionEpoch++;
  for(let i=storage.length-1;i>=0;i--){
    const key=storage.key(i);
    if(key?.startsWith(prefix))storage.removeItem(key);
  }
}
