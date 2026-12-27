import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { delimitedRows } from './studyData';

export type Candidate = { role:'student'; email:string; registration:string; cohort:string };
export type Invitation = Candidate | { role:'teacher'; email:string };
type Offer = {
  id:string; role:Invitation['role']; registration:string|null; cohort:string|null;
  expires:string; active:boolean;
};
export type SchoolStatus = {
  school:string|null; role:'owner'|'admin'|'teacher'|'student'|null; capacity:number|null; verifier:boolean;
  application:{ id:string; name:string; decision:null|'approved'|'declined'|'withdrawn'; reason:string|null }|null;
  queue:{ id:string; name:string; district:string; code:string; designation:string; email:string; created:string }[];
  offers:(Offer & { school:string })[];
  roster:(Offer & { name:string|null; email:string; expired:boolean })[];
};
export type AccessAction = 'apply'|'withdraw'|'approve'|'decline'|'invite'|'accept'|'reject'|'leave'|'revoke';

export async function schoolAccess(action:'status'|AccessAction, input:Json={}) {
  if (!supabase) throw Error('School access requires an online account.');
  const { data,error } = await supabase.rpc('school_access',{p_action:action,p_input:input});
  if(error) throw Error(error.code==='P0001' ? error.message : 'School access could not be confirmed. Refresh before trying again.');
  return data;
}

export function candidateList(text:string):Candidate[] {
  if(text.length>65536) throw Error('Use a file smaller than 64 KB.');
  const [labels,...rows] = delimitedRows(text).filter(row=>row.some(value=>value.trim()));
  if(!labels || !/^email,(htin|registration),cohort$/.test(labels.map(s=>s.trim().toLowerCase()).join(',')) || labels.length!==3)
    throw Error('Use three columns in order: email, HTIN, cohort.');
  if(!rows.length || rows.length>100) throw Error('Choose 1 to 100 students at a time.');
  const emails = new Set<string>(), numbers = new Set<string>();
  const students = rows.map((row,i)=>{
    const [email,registration,cohort]=row.map(v=>v.trim());
    if(row.length!==3 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length>254 ||
       !/^[A-Za-z0-9][A-Za-z0-9/._-]{2,59}$/.test(registration) || !cohort || cohort.length>60 || /[\x00-\x1f]/.test(cohort))
      throw Error('Check email, HTIN and cohort for student '+(i+1)+'.');
    if(emails.has(email.toLowerCase()) || numbers.has(registration.toUpperCase()))
      throw Error('Repeated email or HTIN for student '+(i+1)+'.');
    emails.add(email.toLowerCase()); numbers.add(registration.toUpperCase());
    return {role:'student' as const,email:email.toLowerCase(),registration:registration.toUpperCase(),cohort};
  });
  if(new TextEncoder().encode(JSON.stringify({rows:students})).length>62000) throw Error('Split this list into smaller groups.');
  return students;
}
