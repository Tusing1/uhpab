import { z } from 'zod';

export const TABLE_ARITHMETIC_VERSION = 'research-table-arithmetic-1';
const cell = z.string().max(500);
const sourceSchema = z.object({ chunkId: z.string().min(1).max(90), sectionId: z.literal('results'), pageNumber: z.number().int().positive().nullable(), quote: z.string().min(1).max(6000) }).strict();
const tableSchema = z.object({ id: z.string().min(1).max(120), title: cell, denominator: cell.nullable(),
  responseMode: z.enum(['single', 'multiple', 'unknown']), complete: z.boolean(), missingCount: cell.nullable().default(null), rounding: z.enum(['nearest', 'adjusted']).default('nearest'),
  rows: z.array(z.object({ label: cell, count: cell, percentage: cell.nullable(), total: z.enum(['none', 'respondents', 'selections', 'ambiguous']).default('none') }).strict()).min(1).max(100), source: sourceSchema }).strict();
export type CapturedResearchTable = z.input<typeof tableSchema>;
type CheckName = 'counts' | 'totals' | 'percentages';
type State = 'consistent' | 'inconsistent' | 'not-assessable';
export type ArithmeticFinding = { code: string; check: CheckName; state: Exclude<State, 'consistent'>; rowLabel?: string; observed?: string; expected?: string; message: string; correction: string };

const numberValue = (raw: string | null) => {
  if (raw === null) return null;
  const text = raw.trim().replace(/%$/, '').trim();
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,3})?$/.test(text)) return null;
  const value = Number(text.replace(/,/g, ''));
  return Number.isFinite(value) && Math.abs(value) <= 100_000_000 ? value : null;
};
const countValue = (raw: string | null) => { const value = raw !== null && raw.includes('%') ? null : numberValue(raw); return value !== null && Number.isSafeInteger(value) && value >= 0 ? value : null; };
const labelKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

// Compare rational percentages at the precision actually printed, not with a fixed epsilon.
function percentageMatches(count: number, denominator: number, printed: string, adjusted = false) {
  const text = printed.trim().replace(/%$/, '').trim();
  if (!/^\d+(?:\.\d{1,3})?$/.test(text)) return null;
  const scale = 10n ** BigInt(text.split('.')[1]?.length ?? 0);
  const shown = BigInt(text.replace('.', ''));
  const difference = BigInt(count) * 100n * scale - shown * BigInt(denominator);
  const absolute = difference < 0n ? -difference : difference;
  return adjusted ? absolute < BigInt(denominator) : absolute * 2n <= BigInt(denominator);
}

