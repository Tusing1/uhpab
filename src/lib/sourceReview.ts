import { extractResearchCitations, parseResearchReferences } from './researchCitations';
import { stripHtmlWithBreaks } from './uhpabWritingEngine';

export function doiIn(text: string) {
  let value = text.match(/\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i)?.[0].replace(/[.,;:]+$/, '') || '';
  while (value.endsWith(')') && value.split(')').length > value.split('(').length) value = value.slice(0,-1);
  return value.toLowerCase();
}

const plain = (value: unknown) => typeof value === 'string'
  ? stripHtmlWithBreaks(value).replace(/\s+/g, ' ').trim() : '';
const normalized = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const yearNow = () => new Date().getFullYear();

export function referenceRisks(html: string, year = yearNow()) {
  const seen = new Set<string>();
  const issues: string[] = [];
  for (const entry of parseResearchReferences(stripHtmlWithBreaks(html))) {
    const doi = doiIn(entry.text);
    if (doi && seen.has(doi)) issues.push('The DOI ' + doi + ' appears in more than one entry. Compare the titles before merging.');
    if (doi) seen.add(doi);
    if (!doi && /doi\.org\/|\bdoi\s*:|\b10\.\d{4,9}\//i.test(entry.text)) issues.push('Check the incomplete DOI in “' + entry.text.slice(0,60) + '…”.');
    const date = entry.text.match(/\(((?:19|20)\d{2})[a-z]?\)/i);
    if (date && Number(date[1]) > year) issues.push('Confirm the publication status and date of “' + entry.text.slice(0,60) + '…”.');
  }
  return issues;
}

export type SourceCandidate = { title:string; reference:string; doi:string; author:string; year:string; url:string };

export function lookupRequest(value: string) {
  const query = value.trim();
  if (!query || query.length > 400 || /[\r\n]|\S+@\S+/.test(query)) throw Error('Enter just a DOI or one publication title without personal details.');
  const doi = doiIn(query);
  if (doi) return { doi, query, endpoint:'https://api.crossref.org/works/' + encodeURIComponent(doi) };
  if (/^https?:\/\/|^www\.|^doi\s*:|^10\.\d|^doi\.org\//i.test(query) || /^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(query))
    throw Error('For websites, copy the actual author, date, page title and URL into the manual reference field. For articles, check the DOI.');
  if (normalized(query).length < 8) throw Error('Use the full publication title or its DOI.');
  return { doi, query, endpoint:'https://api.crossref.org/works?rows=5&query.bibliographic=' + encodeURIComponent(query) };
}

type Work = {
  DOI?:string; title?:string[]; author?:Array<{name?:string; family?:string; given?:string}>;
  published?:DateParts; issued?:DateParts; 'published-print'?:DateParts; 'published-online'?:DateParts;
  'container-title'?:string[]; publisher?:string; volume?:string; issue?:string; page?:string;
};
type DateParts = {'date-parts'?:number[][]};

export function sourceCandidate(work: Work, request: ReturnType<typeof lookupRequest>): SourceCandidate | null {
  const doi = doiIn(plain(work?.DOI));
  const title = plain(work?.title?.[0]);
  if (!doi || doi !== plain(work.DOI).toLowerCase() || !title) return null;
  if (request.doi ? request.doi !== doi : normalized(title) !== normalized(request.query)) return null;
  const year = [work.published, work['published-print'],work['published-online'],work.issued]
    .map(part => part?.['date-parts']?.[0]?.[0]).find(Boolean);
  if (!year || !Number.isInteger(year) || year < 1000 || year > yearNow()) return null;
  const authors = Array.isArray(work.author) ? work.author : [];
  const names = authors.map(a => {
    const family = plain(a?.family);
    if (!family) return plain(a?.name);
    const initials = plain(a.given).split(/\s+/).filter(Boolean).map(x => x.charAt(0).toUpperCase()+'.').join(' ');
    return family + (initials ? ', '+initials : '');
  });
  if (!names.length || names.some(n=>!n)) return null;
  const byline = names.length === 1 ? names[0] : names.length > 20
    ? names.slice(0,19).join(', ') + ', … ' + names[names.length-1]
    : names.slice(0,-1).join(', ') + ', & ' + names[names.length-1];
  const source = plain(work['container-title']?.[0]) || plain(work.publisher);
  if (!source) return null;
  const volume = plain(work.volume), issue = plain(work.issue), pages = plain(work.page);
  const url = 'https://doi.org/' + doi;
  const journal = source + (volume ? ', '+volume+(issue ? '('+issue+')' : '') : '') + (pages ? ', '+pages : '');
  const reference = byline + ' (' + year + '). ' + title + (/[.?!]$/.test(title) ? ' ' : '. ') + journal + '. ' + url;
  const surnames = authors.map(a => plain(a.family) || plain(a.name));
  const author = surnames.length > 2 ? surnames[0]+' et al.' : surnames.join(' & ');
  return {doi,title,author,year:String(year),reference,url};
}

export async function lookupSource(value:string, signal:AbortSignal): Promise<SourceCandidate[]> {
  const request = lookupRequest(value);
  const response = await fetch(request.endpoint, {signal, referrerPolicy:'no-referrer', credentials:'omit'});
  if (!response.ok) throw Error('Crossref could not return the record. Check the DOI or enter details from the original publication.');
  const {message} = await response.json();
  const works:Work[] = request.doi ? [message] : (Array.isArray(message?.items) ? message.items : []);
  const choices = works.map(work=>sourceCandidate(work,request)).filter((item):item is SourceCandidate=>!!item);
  if (!choices.length) throw Error('No complete record matched the DOI or exact title. Check the publication or enter it manually.');
  return Array.from(new Map(choices.map(c => [c.doi,c])).values());
}

/** Only newly introduced markers are screened. Matching metadata cannot prove a claim. */
export function checkDraftSources(before:string, after:string, bibliography:string, sources:unknown) {
  const original=stripHtmlWithBreaks(before);
  const proposed=stripHtmlWithBreaks(after);
  const refs=stripHtmlWithBreaks(bibliography);
  const library=Array.isArray(sources)?sources.filter(item=>item && typeof item.apaReference==='string' && !item.apaReference.includes('[[')):[];
  const entries=[refs,...library.map(item=>stripHtmlWithBreaks(item.apaReference))].join('\n\n');
  const allowed=new Set(extractResearchCitations(original).map(c=>c.key));
  for(const entry of parseResearchReferences(entries)){
    if(entry.key && !/\[\[|placeholder|unverified|details needed/i.test(entry.text) && /\)\s*\.\s*\S.{10,}/.test(entry.text)) allowed.add(entry.key);
  }
  const unknown=extractResearchCitations(proposed).filter(c=>!allowed.has(c.key));
  if(unknown.length) throw new Error('Draft withheld. Add a complete source for '+unknown.slice(0,3).map(c=>c.author+', '+c.year).join(' and ')+' or revise the evidence. Your original text is unchanged.');
  const identifiers=(value:string)=>Array.from(value.matchAll(/\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi),m=>doiIn(m[0]));
  const known=new Set(identifiers(original+'\n'+entries));
  if(identifiers(proposed).some(id=>!known.has(id))) throw new Error('Draft withheld. The draft introduced a DOI outside your sources. Check the publication before trying again.');
}

export function compareRecord(reference:string, record:SourceCandidate) {
  const text=stripHtmlWithBreaks(reference);
  const [byline, ...rest]=text.split(/\((?:19|20)\d\d[a-z]?\)/i);
  const titleParts=rest.join(' ').trim().replace(/^\.\s*/, '').split(/[.?!]\s+/);
  const title=normalized(record.title);
  const matchesTitle=title && titleParts.some((_,i)=>normalized(titleParts.slice(0,i+1).join(' '))===title);
  const first=normalized(record.author.split(/ et al\.| & /)[0]);
  const year=reference.match(/\(((?:19|20)\d\d)[a-z]?\)/i)?.[1];
  return [
    doiIn(reference)!==record.doi && 'DOI',
    !matchesTitle && 'title',
    year!==record.year && 'year',
    !(' '+normalized(byline)+' ').startsWith(' '+first+' ') && 'first author'
  ].filter(Boolean);
}

export type ManagedEntry = {id:string;reference:string;acceptedOld?:boolean;year?:string};

// Only automate unambiguous APA personal-name lists; organisations and
// unfamiliar bylines stay on the existing manual path.
export function citationByline(names:string) {
  const personal = /^([\p{L}’' -]+),\s*(?:\p{Lu}\.\s*-?\s*)+$/u;
  const parts = names.trim().split(/,\s*(?:&\s*)?(?=[\p{L}’' -]+,)/u);
  const authors = parts.map(part=>part.match(personal)?.[1]?.trim());
  if (!authors.every(Boolean)) return '';
  return authors.length > 2 ? authors[0]+' et al.' : authors.join(' & ');
}

type Location = {section:string; component:string; label:string; text:string};
export function referenceMap(items:ManagedEntry[], steps:Location[]) {
  const locations = new Map<string,Location[]>();
  for(const step of steps) {
    if(step.section==='references' || !step.text) continue;
    for(const citation of extractResearchCitations(step.text)){
      const uses = locations.get(citation.key) || [];
      uses.push(step);
      locations.set(citation.key,uses);
    }
  }
  const counts = new Map<string,number>();
  const rows = items.map(item=>{
    const text = plain(item.reference);
    const key = parseResearchReferences(text)[0]?.key;
    const doi = doiIn(text);
    const identity = normalized(text);
    for(const id of [key,doi,identity]) if(id) counts.set(id,(counts.get(id)||0)+1);
    return {item,text,key,doi,identity};
  });
  const repeated = (value?:string)=>!!value && (counts.get(value)||0)>1;
  return rows.map(({item,text,key,doi,identity})=>{
    const uses = key ? locations.get(key) || [] : [];
    const warnings:string[] = [];
    if(!key || /\[\[|placeholder|unverified|details needed/i.test(text) || !/\)\s*\.\s*\S.{10,}/.test(text))
      warnings.push('Check missing publication details');
    if(repeated(doi)) warnings.push('Repeated DOI: compare both records');
    else if(repeated(identity)) warnings.push('Possible duplicate reference');
    else if(repeated(key)) warnings.push('Same first author and year: check authors and year suffixes');
    if(!doi && /doi\.org\/|\bdoi\s*:|\b10\.\d{4,9}\//i.test(text)) warnings.push('Incomplete DOI');
    return {item,uses,warnings,ambiguous:repeated(key)};
  });
}
export function bibliographyRows(content:string, items:ManagedEntry[], query='') {
  const key=(v:string)=>stripHtmlWithBreaks(v).replace(/\s+/g,' ').trim().toLowerCase();
  const rows=items.filter(item=>item && typeof item.reference==='string').slice();
  const byReference=new Map<string,ManagedEntry[]>();
  for(let i=rows.length-1;i>=0;i--){
    const k=key(rows[i].reference);
    const entries=byReference.get(k) || [];
    entries.push(rows[i]);
    byReference.set(k,entries);
  }
  const result=parseResearchReferences(stripHtmlWithBreaks(content)).map(({text},i)=>
    byReference.get(key(text))?.pop() ?? {id:'legacy-'+i,reference:text,acceptedOld:false});
  const visible=content.trim()?result:rows;
  return !query.trim()?visible:visible.filter(row=>key(row.reference).includes(query.trim().toLowerCase()));
}
