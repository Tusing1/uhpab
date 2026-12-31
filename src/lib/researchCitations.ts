export type ResearchCitation = { key: string; author: string; year: string; text: string };
export type ResearchReference = { text: string; key?: string };

const yearPattern = '(?:(?:19|20)\\d{2}[a-z]?|n\\.\\s*d\\.)';
const aliases: Record<string, string> = {
  moh: 'ministryofhealth', cdc: 'centersfordiseasecontrolandprevention',
  who: 'worldhealthorganization', worldhealthorganisation: 'worldhealthorganization',
  unicef: 'unitednationschildrensfund',
  iarc: 'internationalagencyforresearchoncancer',
  ubos: 'ugandabureauofstatistics',
  uhpab: 'ugandahealthprofessionsassessmentboard',
};
export function organisationNames(author:string) {
  const name=author.replace(/\s+\[[A-Z]+\]$/, '').trim();
  const key=name.toLowerCase().replace(/[^a-z]/g,'');
  const canonical=aliases[key] ?? key;
  const short=Object.keys(aliases).find(a=>a.length<=6 && aliases[a]===canonical);
  if(!short || (key===short && name!==short.toUpperCase())) return [author];
  const acronym=short.toUpperCase();
  return [...new Set([author,name,acronym,name+' ['+acronym+']'])];
}
const authorKey = (author: string) => {
  const first = author.replace(/\s*\[[^\]]+\]/g, '').split(/\s+(?:et\s+al\.?|and)\b|\s*&\s*|,/i)[0];
  const key = first.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  return aliases[key] || key;
};
export const researchCitationKey = (author: string, year: string) => `${authorKey(author)}:${year.toLowerCase().replace(/\s+/g, '')}`;

/** Bibliographic completeness only; never evidence that a source or claim is genuine. */
export function hasReadableResearchReference(content: string, author: string, year: string): boolean {
  const key = researchCitationKey(author, year);
  return parseResearchReferences(content.replace(/\s*\(Eds?\.\)\s*\./gi, '')).some(entry => entry.key === key
    && !/\[\[|\b(?:placeholder|unresolved|unverified|add full|details needed)\b/i.test(entry.text)
    && /\)\s*\.\s*\S.{10,}/.test(entry.text));
}

/** APA author-year matching, not a check of source existence or factual support. */
export function extractResearchCitations(text: string): ResearchCitation[] {
  const found = new Map<string, ResearchCitation>();
  const add = (author: string, year: string, raw: string) => {
    if (!/[A-Za-z]/.test(author) || /^(?:p{1,2}\.?|n|age|aged|between|from|in|since|during|period|year)$/i.test(author.trim())) return;
    const key = researchCitationKey(author.trim(), year);
    if (!found.has(key)) found.set(key, { key, author: author.trim(), year, text: raw });
  };
  for (const group of text.matchAll(/\(([^()]+)\)/g)) {
    for (const part of group[1].split(';')) {
      const match = part.trim().match(new RegExp(`^([\\p{L}][^;]*?),\\s*(${yearPattern})(?=\\b|,|$)`, 'iu'));
      if (!match) continue;
      add(match[1], match[2], group[0]);
      const rest = part.slice(part.indexOf(match[2]) + match[2].length);
      for (const extra of rest.matchAll(new RegExp(`,\\s*(${yearPattern})(?=\\b|,|$)`, 'gi'))) add(match[1], extra[1], group[0]);
    }
  }
  const narrative = new RegExp(`\\b([\\p{Lu}][\\p{L}'\u2019-]*(?:\\s+(?:et\\s+al\\.?|and|&|of|the|for|on|[\\p{Lu}][\\p{L}'\u2019-]*)){0,10})(?:\\s*\\[[A-Z]+\\])?\\s*\\((${yearPattern})\\)`, 'gu');
  // A heading cannot supply the author of the next paragraph. Keep soft wraps.
  for (const paragraph of text.split(/\r?\n[ \t]*\r?\n/)) {
    for (const match of paragraph.matchAll(narrative)) add(match[1].replace(/^(?:According to|As reported by|As|The|Although|While|Whereas|Unlike|However|Both|Similarly|Conversely|Because|Since|In contrast to)\s+(?:the\s+)?/i, '').replace(/['’]s$/i, ''), match[2], match[0]);
  }
  return [...found.values()];
}

// In-text keys use only the year, including for dated institutional webpages.
export const referenceDate = new RegExp('^([^()]{2,800})\\(('+yearPattern+')(?:,\\s*(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\\s+(?:0?[1-9]|[12]\\d|3[01]))?)?\\)\\s*\\.','i');
/** Keep wrapped entries together; never match an author in one entry to a year in another. */
export function parseResearchReferences(text: string): ResearchReference[] {
  const entries: string[] = [];
  for (const paragraph of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    let current = '';
    for (const line of paragraph.split('\n').map(line => line.trim()).filter(Boolean)) {
      if (/^(?:references|bibliography)$/i.test(line)) continue;
      const startsEntry = referenceDate.test(line);
      if (startsEntry && current) { entries.push(current); current = ''; }
      current += `${current ? ' ' : ''}${line}`;
    }
    if (current) entries.push(current);
  }
  return entries.map(entry => {
    const match = entry.match(referenceDate);
    return { text: entry, ...(match ? { key: researchCitationKey(match[1].trim().replace(/\.$/, ''), match[2]) } : {}) };
  });
}