export function checkResearchTable(raw: CapturedResearchTable) {
  const table = tableSchema.parse(raw), findings: ArithmeticFinding[] = [];
  const add = (check: CheckName, state: ArithmeticFinding['state'], code: string, message: string, correction: string, details: Partial<ArithmeticFinding> = {}) => findings.push({ ...details, check, state, code, message, correction });
  const denominator = countValue(table.denominator), usableDenominator = denominator !== null && denominator > 0;
  if (!usableDenominator) for (const check of ['totals', 'percentages'] as const) add(check, 'not-assessable', 'denominator-unavailable', 'A positive respondent denominator cannot be established from the captured table.', 'Supply the actual overall or subgroup denominator; do not substitute the full study sample.');
  if (table.responseMode === 'unknown') add('totals', 'not-assessable', 'response-mode-unknown', 'The table does not establish whether categories are single or multiple response.', 'State whether respondents may select one or more than one category.');
  if (!table.complete) add('totals', 'not-assessable', 'category-coverage-unconfirmed', 'The captured category list is not confirmed complete.', 'Provide the complete table, including continuation pages, totals and missing-response notes.');
  const categories = table.rows.filter(row => row.total === 'none'), totals = table.rows.filter(row => row.total !== 'none');
  if (!categories.length) add('counts', 'not-assessable', 'categories-unavailable', 'There are no captured category rows to check.', 'Provide the category rows, not only a total.');
  const labels = new Set<string>();
  let sum = 0, invalidCounts = false, checkedPercentages = 0;
  const computedRows = categories.map(row => {
    const key = labelKey(row.label), count = countValue(row.count);
    if (!key || labels.has(key)) add('totals', 'not-assessable', 'ambiguous-category', 'Category labels are empty or repeated within the same group.', 'Separate distinct variables and give each category a unique label.');
    labels.add(key);
    if (count === null) {
      invalidCounts = true;
      const numeric = numberValue(row.count);
      add('counts', numeric !== null ? 'inconsistent' : 'not-assessable', numeric !== null ? 'invalid-frequency' : 'count-unavailable',
        numeric !== null ? `${row.label}: a respondent frequency must be a non-negative whole number.` : `${row.label}: the reported count is unavailable or uses an unsupported notation.`,
        'Check the source record and provide the actual whole-number frequency; a missing value is not zero.', { rowLabel: row.label, observed: row.count });
    } else {
      sum += count;
      if (usableDenominator && count > denominator) add('counts', 'inconsistent', 'category-exceeds-denominator', `${row.label}: count ${count} exceeds respondent denominator ${denominator}.`, 'Check the category count and its actual respondent denominator; multiple response does not allow one category to exceed its base.', { rowLabel: row.label, observed: String(count), expected: `0-${denominator}` });
    }
    const percentage = numberValue(row.percentage);
    if (row.percentage === null || percentage === null || count === null || !usableDenominator) add('percentages', 'not-assessable', 'percentage-unavailable', `${row.label}: the count, percentage or denominator cannot be fully inspected.`, 'Supply the readable count, printed percentage and correct respondent base.', { rowLabel: row.label });
    else {
      checkedPercentages++;
      if (percentage < 0 || percentage > 100 || percentageMatches(count, denominator, row.percentage, table.rounding === 'adjusted') !== true) add('percentages', 'inconsistent', 'percentage-mismatch', `${row.label}: ${row.count}/${denominator} does not support the printed ${row.percentage}.`, 'Recalculate from the source count and stated denominator using the displayed precision; do not change a count merely to fit a percentage.', { rowLabel: row.label, observed: row.percentage, expected: `${count}/${denominator} x 100 = ${(count / denominator * 100).toFixed(3)}% before rounding` });
    }
    return { label: row.label, count, printedPercentage: row.percentage, calculatedPercentage: count !== null && usableDenominator ? count / denominator * 100 : null };
  });
  const missing = table.missingCount === null ? 0 : countValue(table.missingCount);
  if (table.rounding === 'adjusted') {
    const precision = categories.map(row => row.percentage?.trim().replace(/%$/, '').trim()).map(value => value && /^\d+(?:\.\d{1,3})?$/.test(value) ? value.split('.')[1]?.length ?? 0 : null);
    const samePrecision = precision.length > 0 && precision.every(value => value !== null && value === precision[0]);
    const scale = samePrecision ? 10 ** precision[0]! : 1;
    const sumUnits = categories.reduce((total, row) => total + Math.round((numberValue(row.percentage) ?? 0) * scale), 0);
    if (table.responseMode !== 'single' || !table.complete || missing !== 0 || invalidCounts || !samePrecision || sumUnits !== 100 * scale) add('percentages', 'not-assessable', 'adjusted-rounding-basis-unconfirmed', 'Declared adjusted rounding requires a complete single-response distribution at one precision, with the printed categories summing to 100%.', 'Clarify the rounding method and the complete distribution before accepting adjusted percentages.');
  }
  if (missing === null) add('totals', 'not-assessable', 'missing-count-unavailable', 'The missing-response count cannot be inspected.', 'Supply the actual count of omitted respondents, or include them as an explicit category.');
  if (table.missingCount !== null && categories.some(row => /^(missing|no response|not answered)$/i.test(row.label.trim()))) add('totals', 'not-assessable', 'missing-double-accounting', 'Missing responses appear both as a category and as a separate note.', 'State whether the missing-response note repeats the row; count each respondent only once.');
  const totalsInspectable = !invalidCounts && missing !== null && !findings.some(item => item.check === 'totals' && ['ambiguous-category', 'missing-double-accounting', 'missing-count-unavailable'].includes(item.code));
  if (usableDenominator && totalsInspectable && table.complete && table.responseMode === 'single' && categories.length > 0 && missing <= denominator) {
    const printed = categories.map(row => row.percentage?.trim().replace(/%$/, '').trim());
    if (printed.every(value => value && /^\d+(?:\.\d{1,3})?$/.test(value))) {
      let units = 0n, uncertainty = 0n;
      for (const value of printed) {
        const digits = value!.split('.')[1]?.length ?? 0, quantum = 10n ** BigInt(3 - digits);
        units += BigInt(value!.replace('.', '')) * quantum; uncertainty += quantum;
      }
      const difference = units * BigInt(denominator) - BigInt(denominator - missing) * 100000n;
      if ((difference < 0n ? -difference : difference) * 2n > BigInt(denominator) * uncertainty) add('percentages', 'inconsistent', 'percentage-distribution-mismatch',
        `The complete single-response categories show ${Number(units) / 1000}% in total, outside their combined printed-rounding allowance.`,
        'Reconcile the single-response categories, missing-data count and percentages with the source records; rounded rows need not add to exactly 100%.');
    }
  }
  if (usableDenominator && totalsInspectable && table.responseMode === 'single' && (sum + missing > denominator || table.complete && sum + missing !== denominator)) add('totals', 'inconsistent', 'single-response-total-mismatch', `Category counts ${sum}${missing ? ` plus ${missing} missing responses` : ''} do not reconcile with n=${denominator}.`, 'Check the original records, omitted categories and transcription. Do not invent a replacement count.', { observed: String(sum + missing), expected: String(denominator) });
  if (invalidCounts) add('totals', 'not-assessable', 'total-counts-unavailable', 'At least one category count is unavailable or invalid, so the category sum is not a verified total.', 'Resolve the affected count before accepting a final total.');
  for (const row of totals) {
    if (row.total === 'ambiguous' || row.total === 'respondents' && !usableDenominator || row.total === 'selections' && !totalsInspectable) {
      add('totals', 'not-assessable', 'total-basis-ambiguous', 'The displayed total does not establish whether it counts respondents or selections.', 'Label the total as respondents or selections and show its relevant base.'); continue;
    }
    const expectedCount = row.total === 'respondents' ? denominator! : sum;
    const count = countValue(row.count);
    if (count === null) add('totals', 'not-assessable', 'stated-total-unavailable', 'The printed total count cannot be inspected.', 'Supply the readable stated total.');
    else if (count !== expectedCount) add('totals', 'inconsistent', 'stated-total-mismatch', `The printed total ${count} differs from its ${row.total} basis ${expectedCount}.`, 'Reconcile the displayed total with the source categories and declared total basis.', { observed: String(count), expected: String(expectedCount) });
    if (row.percentage === null || count === null || !usableDenominator || percentageMatches(count, denominator, row.percentage) !== true) add('percentages', row.percentage !== null && count !== null && usableDenominator ? 'inconsistent' : 'not-assessable', 'total-percentage-mismatch', 'The total percentage cannot be reconciled with its count and respondent denominator.', 'Calculate the total percentage using the declared respondent base. Multiple-response selection totals may exceed 100%.');
  }
  const state = (check: CheckName): State => findings.some(item => item.check === check && item.state === 'inconsistent') ? 'inconsistent' : findings.some(item => item.check === check) ? 'not-assessable' : 'consistent';
  return { version: TABLE_ARITHMETIC_VERSION, id: table.id, title: table.title, source: table.source, denominator: usableDenominator ? denominator : null,
    responseMode: table.responseMode, rounding: table.rounding, categorySum: invalidCounts ? null : sum, missingCount: missing, rows: computedRows,
    checks: { counts: state('counts'), totals: state('totals'), percentages: state('percentages') }, findings, checkedPercentages,
    verifies: 'Captured table arithmetic only; not raw-data authenticity, category validity or statistical significance.' };
}

