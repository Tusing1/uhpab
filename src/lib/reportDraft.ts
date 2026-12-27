import { v5 } from 'uuid';
import { readFramework } from './studyFramework';
import { getComponentContent } from './studentContent';
import { reviewObjectives, objectiveKey } from './literatureNotes';
import { writingSections } from './projectWritingFlow';
import { addStudies } from './apaEvidence';
import { analysisBasis, isSimulatedResponseData } from './responseAnalysis';
import { instrumentFromProject } from './researchInstrument';
import type { Project } from '@/types';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { defaultProjectProgress, projectToDatabase } from './projectPersistence';

export function sharedReportChapters(source: Project) {
  const chapters: Project['chapters'] = { preliminaryPages: {}, chapter4: {}, chapter5: {}, _sectionReviews: {}, _tableFigureRegister: [] };
  if(source.chapters._publishedData === true) {
    chapters._publishedData=true;
    for(const key of ['definitions','acronyms']){
      const text=getComponentContent(source.chapters,'preliminaryPages',key);
      if(text.trim() && !text.includes('[['))chapters.preliminaryPages[key]=text;
    }
  }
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

// A report may have been started before the proposal was finished. Never
// synchronise over wording, response columns, results or review decisions.
export function proposalGaps(report: Project, proposal: Project) {
  if (!report.userId || report.userId !== proposal.userId || report.schoolId !== proposal.schoolId ||
      proposal.type !== 'proposal' || originId(report) !== proposal.id || report.title !== proposal.title) return null;
  const objectives = (p: Project) => reviewObjectives(p.chapters).map(objectiveKey);
  if (objectives(report).length && JSON.stringify(objectives(report)) !== JSON.stringify(objectives(proposal))) return null;
  const from = proposal.chapters;
  const chapters = {...report.chapters};
  if (isSimulatedResponseData(from, proposal.title) && !isSimulatedResponseData(chapters, report.title)) return null;
  const labels: string[] = [];
  for (const section of ['preliminaryPages','chapter1','chapter2','chapter3','references','appendices']) {
    const current = chapters[section];
    if (current != null && (typeof current !== 'object' || Array.isArray(current))) continue;
    const next: Record<string,unknown> = typeof current === 'object' && current ? {...current} : {};
    for (const [key, item] of writingSections('report', section)) {
      const id = String(key);
      if (section === 'preliminaryPages' && !['definitions','acronyms'].includes(id)) continue;
      if (section === 'appendices' && !Object.prototype.hasOwnProperty.call(proposalStructure.appendices.sections || {}, id)) continue;
      if (getComponentContent(chapters, section, id).trim() || next[id] != null && typeof next[id] !== 'string') continue;
      const value = getComponentContent(from, section, id);
      if (!value.trim() || value.includes('[[')) continue;
      next[id] = value;
      labels.push(typeof item === 'object' && item && 'title' in item ? String(item.title) : id);
      chapters[section] = next;
    }
  }
  if (!labels.length) return null;
  if (Array.isArray(from._sourcesLibrary) && (chapters._sourcesLibrary == null || Array.isArray(chapters._sourcesLibrary))) {
    chapters._sourcesLibrary = addStudies(Array.isArray(chapters._sourcesLibrary) ? chapters._sourcesLibrary : [], from._sourcesLibrary);
  }
  const recheck = !!report.chapters._responseAnalysis && analysisBasis(report.chapters)!==analysisBasis(chapters);
  return {labels, recheck, project:{...report, chapters}};
}
