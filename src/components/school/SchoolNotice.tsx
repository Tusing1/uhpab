import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import type { SchoolStatus } from '@/lib/schoolAccess';

export function schoolNotices(status:SchoolStatus) {
  const invitations=status.offers.filter(item=>!item.active).length;
  const applications=status.verifier?status.queue.length:0;
  const labels=[];
  if(invitations) labels.push(invitations===1?'You have a school invitation':invitations+' school invitations');
  if(applications) labels.push(applications===1?'1 school awaiting verification':applications+' schools awaiting verification');
  if(!status.role && status.application?.decision==='declined') labels.push('School application declined');
  if(!status.role && status.application?.decision===null) labels.push('School application awaiting verification');
  return labels.join(' · ');
}

export function SchoolNotice({userId}:{userId:string}) {
  const notices=useQuery({
    queryKey:['school-notices',userId],gcTime:0,retry:false,refetchInterval:60000,
    queryFn:async()=>{
      if(!supabase) return '';
      const {data,error}=await supabase.rpc('school_access',{p_action:'status'});
      if(error || !data) return '';
      // Cache counts only, not applicant contacts or membership records.
      return schoolNotices(data as unknown as SchoolStatus);
    }
  });
  if(!notices.data || notices.isError) return null;
  return <div role="status" className="border-b border-primary/20 bg-secondary">
    <Link to="/school-access" className="container flex min-h-11 items-center gap-3 py-3 text-sm font-semibold text-primary hover:underline">
      <Mail size={17} className="shrink-0"/><span className="min-w-0 grow">{notices.data}</span>
      <span className="hidden sm:inline">School access</span><ArrowRight size={17} className="shrink-0"/>
    </Link>
  </div>;
}
