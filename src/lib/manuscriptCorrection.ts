import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { cleanManuscriptSection, manuscriptPlainText, manuscriptProseMetrics } from './manuscriptContent';
import { sectionDraftBudget } from './sectionDraftBudgets';
import { questionsFromSpecificObjectives, formulationListHtml, readResearchList, readResearchQuestions, questionFocus } from './researchFormulation';
import { getUhpabLocalStarterDraft } from './uhpabWritingEngine';

type Manuscript = { title?: string; type?: 'proposal' | 'report'; chapters?: Record<string, unknown> };
const fieldsOf = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export type ManuscriptCorrection = { id: string; section: string; component: string; title: string; before: string; after?: string; reason: string; blocking: boolean };
export function inspectManuscript(project: Manuscript): ManuscriptCorrection[] {
  const structure = project.type === 'report' ? reportStructure : proposalStructure;
  const issues: ManuscriptCorrection[] = [];
  const add = (section: string, component: string, title: string, before: string, reason: string, blocking = false, after?: string) => issues.push({ id: `${section}.${component}:${issues.length}`, section, component, title, before, after, reason, blocking });
  for (const [section, fields] of Object.entries(project.chapters || {})) {
    if (section.startsWith('_') || !fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
    for (const [component, value] of Object.entries(fields)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const metadata = structure[section]?.sections?.[component];
      const title = metadata?.title || (section === 'references' ? 'References' : component);
      if (section === 'chapter1' && component === 'researchObjectives') {
        add(section, component, title, value, 'This parent heading is supplied by the application. Keep objectives only in their dedicated general/specific fields so an old combined list cannot contradict them.', false, '');
        continue;
      }
      const cleaned = cleanManuscriptSection(value, title, section, component);
      if (cleaned.changed && !cleaned.problems.length) add(section, component, title, value, 'Remove repeated section labels and normalise editable structure without removing supplied prose or table values.', false, cleaned.html);
      cleaned.problems.forEach(problem => add(section, component, title, value, problem.message, true));
      const budget = sectionDraftBudget(section, component), metrics = manuscriptProseMetrics(cleaned.html);
      if (budget && (metrics.words > budget.maxWords || metrics.characters > budget.maxCharacters)) {
        const intro = component === 'introduction' && /^chapter[1345]$/.test(section);
        const after = intro ? getUhpabLocalStarterDraft({ projectType: project.type || 'proposal', projectTitle: project.title, sectionKey: section, componentId: component, componentLabel: title }) : undefined;
        add(section, component, title, value, `${metrics.words} words / ${metrics.characters} characters. ${budget.basis === 'guideline word limit' ? 'Guideline maximum' : 'Drafting budget'}: ${budget.maxWords} words / ${budget.maxCharacters} characters. ${budget.layout || 'Shorten with the actual study facts intact; text is never truncated automatically.'}`, component === 'abstract', after);
      }
      if (/\b(?:aged?|ages?)\s+\d{1,3}\s*,\s*\d{1,3}\b/i.test(manuscriptPlainText(value))) add(section, component, title, value, 'An age range uses a comma. Verify it against the approved topic/source; it has not been guessed or changed.');
      if (component === 'introduction' && /^chapter[23]$/.test(section) && /background.{0,120}(?:problem|objectives)|significance.{0,80}scope/i.test(manuscriptPlainText(value))) {
        const after = section === 'chapter3' ? getUhpabLocalStarterDraft({ projectType: project.type || 'proposal', projectTitle: project.title, sectionKey: section, componentId: component, componentLabel: title }) : undefined;
        add(section, component, title, value, 'This introduction describes Chapter One instead of the selected chapter. Review the chapter-specific preview before exporting.', false, after);
      }
    }
  }
  const chapterOne = fieldsOf(project.chapters?.chapter1);
  const objectives = chapterOne.specificObjectives, questions = chapterOne.researchQuestions;
  if (typeof objectives === 'string' && readResearchList(objectives).filter(item=>/^To\s+/i.test(item)).length >= 2 &&
      (typeof questions !== 'string' || !manuscriptPlainText(questions).trim())) {
    add('chapter1', 'researchQuestions', 'Research questions', typeof questions === 'string' ? questions : '',
      'Research questions are missing. Write one question for each specific objective in the same order.');
  }
  if (typeof objectives === 'string' && typeof questions === 'string' && objectives.trim() && manuscriptPlainText(questions).trim()) {
    const cleanedObjectives = cleanManuscriptSection(objectives, structure.chapter1.sections.specificObjectives.title, 'chapter1', 'specificObjectives').html;
    const list = readResearchList(cleanedObjectives)
      .map(item => item.replace(/^To achieve the general objective,?\s+this study will pursue the following specific objectives:\s*1[.)]\s*/i, ''))
      .filter(item => /^To\s+(?:identify|assess|explore|determine|establish|examine|evaluate|investigate|measure|estimate|describe)\b/i.test(item));
    const actual = readResearchQuestions(questions);
    let expected: string[] | undefined;
    try { if (list.length === 2 || list.length === 3) expected = questionsFromSpecificObjectives(list); } catch { /* Keep unmatched legacy wording available for manual review. */ }
    if (list.length !== actual.length || list.length > 3 || actual.length > 3 || new Set(actual.map(questionFocus)).size!==actual.length || expected && expected.some((question, index) => questionFocus(question) !== questionFocus(actual[index] || ''))) {
      add('chapter1', 'researchQuestions', 'Research questions', questions, `${list.length} specific objectives and ${actual.length} research questions. Questions must mirror the saved specific objectives in the same order; keep any general question separately labelled.`, true, expected && !/\b(?:general|main)(?: research)? question\b/i.test(manuscriptPlainText(questions)) ? formulationListHtml(expected) : undefined);
    }
  }
  return issues;
}

export function applyManuscriptCorrections<T extends Manuscript>(project: T, selected: ManuscriptCorrection[]): T {
  const chapters = { ...project.chapters };
  const replacements = new Map(selected.filter(issue => issue.after !== undefined).map(issue => [`${issue.section}.${issue.component}`, issue]));
  for (const issue of replacements.values()) {
    if (fieldsOf(project.chapters?.[issue.section])[issue.component] !== issue.before) throw new Error('This section changed after the preview. Reopen corrections; no saved work was replaced.');
    chapters[issue.section] = { ...fieldsOf(chapters[issue.section]), [issue.component]: issue.after };
    if (chapters._sectionReviews) { const reviews = { ...fieldsOf(chapters._sectionReviews) }; delete reviews[`${issue.section}.${issue.component}`]; chapters._sectionReviews = reviews; }
  }
  return { ...project, chapters };
}

export function assertManuscriptExportable(project: Manuscript) {
  const blocking = inspectManuscript(project).filter(issue => issue.blocking);
  if (blocking.length) throw new Error(`Review manuscript corrections before export: ${blocking[0].title}. ${blocking[0].reason}`);
}
