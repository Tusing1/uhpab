import { analysisState, isSimulatedResponseData, type Finding } from './responseAnalysis';
import type { StudentPlan } from './studentPlan';

type Chapters = Record<string, unknown>;
const value = (f: Finding, row: Finding['rows'][number]) =>
  row.frequency + ' of ' + f.valid + ' (' + row.percentage + '%)';

export function changedMeasures(chapters: Chapters) {
  const previous = chapters._previousFindings;
  const current = (chapters._responseAnalysis as {findings?: Finding[]})?.findings;
  if (!Array.isArray(previous) || !Array.isArray(current)) return [];
  const before = new Map((previous as Finding[]).filter(f => f?.code && Array.isArray(f.rows)).map(f => [f.code, f]));
  const after = new Map(current.map(f => [f.code, f]));
  return Array.from(new Set([...before.keys(), ...after.keys()])).flatMap(code => {
    const a = before.get(code), b = after.get(code);
    const measure = code + ': ' + (b?.measure || a?.measure);
    if (!a || !b || a.measure !== b.measure || a.objective !== b.objective)
      return [{measure, old: a ? a.measure + ': ' + a.summary : 'Not included', now: b ? b.measure + ': ' + b.summary : 'Removed'}];
    const labels = new Set([...a.rows, ...b.rows].map(row => row.label));
    const changes = Array.from(labels).flatMap(label => {
      const x = a.rows.find(row => row.label === label), y = b.rows.find(row => row.label === label);
      const old = x ? value(a,x) : 'Not included', now = y ? value(b,y) : 'Removed';
      return old === now ? [] : [{measure: measure + ' / ' + label, old, now}];
    });
    if (!changes.length && a.summary !== b.summary)
      changes.push({measure, old:a.summary, now:b.summary});
    if (a.total !== b.total || a.missing !== b.missing || a.skipped !== b.skipped) {
      const counts = (f:Finding) => f.total + ' eligible, ' + f.missing + ' missing, ' + (f.skipped || 0) + ' skipped';
      changes.push({measure, old:counts(a), now:counts(b)});
    }
    return changes;
  });
}

export function reportReview(plan: StudentPlan, chapters: Chapters) {
  const state = analysisState(chapters);
  const pending = plan.steps.filter(s => state !== 'none' && !s.checked && s.text &&
    (s.component === 'abstract' || s.section === 'chapter4' || s.section === 'chapter5'));
  const reason = isSimulatedResponseData(chapters) ? 'Simulated responses are for practice only.'
    : state === 'stale' ? 'Update the response analysis in Chapter Four.'
    : pending.length ? 'Review the written findings against the latest responses before choosing academic submission.'
    : '';
  return {pending, reason};
}
