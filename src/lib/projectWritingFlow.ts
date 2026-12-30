import { appendCitedReferences } from './apaReferences';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { newChapterWorkspace, plainChapterText, type ChapterWorkspace, type ChapterSource } from './chapterWorkspace';
import { parseResearchTopic, readResearchList } from './researchFormulation';

type Chapters = Record<string, unknown> & {
  _writingUndo?: Record<string, string>;
  _studyContext?: Record<string, string>; _sectionReviews?: Record<string, string>;
  _objectiveCount?: number; _sourcesLibrary?: ChapterSource[];
};
const sectionData = (chapters: Chapters, key: string): Record<string, string> =>
  chapters[key] && typeof chapters[key] === 'object' && !Array.isArray(chapters[key]) ? chapters[key] as Record<string, string> : {};
export type WritingForm = { title: string; chapters: Chapters; progress: Record<string, number> };
export const objectiveSignature = (data: WritingForm) => JSON.stringify([data.title, sectionData(data.chapters, 'chapter1').specificObjectives || '', data.chapters._objectiveCount === 2 ? 2 : 3]);

export function updateProjectStudyWorkspace(data: WritingForm, next: ChapterWorkspace): WritingForm {
  // Chapter workspaces expose a filtered list and map objective tags to "body".
  // The project source library owns deletions and the original usage tags.
  const existing = Array.isArray(data.chapters._sourcesLibrary) ? data.chapters._sourcesLibrary : [];
  const ids = new Set(existing.map(source => source.id));
  const sources = [...existing, ...next.sources.filter(source => !ids.has(source.id))];
  const chapters = { ...data.chapters, _studyContext: { ...next.context }, _objectiveCount: next.context.objectiveCount === '2' ? 2 : 3, _sourcesLibrary: sources };
  const result = { ...data, chapters };
  if (next.context.objectives?.trim() && next.context.objectives !== data.chapters._studyContext?.objectives) {
    chapters._studyContext._confirmedObjectivesFor = objectiveSignature(result);
  }
  return result;
}
export const writingSections = (type: 'proposal' | 'report', section: string) => {
  const structure = type === 'report' ? reportStructure : proposalStructure;
  const data = structure[section];
  const sections = data?.sections ? Object.entries(data.sections) : [];
  return (sections.length ? sections : data ? [['content', data]] : []).filter(([id]) => id !== 'researchObjectives');
};
const reviewDependencies: Record<string, string[]> = {
  'chapter1.introduction': ['setting', 'population', 'objectives', 'design', 'rationale'],
  'chapter1.background': ['setting', 'population', 'rationale'],
  'chapter1.statementOfProblem': ['setting', 'population', 'rationale'],
  'chapter1.generalObjective': ['setting', 'population'],
  'chapter1.specificObjectives': ['setting', 'population', 'objectives'],
  'chapter1.researchQuestions': ['setting', 'population', 'objectives'],
  'chapter1.justification': ['setting', 'population', 'rationale', 'beneficiaries'],
  'chapter1.significance': ['setting', 'population', 'beneficiaries'],
  'chapter1.scope': ['setting', 'population', 'objectives', 'period'],
  'chapter2.introduction': ['setting', 'population', 'objectives'],
  'chapter2.body': ['setting', 'population', 'objectives', 'variables'],
  'chapter3.studyDesign': ['objectives', 'design'],
  'chapter3.studySetting': ['setting'],
  'chapter3.studyPopulation': ['setting', 'population', 'eligibility'],
  'chapter3.sampleSize': ['population', 'design', 'sample'],
  'chapter3.samplingMethod': ['population', 'design', 'sample', 'sampling'],
  'chapter3.inclusionExclusion': ['population', 'eligibility'],
  'chapter3.studyVariables': ['objectives', 'variables'],
  'chapter3.researchInstruments': ['objectives', 'variables', 'instruments'],
  'chapter3.dataCollection': ['population', 'design', 'sample', 'sampling', 'period', 'instruments', 'collection', 'ethics'],
  'chapter3.dataManagement': ['objectives', 'design', 'variables', 'analysis'],
  'chapter3.dataPresentation': ['objectives', 'presentation'],
  'chapter3.qualityControl': ['design', 'instruments', 'quality'],
  'chapter3.ethicalConsiderations': ['population', 'ethics'],
  'chapter3.limitations': ['design', 'sample', 'sampling', 'limitations'],
  'chapter3.dissemination': ['setting', 'dissemination', 'beneficiaries'],
};

