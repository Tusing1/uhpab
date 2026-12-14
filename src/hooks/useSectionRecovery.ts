import {useEffect,useState,useRef} from 'react';
import {sessionEpoch,getCopy,writeCopy,type Copy} from '@/lib/sectionRecovery';

export function useSectionRecovery(key:string,revision:string,base:string,editing:boolean,html:string){
  const [found,offer]=useState<{key:string;copy:Copy}>();
  const [status,show]=useState('');
  const skip=useRef(false);
  const pending=found?.key===key?found.copy:undefined;
  useEffect(()=>{
    offer(undefined);show('');skip.current=false;
    if(!key||!revision)return;
    try{
      const copy=getCopy(sessionStorage,key);
      if(copy && copy.html===base)sessionStorage.removeItem(key);
      else if(copy)offer({key,copy});
    }catch{show('Tab recovery unavailable')}
  },[key,revision]);
  function discard(){
    skip.current=true;
    offer(undefined);
    try{if(key)sessionStorage.removeItem(key);show('')}
    catch{show('Could not clear tab copy')}
  }
  useEffect(()=>{
    if(!key||!editing||pending||!revision)return;
    skip.current=false;
    if(html===base){discard();return}
    const epoch=sessionEpoch;
    const flush=()=>{
      if(skip.current || epoch!==sessionEpoch)return;
      try{
        writeCopy(sessionStorage,key,revision,html);
        show('Section backed up in this tab');
      }catch{show('No current tab backup. Save now.')}
    };
    show('Backing up section…');
    const timer=window.setTimeout(flush,650);
    const onVisibility=()=>{if(document.hidden)flush()};
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',onVisibility);
    return ()=>{
      window.clearTimeout(timer);
      window.removeEventListener('pagehide',flush);
      document.removeEventListener('visibilitychange',onVisibility);
    };
  },[key,revision,html,editing,pending,base]);
  return {pending,status,discard,accept:()=>offer(undefined)};
}
