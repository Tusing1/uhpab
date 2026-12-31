import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';
import { organisationNames, referenceDate } from './researchCitations';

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
  return entries.flatMap((entry, index) => {
    // Bibliography exports collapse typographic spaces, including those in journal titles.
    const text=entry.replace(/\s+/g,' ');
    if (/\[\[|\.{4,}|add (?:full|reference|source)|placeholder/i.test(text)) return [];
    const dated=text.match(referenceDate);
    const match = dated && text.slice(dated[0].length).trim().length>1 ? dated
      : text.match(/^(.+?)\s*\(((?:19|20)\d{2}[a-z]?|n\.d\.)\)\.\s*(\S.+)$/u);
    if (!match) return [];
    const author = match[1].trim();
    const people = [...author.matchAll(/(?:^|,\s*(?:&\s*)?)([\p{L}'’-]+(?: [\p{L}'’-]+)*),\s*\p{Lu}\./gu)];
    const first = people[0]?.[1];
    const authors = !first ? organisationNames(author.replace(/\.$/, '')) : people.length===1 ? [first]
      : people.length===2 ? [first+' & '+people[1][1],first+' and '+people[1][1]] : [first+' et al.'];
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