import { analysisState } from './responseAnalysis';
function scopedReviewFingerprint(content: string, title: string, chapters: Chapters, section: string, id: string): string {
  const context = { ...chapters._studyContext };
  // Persisting the same title-derived facts during generation is not a study change.
  try {
    const topic = parseResearchTopic(title,context.population);
    context.setting = context.setting?.trim() || topic.setting;
    context.population = context.population?.trim() || topic.population;
  } catch { /* Incomplete titles have no inferred facts. */ }
  const manuscriptObjectives = readResearchList(sectionData(chapters, 'chapter1').specificObjectives || '').join('\n');
  const objectives = readResearchList(context.objectives || '').join('\n') || manuscriptObjectives;
  const keys = section === 'preliminaryPages' && id !== 'abstract' ? [] :
    reviewDependencies[`${section}.${id}`] || [...new Set([...Object.keys(context).filter(key => !key.startsWith('_') && key !== 'objectiveCount'), 'objectives'])].sort();
  const facts = keys.map(key => [key, key === 'objectives'
    ? [objectives, manuscriptObjectives, chapters._objectiveCount === 2 ? 2 : 3]
    : context[key] || '']);
  const text = plainChapterText(content).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (chapters._responseAnalysis && (section==='chapter4' || section==='chapter5' || id==='abstract')) {
    facts.push(['response-analysis',analysisState(chapters), (chapters._responseAnalysis as {register?:string}).register || '']);
  }
  const sources = (chapters._sourcesLibrary || []).filter(source => source.citationText && text.includes(source.citationText.toLowerCase().replace(/[^a-z0-9]/g, '')))
    .map(source => JSON.stringify([source.id, source.title, source.authors, source.year, source.citationText, source.apaReference, source.url, source.notes, !!source.acceptedOld])).sort();
  const stamp = ['section-review-v2', section, id, content, title, facts, sources];
  if (chapters._publishedData && (section.startsWith('chapter') || section==='appendices' || id==='abstract')) stamp.push('published-data');
  if (typeof chapters._annualSeries==='string' && chapters._annualSeries && (['chapter4','chapter5'].includes(section)||id==='abstract')) stamp.push(chapters._annualSeries);
  return JSON.stringify(stamp);
}

// Keep the three-argument legacy encoder available for existing callers and saved history.
export const reviewFingerprint = (content: string, title: string, chapters: Chapters, section?: string, id?: string) =>
  section !== undefined && id !== undefined ? scopedReviewFingerprint(content, title, chapters, section, id) :
    JSON.stringify([content, title, chapters._studyContext || {}, sectionData(chapters, 'chapter1').specificObjectives || '', chapters._objectiveCount || 3, chapters._sourcesLibrary || []]);

