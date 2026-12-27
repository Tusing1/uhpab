import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useQuery } from '@tanstack/react-query';

export type ReviewRole = 'student' | 'supervisor';
export type Deadline = {id:string;deadline:string;target:number;overdue:boolean;late:boolean|null};
export type RegisterRow = {
  project:string; title:string; kind:string; requested:string; student:string; registration:string; cohort:string|null;
  supervisor:string|null; teacher:string|null; revision:number; version:number; sent:string|null;
  outstanding:number; ready:number; total:number;
} & (Deadline | {id:null;deadline:null;target:null;overdue:null;late:null});
export type SchoolWorkspace = {
  role:'admin'|'owner'|'teacher'|'student'|null; today:string; requested:string[]; deadlines:Deadline[];
  teachers:{id:string;name:string}[]; register:RegisterRow[];
};
export const notificationNames = {
  assigned:'Supervisor assigned', closed:'Review archived', deadline:'Submission deadline changed',
  submitted:'New submission',resubmitted:'Revised manuscript received',comment:'Correction requested',
  reply:'New reply', addressed:'Correction ready to check',resolve:'Correction resolved',reopen:'Correction reopened'
};
export type ReviewAlert = {
  id:string;kind:keyof typeof notificationNames;created:string;partner:string;assignment:string;project:string;thread:string|null;
};
export async function schoolReview<T>(action:'workspace'|'alerts'|'seen'|'assign'|'close'|'replace'|'deadline'|'request'|'withdraw',input:Json={}):Promise<T>{
  if(!supabase) throw Error('School reviews require a connected account.');
  const {data,error}=await supabase.rpc('school_reviews',{p_action:action,p_input:input});
  if(error || data===null) throw Error(error?.code==='P0001'?error.message:'Could not confirm the school update. Refresh before trying again.');
  return data as T;
}
export function useReviewAlerts(userId?:string){
  return useQuery({queryKey:['review-alerts',userId],queryFn:()=>schoolReview<ReviewAlert[]>('alerts'),
    enabled:!!userId && !!supabase,staleTime:15000,refetchInterval:60000,retry:false,gcTime:0});
}
export type Assignment = {
  id: string; project: string; partner: string; role: ReviewRole; closed: boolean;
  title: string; version: number; sent: string | null; open: number;
};
export type Body = Record<string, string[]>;
export type Preview = { title: string; kind: 'proposal' | 'report'; saved: string; body: Body };
export type Copy = Pick<Preview, 'title' | 'kind'> & { version: number; sent: string; summary: string };
export type Action = 'comment' | 'reply' | 'resolve' | 'addressed' | 'reopen';
type Note = {
  id: string; parent: string | null; version: number; actor: ReviewRole; created: string;
  action: Action; message: string; section: string | null; paragraph: number | null; quote: string | null;
};
type Root = Note & {action:'comment'; section:string; paragraph:number; quote:string};
export type Review = {
  latest: number; version: number; body: Body; activity: number; copies: Copy[]; events: Note[];
};

export async function requestReview<T>(action: Action | 'list' | 'read' | 'submit' | 'preview', assignment?: string, input: Json = {}): Promise<T> {
  if (!supabase) throw Error('Supervisor review requires a connected account.');
  const {data,error} = await supabase.rpc('manuscript_review', {p_action: action, p_assignment: assignment, p_input: input});
  if (error || data == null) throw Error(error?.code === 'P0001' ? error.message : 'Could not confirm the review. Refresh and check your connection.');
  return data as T;
}

export function threadsFor(review: Review) {
  const threads = new Map<string, {root:Root; history:Note[]; status:Action}>();
  for (const event of review.events) {
    if (event.action === 'comment') {
      threads.set(event.id,{root:event as Root,history:[],status:'comment'});
    } else {
      const thread = event.parent && threads.get(event.parent);
      if (!thread) continue;
      thread.history.push(event);
      if (event.action !== 'reply') thread.status = event.action;
    }
  }
  return [...threads.values()].sort((a,b)=>Number(a.status==='resolve')-Number(b.status==='resolve'));
}

// A changed or ambiguous paragraph must never inherit a different paragraph's note.
export function anchorIndex(review: Review, root: Root) {
  const lines = review.body[root.section] ?? [];
  if (root.version === review.version) return lines[root.paragraph] === root.quote ? root.paragraph : -1;
  const index = lines.indexOf(root.quote);
  return index === lines.lastIndexOf(root.quote) ? index : -1;
}

export function reviewPath(a:Assignment, thread?:string) {
  return '/manuscript-review/'+a.project+'?assignment='+a.id+(thread?'&thread='+thread:'');
}
