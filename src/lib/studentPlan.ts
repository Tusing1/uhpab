import { getComponentContent } from './studentContent';
import { sectionReviewed, writingSections, type WritingForm } from './projectWritingFlow';
import { extractResearchCitations, parseResearchReferences, type ResearchCitation } from './researchCitations';
import { stripHtmlWithBreaks } from './uhpabWritingEngine';

type Kind = 'proposal' | 'report';
type Form = Pick<WritingForm, 'title' | 'chapters'> & {progress?: Record<string, number>};
export const studentSections = (type: Kind) => ['preliminaryPages','chapter1','chapter2','chapter3', ...(type === 'report' ? ['chapter4','chapter5'] : []),'references','appendices'];
const placeholder = /\[\[|\b(?:placeholder|unresolved|unverified|add full|details needed|TODO|TBD|insert here)\b/i;

export function citationAudit(text: string, bibliography: string) {
  const citations = extractResearchCitations(text);
  const cited = new Set(citations.map(c => c.key));
  const entries = parseResearchReferences(bibliography.replace(/\s*\(Eds?\.\)\s*\./gi, ''));
  const keys = new Set<string>();
  const repeated = new Set<string>();
  const incomplete: string[] = [];
  const unused: string[] = [];
  for (const entry of entries) {
    if (!entry.key || placeholder.test(entry.text) || !/\)\s*\.\s*\S.{10,}/.test(entry.text)) {
      incomplete.push(entry.text);
      continue;
    }
    if (keys.has(entry.key)) repeated.add(entry.key);
    keys.add(entry.key);
    if (!cited.has(entry.key)) unused.push(entry.text);
  }
  const matchedCount = [...cited].filter(key => keys.has(key) && !repeated.has(key)).length;
  return { citations, matchedCount, incomplete, unused, repeated: [...repeated], missing: citations.filter(c => !keys.has(c.key)), keys };
}

type SavedProject = { type: Kind; progress?: Record<string, number>; chapters?: Form['chapters']; title?: string };
type SectionCounts = Readonly<{ total: number; filled: number; reviewed: number }>;
const progressCache = new WeakMap<object, SectionCounts>();

// Keep list counts aligned with the roadmap, without running a citation audit on every manuscript.
function sectionState(data: WritingForm, section: string, component: string) {
  const value = getComponentContent(data.chapters, section, component);
  const text = value ? stripHtmlWithBreaks(value).replace(/&nbsp;|\u00a0/g, ' ').trim() : '';
  const pending = section === 'appendices' && /pending supervisor review:/i.test(text);
  const checked = Boolean(!pending && text && sectionReviewed(data, section, component, value));
  return { text, pending, checked };
}

export function savedSectionCounts(project: SavedProject): SectionCounts | null {
  const cached = progressCache.get(project);
  if (cached) return cached;
  const sections = studentSections(project.type);
  if (!project.chapters || !Object.keys(project.chapters).some(key => sections.includes(key))) return null;
  const data = {title: project.title || '', chapters: project.chapters, progress: project.progress || {}};
  let total = 0, filled = 0, reviewed = 0;
  for (const section of sections) {
    for (const [key] of writingSections(project.type, section)) {
      total++;
      const {text, checked} = sectionState(data, section, String(key));
      if (text) filled++;
      if (checked) reviewed++;
    }
  }
  const counts = {total, filled, reviewed};
  progressCache.set(project, counts);
  return counts;
}

export function savedProgress(project: SavedProject) {
  const counts = savedSectionCounts(project);
  if (counts) return counts.total ? Math.round(counts.reviewed / counts.total * 100) : 0;
  // List summaries without chapter data only have weighted, previously saved review progress.
  let count = 0, sum = 0;
  for (const section of studentSections(project.type)) {
    const value = project.progress?.[section];
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const size = writingSections(project.type, section).length;
    count += size;
    sum += size * Math.min(100, Math.max(0, value));
  }
  return count ? Math.round(sum / count) : 0;
}

export function studentPlan(form: Form, type: Kind) {
  const data = { ...form, progress: form.progress || {}, chapters: form.chapters || {} };
  const sections = studentSections(type);
  const steps = sections.flatMap(section => writingSections(type, section).map(([id, meta]) => {
    const component = String(id);
    const {text, pending, checked} = sectionState(data, section, component);
    const label = typeof meta === 'object' && meta && 'title' in meta ? String(meta.title) : component;
    const status = !text ? 'Empty' : pending ? 'Pending supervisor review' : /\[\[/.test(text) ? 'Check placeholder' : checked ? 'Reviewed' :
      data.chapters._sectionReviews?.[section + '.' + component] ? 'Review again' : 'Draft';
    return { section, component, label, text, checked, status };
  }));
  const refs = steps.find(step => step.section === 'references')!;
  const chapters = steps.filter(step => step.section.startsWith('chapter'));
  const body = steps.filter(step => step.section !== 'references' && step.text);
  const audit = citationAudit(body.map(step => step.text).join('\n\n'), refs.text);
  const missing = audit.missing.map(citation => ({
    citation, step: body.find(step => step.text.includes(citation.text)) || refs,
  }));
  const reviewed = steps.filter(s => s.checked).length;
  const remaining = steps.filter(s => s.status !== 'Reviewed');
  const next = remaining.find(s => s.status === 'Check placeholder' || s.status === 'Review again')
    || remaining.find(s => s.section.startsWith('chapter'))
    || (missing.length || audit.incomplete.length || audit.repeated.length || audit.unused.length ? refs : undefined)
    || remaining.find(s => s.section === 'references') || remaining[0];
  return { steps, remaining, reviewed, next, refs, missing, audit, chapters,
    percent: steps.length ? Math.round(reviewed * 100 / steps.length) : 0,
    drafted: steps.filter(s => s.text && !s.checked).length };
}

export function citationLabel(c: ResearchCitation) {
  return c.author + ', ' + c.year;
}
export type StudentPlan = ReturnType<typeof studentPlan>;
export type PlanStep = StudentPlan['steps'][number];