export function sectionReviewed(data: WritingForm, section: string, id: string, content = sectionData(data.chapters, section)[id] || ''): boolean {
  const stamp = data.chapters._sectionReviews?.[`${section}.${id}`];
  if (!stamp || !plainChapterText(content) || /\[\[/.test(content) || section==='appendices' && /pending supervisor review:/i.test(content)) return false;
  const current = reviewFingerprint(content, data.title, data.chapters, section, id);
  if (stamp === current) return true;
  // Compare the historical inputs, never re-stamp or mutate an old saved review.
  try {
    const old: unknown = JSON.parse(stamp);
    if (!Array.isArray(old) || old.length !== 6 || typeof old[0] !== 'string' || typeof old[1] !== 'string' ||
      !old[2] || typeof old[2] !== 'object' || Array.isArray(old[2]) || typeof old[3] !== 'string' ||
      typeof old[4] !== 'number' || !Array.isArray(old[5])) return false;
    const previous: Chapters = { _studyContext: old[2], chapter1: { specificObjectives: old[3] }, _objectiveCount: old[4], _sourcesLibrary: old[5] };
    return reviewFingerprint(old[0], old[1], previous, section, id) === current;
  } catch { return false; }
}

export function mergeActiveWriting(data: WritingForm, type: 'proposal' | 'report', section: string, id: string, content: string | undefined, reviewed: boolean, resume = { section, component: id }): WritingForm {
  const chapters: Chapters = { ...data.chapters, [section]: { ...sectionData(data.chapters, section), ...(content === undefined ? {} : { [id]: content }) }, _activeWritingStep: resume,
    _sectionReviews: { ...data.chapters._sectionReviews } };
  const value = content ?? sectionData(chapters, section)[id] ?? '';
  const previous = sectionData(data.chapters, section)[id];
  if (/^chapter[1-5]$/.test(section) && typeof previous === 'string' && previous.trim() && previous !== value) {
    chapters._writingUndo = { ...data.chapters._writingUndo, [section+'.'+id]:previous };
  }
  if (reviewed && plainChapterText(value) && !/\[\[/.test(value)) chapters._sectionReviews[`${section}.${id}`] = reviewFingerprint(value, data.title, chapters, section, id);
  else delete chapters._sectionReviews[`${section}.${id}`];
  const result = { ...data, chapters, progress: { ...data.progress } };
  if(section!=='references' && value && chapters._sourcesLibrary?.length){
    const existing=sectionData(chapters,'references');
    const references=appendCitedReferences(existing.content||'',value,chapters._sourcesLibrary);
    if(references!==(existing.content||'')){
      chapters.references={...existing,content:references};
      delete chapters._sectionReviews['references.content'];
    }
  }
  return recalculateWritingProgress(result, type);
}

export function recalculateWritingProgress(data: WritingForm, type: 'proposal' | 'report'): WritingForm {
  const result = { ...data, progress: { ...data.progress } };
  for (const key of Object.keys(type === 'report' ? reportStructure : proposalStructure)) {
    const fields = writingSections(type, key);
    result.progress[key] = fields.length ? Math.round(fields.filter(([field]) => sectionReviewed(result, key, String(field))).length / fields.length * 100) : 0;
  }
  return result;
}

export function projectChapterWorkspace(data: WritingForm, type: 'proposal' | 'report', section: string, userId = 'draft'): ChapterWorkspace | null {
  if (!['chapter1', 'chapter2', 'chapter3'].includes(section)) return null;
  const ids = writingSections(type, section).map(([id]) => String(id));
  const w = newChapterWorkspace(userId, type, section as ChapterWorkspace['chapterKey'], data.title || 'Untitled study', ids);
  const objectives = sectionData(data.chapters, 'chapter1').specificObjectives || '';
  const context = { ...data.chapters._studyContext, objectiveCount: String(data.chapters._objectiveCount === 2 ? 2 : 3) } as Record<string, string>;
  // A changed manuscript objective must not leave an older confirmed copy active.
  if (objectives) {
    context._manuscriptObjectives = objectives;
    if (sectionReviewed(data, 'chapter1', 'specificObjectives', objectives)) context.objectives = objectives;
    else if (context._confirmedObjectivesFor !== objectiveSignature(data)) delete context.objectives;
  }
  const sources: ChapterSource[] = Array.isArray(data.chapters._sourcesLibrary) ? data.chapters._sourcesLibrary.flatMap(source => {
    const use = source.intendedUse || '';
    let target: string | null = ids.includes(use) ? use : null;
    if (!use) target = '';
    // The Sources menu uses chapter-wide categories as well as exact section IDs.
    if (section === 'chapter2' && use === 'literatureIntroduction') target = 'introduction';
    if (section === 'chapter2' && /^objective[123]$/.test(use) && Number(use.at(-1)) <= Number(context.objectiveCount)) target = 'body';
    if (section === 'chapter3' && use === 'methodology') target = '';
    return target === null ? [] : [{ ...source, notes: source.notes || '', intendedUse: target }];
  }) : [];
  return { ...w, id: `project-${userId}-${section}`, context,
    sections: Object.fromEntries(ids.map(id => [id, { content: sectionData(data.chapters, section)[id] || '', status: sectionReviewed(data, section, id) ? 'reviewed' : 'drafting' }])),
    sources };
}
