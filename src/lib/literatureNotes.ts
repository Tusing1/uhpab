import { readResearchList } from './researchFormulation';
import type { ChapterSource } from './chapterWorkspace';

export type Finding = { sourceId: string; sourceLabel: string; location: string; finding: string };
export type ReviewGroup = { objective: string; findings: Finding[]; comparison: string; gap: string };
export const blankGroup = (objective: string): ReviewGroup => ({objective, findings: [], comparison: '', gap: ''});
export const blankFinding = (): Finding => ({sourceId: '', sourceLabel: '', location: '', finding: ''});
export const objectiveKey = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase().replace(/\.$/, '');
export function reviewObjectives(chapters: Record<string, any>) {
  const one = chapters.chapter1 || {};
  const raw = [one.specificObjectives, one.objectives, chapters._studyContext?.objectives]
    .find(value => typeof value === 'string' && readResearchList(value).length);
  return readResearchList(raw || '');
}
export function sourceLabel(source: ChapterSource) {
  return [source.authors, source.year, source.title || source.apaReference || source.url].filter(Boolean).join(' · ');
}
export function usableStudies(group: ReviewGroup, sources: ChapterSource[]) {
  const unique = new Set<string>();
  for (const row of group.findings) {
    const source = sources.find(item => item.id === row.sourceId);
    if (source && row.location.trim() && row.finding.trim()) {
      const identity = (source.apaReference || source.url || sourceLabel(source)).trim().toLowerCase().replace(/\s+/g,' ');
      if (identity) unique.add(identity);
    }
  }
  return unique.size;
}
export function noteStatus(group: ReviewGroup | undefined, sources: ChapterSource[]) {
  if (!group) return 'No notes yet';
  const count = usableStudies(group, sources);
  if (group.findings.some(row => !sources.some(s => s.id === row.sourceId) || !row.location.trim() || !row.finding.trim()))
    return 'Check incomplete findings';
  if (count < 2) return count ? 'One study noted' : 'No linked findings';
  if (!group.comparison.trim()) return 'Compare studies';
  if (!group.gap.trim()) return 'Describe the gap';
  return 'Comparison and gap noted';
}

export function storeGroup(groups: ReviewGroup[], previous: string, next: ReviewGroup) {
  const others = groups.filter(g => objectiveKey(g.objective) !== objectiveKey(previous));
  if (!next.findings.length && !next.comparison && !next.gap) return others;
  const match = others.find(g => objectiveKey(g.objective) === objectiveKey(next.objective));
  if (!match) return [...others, next];
  const join = (a: string,b: string) => [a,b].filter(Boolean).join('\n\n');
  return others.map(g => g === match ? {...g, findings: [...g.findings, ...next.findings],
    comparison: join(g.comparison,next.comparison), gap: join(g.gap,next.gap)} : g);
}
