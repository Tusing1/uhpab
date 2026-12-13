import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';

export type ManuscriptReferenceLink = { text: string; anchor: string; authors: string[]; year: string };
const plain = (nodes: DOMNode[]): string => nodes.map(node => node instanceof Text ? node.data : node instanceof Element ? plain(node.children as DOMNode[]) : '').join('');
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Links identify readable bibliography entries, not verified source authenticity. */
export function manuscriptReferenceLinks(html: string): ManuscriptReferenceLink[] {
  const nodes = htmlToDOM(html);
  const entries: string[] = [];
  const visit = (items: DOMNode[]) => {
    for (const node of items) {
      if (node instanceof Element && ['p', 'li'].includes(node.name)) entries.push(plain(node.children as DOMNode[]).trim());
      else if (node instanceof Element) visit(node.children as DOMNode[]);
      else if (node instanceof Text && node.data.trim()) entries.push(...node.data.split(/\n+/).map(value => value.trim()).filter(Boolean));
    }
  };
  visit(nodes);
  return entries.flatMap((text, index) => {
    if (/\[\[|\.{4,}|add (?:full|reference|source)|placeholder/i.test(text)) return [];
    const match = text.match(/^(.+?)\s*\(((?:19|20)\d{2}[a-z]?|n\.d\.)\)\.\s*(\S.+)$/u);
    if (!match) return [];
    const author = match[1].trim();
    const person = author.match(/^([\p{L}'’-]+),\s*[A-Z]\./u);
    const multiple = person && /(?:&|,\s*[\p{L}'’-]+,\s*[A-Z]\.)/u.test(author);
    const authors = person ? [multiple ? `${person[1]} et al.` : person[1]] : [author.replace(/\.$/, '')];
    return [{ text, anchor: `manuscript_ref_${index + 1}`, authors, year: match[2] }];
  });
}

export function manuscriptCitationSpans(text: string, references: ManuscriptReferenceLink[]) {
  const candidates: Array<{ start: number; end: number; anchor: string }> = [];
  for (const reference of references) for (const author of reference.authors) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escape(author).replace(/ /g, '\\s+')}\\s*(?:,\\s*|\\(\\s*)${escape(reference.year)}(?![\\p{L}\\p{N}])\\)?`, 'gu');
    for (const match of text.matchAll(pattern)) candidates.push({ start: match.index!, end: match.index! + match[0].length, anchor: reference.anchor });
  }
  // Do not guess between two entries with the same author/year, or overlapping names.
  return candidates.filter(item => !candidates.some(other => other !== item && other.start < item.end && other.end > item.start))
    .sort((a, b) => a.start - b.start);
}
