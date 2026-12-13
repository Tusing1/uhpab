import { parseResearchReferences } from './researchCitations';
import { stripHtmlWithBreaks } from './uhpabWritingEngine';

export function hasProjectReference(references: { content?: string; items?: Array<{ reference?: string }> } | undefined, reference: string): boolean {
  const key = (text: string) => stripHtmlWithBreaks(text).replace(/\s+/g, ' ').trim().toLowerCase();
  const target = key(reference);
  if (!target) return false;
  const content = references?.content || '';
  return key(content) === target || parseResearchReferences(stripHtmlWithBreaks(content)).some(entry => key(entry.text) === target)
    || (references?.items || []).some(item => key(item.reference || '') === target);
}

/** Counts listed entries, not verified sources or an assessment of APA correctness. */
export function projectReferenceCount(references: unknown): number {
  if (!references || typeof references !== 'object' || Array.isArray(references)) return 0;
  const data = references as { content?: unknown; items?: unknown };
  const entries = parseResearchReferences(typeof data.content === 'string' ? stripHtmlWithBreaks(data.content) : '');
  if (Array.isArray(data.items)) {
    for (const item of data.items) {
      if (item && typeof item === 'object' && 'reference' in item && typeof item.reference === 'string') {
        entries.push(...parseResearchReferences(stripHtmlWithBreaks(item.reference)));
      }
    }
  }
  return new Set(entries.map(entry => entry.text.replace(/\s+/g, ' ').trim()).filter(Boolean)).size;
}
