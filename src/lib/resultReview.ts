import { analysisState, isSimulatedResponseData, type Finding } from './responseAnalysis';
import type { PlanStep, StudentPlan } from './studentPlan';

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

// A section may be marked reviewed without changing its figures. Match the
// complete old fraction and percentage, never an isolated percentage. A
// single-measure document without an explicit link gets only an advisory.
function priorStatistics(steps: PlanStep[], chapters: Chapters) {
  const previous = chapters._previousFindings;
  const current = (chapters._responseAnalysis as {findings?: Finding[]})?.findings;
  if (!Array.isArray(previous) || !Array.isArray(current)) return [];
  const latest = new Map(current.map(f => [f.code, f]));
  const candidates = new Map<string, Finding[]>();
  for (const old of previous as Finding[]) {
    const f = latest.get(old?.code);
    if (!f || f.measure !== old.measure || f.objective !== old.objective || !Array.isArray(old.rows)) continue;
    const now = new Set(f.rows.map(r => value(f,r)));
    for (const stat of new Set(old.rows.map(r => value(old,r)))) {
      if (!now.has(stat)) candidates.set(stat, [...(candidates.get(stat) || []), f]);
    }
  }
  if (!candidates.size) return [];
  return steps.flatMap(step => {
    const hits = new Map<string, {step:PlanStep; measure:string; old:string; now:string; linked:boolean}>();
    const pattern = /\b(\d+)\s*(?:of|\/)\s*(\d+)(?:\s+(?:valid (?:simulated )?responses|respondents with valid answers))?\s*\((\d+(?:\.\d+)?)\s*%\)/gi;
    for (const hit of step.text.matchAll(pattern)) {
      const old = hit[1]+' of '+hit[2]+' ('+Number(hit[3])+'%)';
      const matches = candidates.get(old);
      if (!matches) continue;
      const prefix = step.text.slice(Math.max(0,hit.index!-220),hit.index).split(/[.!]\s+/).pop()!.toLowerCase();
      if (/\b(?:previous|prior|original|earlier|before|baseline|compared|reported by|19\d\d|20\d\d)\b/.test(prefix)) continue;
      const linked = matches.filter(f => {
        const measure=f.measure.toLowerCase();
        const code=f.code.toLowerCase();
        return prefix.split(/\s+/).includes(code+':') ||
          prefix.includes(code+' ('+measure.replace(/[?.]+$/,'')+'):') ||
          (measure.length>=5 && prefix.includes(measure));
      });
      const f = linked.length===1 ? linked[0] : current.length===1 ? matches[0] : null;
      if (!f || (hits.has(f.code) && !linked.length)) continue;
      hits.set(f.code, {step, measure:f.code+' · '+f.measure, old, linked:!!linked.length,
        now:f.rows.map(r => r.label+' '+value(f,r)).join(', ')});
    }
    return [...hits.values()];
  });
}

export function reportReview(plan: StudentPlan, chapters: Chapters, title='') {
  const state = analysisState(chapters);
  const sections = plan.steps.filter(s => state !== 'none' && s.text &&
    (s.component === 'abstract' || s.section === 'chapter4' || s.section === 'chapter5'));
  const pending = sections.filter(s=>!s.checked);
  const discrepancies = state==='current' ? priorStatistics(sections,chapters) : [];
  const reason = isSimulatedResponseData(chapters,title) ? 'Simulated responses are for practice only.'
    : state === 'stale' ? 'Update the response analysis in Chapter Four.'
    : discrepancies.some(d=>d.linked) ? 'A passage still uses a previous result. Reconcile it with the latest responses before submission.'
    : pending.length ? 'Review the written findings against the latest responses before choosing academic submission.'
    : '';
  return {pending, discrepancies, reason};
}