export type TableArithmeticAudit = ReturnType<typeof auditResearchTableChunks>;
export function auditResearchTableChunks(chunks: { id: string; sectionId: string; text: string; pageNumber: number | null }[], unreadablePages: number[] = []) {
  const captured: CapturedResearchTable[] = [], unsupported: { chunkId: string; pageNumber: number | null; reason: string }[] = [];
  let candidates = 0;
  const countHead = /^(?:count(?:\s*\(n\))?|frequency(?:\s*\([^)]*\))?|n|f)$/i;
  const percentHead = /^(?:%|percent(?:age)?(?:\s*\(%\))?)$/i;
  for (const chunk of chunks.filter(item => item.sectionId === 'results')) {
    if (chunk.text.length > 6000) throw new Error('The arithmetic evidence chunk exceeds the bounded review size.');
    const lines = chunk.text.split(/\r?\n/), starts = lines.flatMap((line, index) => /^\s*(?:table|figure)\s+[a-z0-9]+[.:\s]/i.test(line) ? [index] : []);
    if (!starts.length && lines.some(line => line.includes('|') || line.includes('\t'))) unsupported.push({ chunkId: chunk.id, pageNumber: chunk.pageNumber, reason: 'A grid is present without an identifiable table caption; its scope is unconfirmed.' });
    for (let i = 0; i < starts.length; i++) {
      candidates++;
      if (candidates > 40) throw new Error('Review at most 40 table candidates at once; no partial arithmetic audit was produced.');
      const block = lines.slice(starts[i], starts[i + 1] ?? lines.length), quote = block.join('\n').trim();
      const reject = (reason: string) => unsupported.push({ chunkId: chunk.id, pageNumber: chunk.pageNumber, reason });
      if (/^\s*figure\b/i.test(block[0])) { reject('Chart values and their visual grouping need a readable data table; a caption is not a table.'); continue; }
      const headerAt = block.findIndex(line => (line.includes('|') || line.includes('\t')) && /frequency|count|\bn\b|\bf\b/i.test(line) && /%|percent/i.test(line));
      if (headerAt < 0) { reject('Column boundaries were flattened or the frequency/percentage header is unavailable.'); continue; }
      const delimiter = block[headerAt].includes('\t') ? '\t' : '|';
      const framed = delimiter === '|' && block[headerAt].trim().startsWith('|') && block[headerAt].trim().endsWith('|');
      const split = (line: string) => { const text = line.trim(); return (framed && text.startsWith('|') && text.endsWith('|') ? text.slice(1, -1) : line).split(delimiter).map(value => value.trim()); };
      const header = split(block[headerAt]), countAt = header.findIndex(value => countHead.test(value)), percentageAt = header.findIndex(value => percentHead.test(value));
      const variableAt = header.findIndex(value => /^(?:variable|characteristic)$/i.test(value)), labelAt = header.findIndex(value => /^(?:category|response|responses)$/i.test(value));
      if (countAt < 0 || percentageAt < 0 || labelAt < 0 || header.length !== (variableAt >= 0 ? 4 : 3)) { reject('The table uses an unsupported or ambiguous column layout.'); continue; }
      const metadata = block.filter(line => !line.includes(delimiter)).join('\n') + '\n' + header.join(' ');
      if (/\bweighted\b|\bpercentages?\s+(?:of|based on)\s+(?:total\s+)?(?:selections|responses)\b/i.test(metadata)) { reject('Weighted or selection-based percentages need an explicit specialist base; respondent-frequency arithmetic was not imposed.'); continue; }
      const rawBases = [...metadata.matchAll(/\b(?:n\s*=|respondent denominator\s*:)\s*([^\s;)]+)/gi)].map(match => match[1].replace(/,$/, '').replace(/^(\d[\d,]*)\.$/, '$1'));
      if (rawBases.some(value => countValue(value) === null)) { reject('The declared denominator is not an inspectable whole-number respondent base.'); continue; }
      const denominators = rawBases.map(value => String(countValue(value)));
      const bases = [...new Set(denominators)];
      const multiple = /\bmultiple (?:responses?|answers?)\b/i.test(metadata), single = /\bsingle response\b|\bone answer per respondent\b|\bmutually exclusive\b/i.test(metadata);
      const mode = multiple && !single ? 'multiple' : single && !multiple ? 'single' : 'unknown';
      const missingMatches = [...metadata.matchAll(/\bmissing (?:responses|respondents)\s*:\s*([^\s;)]+)/gi)].map(match => match[1].replace(/,$/, '').replace(/^(\d[\d,]*)\.$/, '$1'));
      if (missingMatches.some(value => countValue(value) === null) || /\bmissing (?:data|responses|respondents)\b/i.test(metadata) && !missingMatches.length && !/\bno missing (?:responses|respondents)\b/i.test(metadata)) { reject('The missing-response note does not establish a readable whole-number count.'); continue; }
      if (bases.length > 1 || missingMatches.length > 1 || multiple && single) { reject('Conflicting denominators or response/missing-data notes require clarification.'); continue; }
      const groups: { name: string; rows: CapturedResearchTable['rows'] }[] = [];
      let current = { name: '', rows: [] as CapturedResearchTable['rows'] }, malformed = false, ended = false;
      for (const line of block.slice(headerAt + 1)) {
        if (/^\s*\|?\s*:?-{3,}/.test(line)) continue;
        if (!line.includes(delimiter)) { if (current.rows.length) ended = true; continue; }
        if (ended) { malformed = true; break; }
        const cells = split(line);
        if (cells.length !== header.length) { malformed = true; break; }
        const group = variableAt >= 0 ? cells[variableAt] : '';
        if (variableAt >= 0 && !group && !current.name) { malformed = true; break; }
        if (group && current.name && group !== current.name) { groups.push(current); current = { name: group, rows: [] }; }
        else if (group) current.name = group;
        const label = cells[labelAt];
        const isTotal = /^total(?:\s+(?:respondents?|selections?|responses?))?$/i.test(label);
        const total = !isTotal ? 'none' : /respondent/i.test(label) ? 'respondents' : /selection|response/i.test(label) ? 'selections' : mode === 'single' ? 'respondents' : 'ambiguous';
        current.rows.push({ label, count: cells[countAt], percentage: cells[percentageAt] || null, total });
      }
      if (current.rows.length) groups.push(current);
      if (malformed || !groups.length || groups.length > 20 || groups.some(group => !group.rows.length || group.rows.length > 100)) { reject('The table is interrupted, irregular, empty or exceeds the bounded grouping limit.'); continue; }
      for (const [groupIndex, group] of groups.entries()) {
        const declaredTotals = group.rows.filter(row => row.total === 'respondents' && countValue(row.count) !== null);
        const totalBase = declaredTotals.length === 1 ? String(countValue(declaredTotals[0].count)) : null;
        captured.push({ id: `${chunk.id}-t${i}-g${groupIndex}`, title: `${block[0].trim()}${group.name ? ` - ${group.name}` : ''}`.slice(0, 500),
          denominator: bases[0] ?? totalBase, responseMode: mode, rounding: /\bbalanced rounding\b|\bpercentages (?:are )?adjusted to (?:total|sum to) 100\b/i.test(metadata) ? 'adjusted' : 'nearest', complete: /\ball categories shown\b/i.test(metadata) || group.rows.some(row => row.total !== 'none'),
          missingCount: missingMatches[0] ?? null, rows: group.rows, source: { chunkId: chunk.id, sectionId: 'results', pageNumber: chunk.pageNumber, quote } });
      }
    }
  }
  const tables = captured.map(checkResearchTable);
  return { version: TABLE_ARITHMETIC_VERSION, scope: 'captured-results-tables-only' as const, candidates, tables, unsupported,
    unreadablePages: [...unreadablePages], coverage: !tables.length ? 'none' as const : unsupported.length || unreadablePages.length ? 'partial' as const : 'captured-candidates' as const,
    rawDataAuthenticityVerified: false as const };
}
