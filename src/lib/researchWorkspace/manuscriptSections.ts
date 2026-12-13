import type { Project } from '../../types';
import { proposalStructure, reportStructure } from '../../data/uhpabGuidelines';
import { legacySectionAliases } from '../../data/researchGuidelineRules';

export type ManuscriptSection = {
  id: string;
  chapter: string;
  component: string;
  chapterTitle: string;
  title: string;
};

const aliases: Record<string, Record<string, string[]>> = {
  chapter1: { statementOfProblem: ['problemStatement'], generalObjective: ['purpose'], specificObjectives: ['objectives'] },
  chapter2: { body: ['content', 'literatureReview'] },
  chapter3: { dataManagement: ['dataAnalysis'], qualityControl: ['qualityAssurance'] },
  chapter4: { demographicCharacteristics: ['demographics'] },
  chapter5: { discussionOfFindings: ['discussion'], implicationsToNursingPractice: ['implications'] },
};
const manuscriptRoots = new Set(['chapter1', 'chapter2', 'chapter3', 'chapter4', 'chapter5', 'references', 'appendices']);

export function manuscriptSections(type: Project['type']): ManuscriptSection[] {
  const structure = type === 'report' ? reportStructure : proposalStructure;
  return Object.entries(structure).filter(([chapter]) => manuscriptRoots.has(chapter)).flatMap(([chapter, root]) => {
    const children = Object.keys(root.sections || {}).length ? Object.entries(root.sections!) : [['content', root]] as const;
    return children.filter(([component]) => component !== 'researchObjectives').map(([component, child]) => ({
      id: `${chapter}.${component}`, chapter, component, chapterTitle: root.title, title: child.title,
    }));
  });
}

function record(value: unknown): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new Error('This section uses an unsupported structure. The original has not been changed.');
  }
  return value as Record<string, unknown>;
}

function target(project: Project, id: string) {
  const section = manuscriptSections(project.type).find(item => item.id === id);
  if (!section) throw new Error('Choose an existing manuscript section. Project settings and generated pages cannot be edited here.');
  const values = record(project.chapters[section.chapter]);
  if (section.chapter === 'references' && values.items !== undefined && (!Array.isArray(values.items) || values.items.length)) {
    throw new Error('These references use the source library. Edit them in the references tool; the original is unchanged.');
  }
  if (id === 'chapter4.objectiveFindings' && project.chapters._objectiveFindings !== undefined) {
    throw new Error('These findings are linked to recorded results. Use the findings tool; the original is unchanged.');
  }
  const keys = [section.component, ...(aliases[section.chapter]?.[section.component] || []), ...(legacySectionAliases[section.component] || [])];
  const present = keys.filter(key => Object.prototype.hasOwnProperty.call(values, key));
  if (present.some(key => typeof values[key] !== 'string')) throw new Error('This section contains structured material. Use its dedicated tool; the original is unchanged.');
  const populated = present.filter(key => values[key] !== '');
  if (new Set(populated.map(key => values[key])).size > 1) throw new Error('Two stored versions of this section differ. Resolve them before editing; neither has been replaced.');
  return { section, values, keys: present.length ? present : [section.component], text: String(values[populated[0] ?? present[0]] ?? '') };
}

export function manuscriptSectionText(project: Project, id: string) {
  return target(project, id).text;
}

export function changeManuscriptSection(project: Project, id: string, text: string): Project {
  if (typeof text !== 'string') throw new Error('Only manuscript text can be changed here.');
  const { section, values, keys, text: before } = target(project, id);
  if (text === before) return project;
  const chapters = { ...project.chapters, [section.chapter]: { ...values, ...Object.fromEntries(keys.map(key => [key, text])) } };
  if (chapters._sectionReviews !== undefined) {
    const reviews = { ...record(chapters._sectionReviews) };
    for (const key of new Set([section.component, ...keys])) delete reviews[`${section.chapter}.${key}`];
    chapters._sectionReviews = reviews;
  }
  return { ...project, chapters };
}
