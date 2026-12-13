import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { User } from '@/types';

const text = (...values: unknown[]) => values.find((value): value is string=>typeof value==='string' && value.trim().length>0);

/** User-editable auth metadata supplies display defaults, never account authority. */
export function toCloudFallbackUser(account: SupabaseUser): User {
  const metadata=account.user_metadata || {};
  return {
    id:account.id,email:account.email || '',
    name:text(metadata.name,metadata.full_name,account.email?.split('@')[0]) || 'Student',
    role:'free',
    studentId:text(metadata.studentId,metadata.student_id,metadata.htin),
    htin:text(metadata.htin,metadata.studentId,metadata.student_id),
    className:text(metadata.className,metadata.class_name),
    researchTopic:text(metadata.researchTopic,metadata.research_topic),
    schoolName:text(metadata.schoolName,metadata.school_name),
    schoolLocation:text(metadata.schoolLocation,metadata.school_location),
  };
}
