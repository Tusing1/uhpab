import { supabase } from '@/integrations/supabase/client';
import { getKeyOwner, getKeyRevision } from './aiKeys';

type Usage = {remaining:number;limit:number;primary?:string;fallback?:boolean;provider?:string;code:string;day:string};
const messages:Record<string,string>={
  login:'Sign in again to use project drafting.',
  student_required:'A verified student account is required.',
  daily_limit:'Your daily UHPAB writing allowance is used up. It resets at midnight in Kampala. This is separate from provider credit.',
  shared_limit:'UHPAB reached its shared writing limit. It resets at midnight in Kampala.',
  wait:'Wait ten seconds between draft requests.',
  length:'Shorten the section or notes. The full request must fit within 32,000 characters.',
  incomplete:'The response was incomplete. No draft was inserted.',
  interrupted:'The connection was interrupted. No automatic retry was made.',
  unconfigured:'The school writing service is not configured.',
  usage_unavailable:'Usage could not be checked. No draft was requested.',
};
export const usageChanged='student-writing-changed';
// A reservation refused before the provider was called, not a generation failure.
export class WritingCooldown extends Error {}

export async function studentWriting(prompt?:string):Promise<Usage & {text?:string}> {
  const revision=getKeyRevision();
  const owner=getKeyOwner();
  if(!supabase || !owner) throw Error(messages.login);
  const {data:{session}}=await supabase.auth.getSession();
  if(!session || session.user.id!==owner || revision!==getKeyRevision()) throw Error(messages.login);
  if(prompt!==undefined && (!prompt.trim() || prompt.length>32000)) throw Error(messages.length);
  const {data,error}=await supabase.functions.invoke('student-writing',{
    timeout:prompt===undefined?20000:115000,
    body:prompt===undefined?{action:'status'}:{action:'draft',prompt},
    headers:{Authorization:'Bearer '+session.access_token}
  });
  if(revision!==getKeyRevision() || owner!==getKeyOwner()) throw Error('Account changed. Draft discarded.');
  const failure=error?.context instanceof Response?await error.context.json().catch(()=>null):null;
  if(prompt!==undefined) window.dispatchEvent(new CustomEvent(usageChanged,{detail:{owner,provider:data?.provider}}));
  if(error?.context?.status===429&&failure?.code==='wait')throw new WritingCooldown(messages.wait);
  if(error) throw Error(failure?.code==='daily_limit'?writingNotice(failure):messages[failure?.code] || (error.context?.status===401?messages.login:'Writing service unavailable. No automatic retry was made.'));
  if(prompt!==undefined && !data?.text?.trim()) throw Error(messages.incomplete);
  return data;
}

export { isSupabaseConfigured as managedWriting } from './runtimeConfig';
export const writingNotice=(u:Usage)=>u.code==='daily_limit'&&Number.isInteger(u.limit)
  ? 'All '+u.limit+' UHPAB writing attempts used. Resets at midnight in Kampala. This is separate from provider credit.'
  : messages[u.code] || (u.remaining+' of '+u.limit+' requests left today. Resets at midnight in Kampala.');
