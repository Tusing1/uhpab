import { z } from 'zod';
import { revisionBindingSchema, type RevisionBinding } from './contracts';

export type TextBlock = { id: string; text: string };
export const textAnchorSchema = z.object({
  binding: revisionBindingSchema, blockId: z.string().min(1),
  start: z.number().int().nonnegative(), end: z.number().int().positive(),
  quote: z.string().min(1), prefix: z.string(), suffix: z.string(),
}).strict().refine(anchor => anchor.end > anchor.start && anchor.quote.length === anchor.end - anchor.start, 'Invalid text range');
export type TextAnchor = z.infer<typeof textAnchorSchema>;

export function createTextAnchor(binding: RevisionBinding, block: TextBlock, start: number, end: number) {
  if (end > block.text.length || !block.text.slice(start,end).trim()) throw new Error('Select an existing passage.');
  return textAnchorSchema.parse({ binding, blockId: block.id, start, end, quote: block.text.slice(start,end), prefix: block.text.slice(Math.max(0,start-40),start), suffix: block.text.slice(end,end+40) });
}

export function resolveTextAnchor(input: unknown, current: RevisionBinding, blocks: TextBlock[]): 'attached' | 'detached' | 'different-document' {
  const anchor = textAnchorSchema.parse(input);
  const identity = revisionBindingSchema.parse(current);
  for (const key of ['ownerId','projectId','documentId','curriculumPackId','curriculumPackVersion'] as const) {
    if (anchor.binding[key] !== identity[key]) return 'different-document';
  }
  const matches = blocks.filter(block => block.id === anchor.blockId);
  if (matches.length !== 1) return 'detached';
  const text = matches[0].text;
  // Do not search nearby text or guess a new range when the original passage moves.
  return text.slice(anchor.start,anchor.end) === anchor.quote
    && text.slice(Math.max(0,anchor.start-40),anchor.start) === anchor.prefix
    && text.slice(anchor.end,anchor.end+40) === anchor.suffix ? 'attached' : 'detached';
}
