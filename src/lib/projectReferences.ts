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

export function referenceParagraph(reference: string) {
  const text = reference.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return '<p style="padding-left:0.5in; text-indent:-0.5in; margin:0; line-height:2;">' + text + '</p>';
}

// A structured entry may sit beside pasted, wrapped or manually formatted text.
// Only touch the one paragraph we can identify without guessing.
export function replaceReferenceEntry(html: string, previous: string, replacement?: string) {
  const normal = (s: string) => s.replace(/\s+/g,' ').trim();
  const matches = [...html.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/gi)]
    .filter(m => normal(stripHtmlWithBreaks(m[0])) === normal(previous));
  if (matches.length !== 1 || matches[0].index === undefined) return null;
  const {index, 0: paragraph} = matches[0];
  return html.slice(0,index) + (replacement ? referenceParagraph(replacement) : '') + html.slice(index + paragraph.length);
}
