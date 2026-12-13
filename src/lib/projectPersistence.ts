import { z } from 'zod';
import type { Json, Tables } from '@/integrations/supabase/types';
import type { Project } from '@/types';

export const defaultProjectProgress = (type: Project['type']): Project['progress'] => ({
  chapter1: 0, chapter2: 0, chapter3: 0,
  ...(type === 'report' ? { chapter4: 0, chapter5: 0, references: 0 } : {}),
  appendices: 0,
});

export const jsonValueSchema: z.ZodType<Json> = z.lazy(() => z.union([
  z.string(), z.number().finite(), z.boolean(), z.null(),
  z.array(jsonValueSchema), z.record(z.string(),jsonValueSchema.optional()),
]));
const chapterSchema = z.record(z.string(),jsonValueSchema.optional());
const mark = z.number().finite().min(0).max(100);
const progressSchema = z.object({
  chapter1: mark, chapter2: mark, chapter3: mark, appendices: mark,
  chapter4: mark.optional(), chapter5: mark.optional(), preliminaryPages: mark.optional(), references: mark.optional(),
}).passthrough();

export function projectFromDatabase(row: Tables<'projects'>): Project {
  const type = z.enum(['proposal', 'report']).parse(row.type);
  const defaults = defaultProjectProgress(type);
  const progress = row.progress == null ? defaults : { ...defaults, ...progressSchema.parse({ ...defaults, ...z.record(z.string(),z.unknown()).parse(row.progress) }) };
  const imported = row.imported_from == null ? undefined : z.record(z.string(),jsonValueSchema.optional()).parse(row.imported_from);
  return {
    id: row.id, userId: row.user_id, title: row.title, type,
    createdAt: row.created_at, updatedAt: row.updated_at,
    progress, chapters: row.chapters == null ? {} : chapterSchema.parse(row.chapters),
    preliminaryPages: row.preliminary_pages == null ? undefined : z.record(z.string(),z.string()).parse(row.preliminary_pages),
    importedFrom: imported == null ? undefined : {
      ...imported, fileName: z.string().parse(imported.fileName), importDate: z.string().parse(imported.importDate), analysisIssues: z.array(z.string()).parse(imported.analysisIssues),
    },
    schoolId: row.school_id ?? undefined, plagiarismScore: row.plagiarism_score ?? undefined,
  };
}

export function projectToDatabase(project: Project): Tables<'projects'> {
  return {
    id: z.string().min(1).parse(project.id), user_id: z.string().min(1).parse(project.userId), title: z.string().parse(project.title), type: z.enum(['proposal','report']).parse(project.type),
    created_at: z.string().parse(project.createdAt), updated_at: z.string().parse(project.updatedAt),
    progress: jsonValueSchema.parse(progressSchema.parse(project.progress)), chapters: chapterSchema.parse(project.chapters),
    preliminary_pages: project.preliminaryPages ?? null, imported_from: project.importedFrom ? jsonValueSchema.parse(project.importedFrom) : null,
    school_id: project.schoolId ?? null, plagiarism_score: project.plagiarismScore ?? null,
  };
}
