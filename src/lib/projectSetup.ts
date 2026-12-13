import { z } from 'zod';
import type { Json } from '@/integrations/supabase/types';

const detail = z.string().trim().max(4000).optional();
export const topicSelectionSchema = z.object({
  topic: detail, iv: detail, dv: detail, population: detail, studyArea: detail,
  subject: detail, patternId: detail, optionNumber: z.number().int().min(1).max(20).optional(),
  access: detail, sensitivity: detail, readinessScore: z.number().finite().min(0).max(10).nullable().optional(),
  readinessNotes: z.array(z.string().max(2000)).max(20).optional(),
});
export type ProjectTopicSelection = z.infer<typeof topicSelectionSchema>;
const comparableTitle = (title: string) => title.trim().replace(/\s+/g, ' ').toLowerCase();

export function matchingTopicSelection(title: string, input: unknown): ProjectTopicSelection | null {
  const parsed = topicSelectionSchema.safeParse(input);
  if (!parsed.success || !parsed.data.topic || comparableTitle(parsed.data.topic) !== comparableTitle(title)) return null;
  return parsed.data;
}

export function initialProjectChapters(title: string, selection?: ProjectTopicSelection | null): Record<string, Json | undefined> {
  const chapters = { _activeWritingStep: { section: 'preliminaryPages', component: 'titlePage' } };
  const topic = matchingTopicSelection(title, selection);
  if (!topic) return chapters;
  const context: Record<string, string> = {};
  if (topic.population) context.population = topic.population;
  if (topic.studyArea) context.setting = topic.studyArea;
  const variables = [topic.iv && `Independent variable: ${topic.iv}`, topic.dv && `Dependent variable: ${topic.dv}`].filter(Boolean);
  if (variables.length) context.variables = variables.join('\n');
  // Topic-builder details are starting facts, not approved objectives, methods or findings.
  return { ...chapters, _studyContext: context, _topicSelection: { ...topic, origin: 'topic-builder' } };
}
