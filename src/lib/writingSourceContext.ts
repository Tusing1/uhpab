import { z } from 'zod';

export const writingSourceContextSchema = z.object({
  version: z.literal('supplied-match-writing-context-1'),
  comparisonVersion: z.literal('supplied-source-word-match-1'),
  sourceId: z.string().min(1).max(1000),
  sourceName: z.string().min(1).max(1000),
  sourceNumber: z.number().int().min(1).max(8),
  matchId: z.number().int().min(1).max(10_000),
  pageNumber: z.number().int().min(1).max(500).nullable(),
}).strict();

export type WritingSourceContext = z.infer<typeof writingSourceContextSchema>;

export const writingSourceLabel = (source: WritingSourceContext) =>
  `Match ${source.matchId} with supplied source ${source.sourceNumber}: ${source.sourceName}. Wording edits do not resolve source attribution.`;
