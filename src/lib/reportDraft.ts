import { v5 } from 'uuid';
import { readFramework } from './studyFramework';
import { instrumentFromProject } from './researchInstrument';
import type { Project } from '@/types';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { defaultProjectProgress, projectToDatabase } from './projectPersistence';

export function sharedReportChapters(source: Project) {
  const chapters: Project['chapters'] = { preliminaryPages: {}, chapter4: {}, chapter5: {}, _sectionReviews: {}, _tableFigureRegister: [] };
  if(source.chapters._publishedData === true) chapters._publishedData=true;
  for (const key of ['chapter1', 'chapter2', 'chapter3', 'references', '_sourcesLibrary']) if (source.chapters[key] !== undefined) chapters[key] = structuredClone(source.chapters[key]);
  if (Array.isArray(source.chapters._dataQuestions)) chapters._dataQuestions = structuredClone(source.chapters._dataQuestions);
  const instrument=instrumentFromProject(source);
  if(instrument) chapters._researchInstrument=structuredClone(instrument);
  if (Array.isArray(source.chapters._literatureNotes)) chapters._literatureNotes = structuredClone(source.chapters._literatureNotes);
  if (readFramework(source.chapters._conceptualFramework).enabled) chapters._conceptualFramework = readFramework(source.chapters._conceptualFramework);
  const context = source.chapters._studyContext;
  chapters._studyContext = Object.fromEntries(['setting', 'population', 'objectives', 'design', 'sampling', 'objectiveCount'].flatMap(key => context && typeof context === 'object' && !Array.isArray(context) && typeof (context as Record<string, unknown>)[key] === 'string' ? [[key, (context as Record<string, string>)[key]]] : []));
  chapters._objectiveCount = source.chapters._objectiveCount === 2 ? 2 : 3;
  const sharedAppendices = Object.keys(reportStructure.appendices.sections || {}).filter(key => Object.prototype.hasOwnProperty.call(proposalStructure.appendices.sections || {}, key));
  const appendix = source.chapters.appendices;
  chapters.appendices = Object.fromEntries(sharedAppendices.flatMap(key => appendix && typeof appendix === 'object' && !Array.isArray(appendix) && Object.prototype.hasOwnProperty.call(appendix, key) ? [[key, structuredClone((appendix as Record<string, unknown>)[key])]] : []));
  return chapters;
}

// Stable primary key makes concurrent inserts and retries safe without an upsert.
export function draftFromSavedProposal(displayed: Project, saved: Project | null, owner: string): Project {
  if (!saved || saved.type !== 'proposal' || displayed.type !== 'proposal' || saved.id !== displayed.id ||
      saved.userId !== owner || displayed.userId !== owner || saved.updatedAt !== displayed.updatedAt ||
      saved.schoolId !== displayed.schoolId) throw Error('Proposal changed or unavailable. Reload before creating a report.');
  const now = new Date().toISOString();
  const report: Project = {
    id: v5(JSON.stringify(['uhpab-report-v1', owner, saved.id]), v5.URL),
    title: saved.title, userId: owner, schoolId: saved.schoolId, type: 'report',
    createdAt: now, updatedAt: now, progress: defaultProjectProgress('report'),
    chapters: {...sharedReportChapters(saved), _reportOrigin: {proposalId:saved.id, updatedAt:saved.updatedAt}},
  };
  projectToDatabase(report);
  return report;
}

export function originId(report: Project) {
  const link = report.chapters._reportOrigin ?? report.chapters._studyLink;
  if (report.type === 'report' && link && typeof link === 'object' && 'proposalId' in link && typeof link.proposalId === 'string') return link.proposalId;
}
