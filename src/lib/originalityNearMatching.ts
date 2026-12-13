import { diffArrays } from 'diff';
import { z } from 'zod';

export const NEAR_MATCH_VERSION = 'bounded-near-word-alignment-1';
export const nearMatchingSchema = z.object({ version: z.literal(NEAR_MATCH_VERSION), seedWords: z.literal(3), maxWindowWords: z.literal(64),
  maxEditLength: z.literal(4), minimumUnchangedWords: z.number().int().min(16).max(50), minimumAgreementPercent: z.literal(90) }).strict();
export type NearMatchingSettings = z.infer<typeof nearMatchingSchema>;
export const nearMatchingSettings = (minimum: number): NearMatchingSettings => ({ version: NEAR_MATCH_VERSION, seedWords: 3, maxWindowWords: 64, maxEditLength: 4, minimumUnchangedWords: Math.max(16, minimum), minimumAgreementPercent: 90 });
export type NearWordRange = { manuscriptStart: number; sourceStart: number; length: number };
export type NearWordAlignment = { ranges: NearWordRange[]; manuscriptStart: number; manuscriptEnd: number; sourceStart: number; sourceEnd: number;
  manuscriptChangedWords: number; sourceChangedWords: number };
type Word = { value: string; breakBefore: boolean };
type Hit = { m: number; s: number };

/** Three-word seeds retrieve candidates; bounded jsdiff alignment verifies actual unchanged runs. */
export function findNearWordAlignments(manuscript: readonly Word[], source: readonly Word[], existing: readonly { start: number; end: number }[], minimum: number): NearWordAlignment[] {
  const settings = nearMatchingSettings(minimum), covered = new Uint8Array(manuscript.length);
  for (const range of existing) covered.fill(1, range.start, range.end);
  const uncovered = new Uint32Array(manuscript.length + 1);
  for (let n = 0; n < manuscript.length; n++) uncovered[n + 1] = uncovered[n] + (covered[n] ? 0 : 1);
  if (!uncovered[manuscript.length]) return [];
  const seed = (words: readonly Word[], at: number) => at + 3 <= words.length && !words[at + 1].breakBefore && !words[at + 2].breakBefore
    ? words.slice(at, at + 3).map(word => word.value).join('\u001f') : null;
  const index = new Map<string, number[]>();
  for (let n = 0; n + 3 <= source.length; n++) { const key = seed(source, n); if (key !== null) { const hits = index.get(key) ?? []; hits.push(n); index.set(key, hits); } }
  const boundaries = (words: readonly Word[]) => { const result = new Uint32Array(words.length + 1); for (let n = 0; n < words.length; n++) result[n + 1] = result[n] + Number(words[n].breakBefore); return result; };
  const mBreaks = boundaries(manuscript), sBreaks = boundaries(source);
  const buckets = new Map<number, Hit[]>(), candidates: NearWordAlignment[] = [], seen = new Set<string>();
  let hits = 0, pairs = 0, alignments = 0;
  for (let m = 0; m + 3 <= manuscript.length; m++) {
    if (uncovered[Math.min(manuscript.length, m + 67)] === uncovered[Math.max(0, m - 64)]) continue;
    const key = seed(manuscript, m); if (key === null) continue;
    for (const s of index.get(key) ?? []) {
      if (++hits > 1_000_000) throw new Error('Near matching reached its repeated-seed limit. No final score was produced; try exact matching or fewer sources.');
      const diagonal = s - m;
      for (let shift = -4; shift <= 4; shift++) {
        const bucket = buckets.get(diagonal + shift); if (!bucket) continue;
        while (bucket.length && bucket[0].m < m - 61) bucket.shift();
        for (const previous of bucket) {
          if (++pairs > 3_000_000) throw new Error('Near matching reached its candidate limit. No final score was produced; try exact matching or fewer sources.');
          const mEnd = m + 3, sEnd = s + 3, mLength = mEnd - previous.m, sLength = sEnd - previous.s;
          if (previous.m >= m || previous.s >= s || mLength < settings.minimumUnchangedWords || mLength > 64 || sLength < settings.minimumUnchangedWords || sLength > 64
            || mBreaks[mEnd] !== mBreaks[previous.m + 1] || sBreaks[sEnd] !== sBreaks[previous.s + 1]
            || uncovered[mEnd] === uncovered[previous.m]) continue;
          // Interior seeds in the same unchanged runs describe redundant windows.
          // Keep run boundaries and full-size windows so long neighbouring runs can still align.
          const startsRun = previous.m === 0 || previous.s === 0 || manuscript[previous.m].breakBefore || source[previous.s].breakBefore
            || manuscript[previous.m - 1].value !== source[previous.s - 1].value;
          const endsRun = mEnd === manuscript.length || sEnd === source.length || manuscript[mEnd].breakBefore || source[sEnd].breakBefore
            || manuscript[mEnd].value !== source[sEnd].value;
          if (mLength !== 64 && sLength !== 64 && (!startsRun || !endsRun)) continue;
          if (++alignments > 100_000) throw new Error('Near matching reached its alignment limit. No final score was produced; try exact matching or fewer sources.');
          const changes = diffArrays(source.slice(previous.s, sEnd).map(word => word.value), manuscript.slice(previous.m, mEnd).map(word => word.value), { maxEditLength: 4 });
          if (!changes) continue;
          const ranges: NearWordRange[] = []; let atM = previous.m, atS = previous.s, unchanged = 0, added = 0, removed = 0;
          for (const change of changes) {
            if (change.added) { atM += change.count; added += change.count; }
            else if (change.removed) { atS += change.count; removed += change.count; }
            else { ranges.push({ manuscriptStart: atM, sourceStart: atS, length: change.count }); unchanged += change.count; atM += change.count; atS += change.count; }
          }
          if (!added && !removed || unchanged < settings.minimumUnchangedWords || unchanged / Math.max(mLength, sLength) < 0.9) continue;
          const distinct = new Set(ranges.flatMap(range => manuscript.slice(range.manuscriptStart, range.manuscriptStart + range.length).map(word => word.value)));
          if (distinct.size < 8) continue;
          const identity = ranges.map(range => `${range.manuscriptStart}:${range.sourceStart}:${range.length}`).join('|');
          if (seen.has(identity)) continue; seen.add(identity);
          candidates.push({ ranges, manuscriptStart: previous.m, manuscriptEnd: mEnd, sourceStart: previous.s, sourceEnd: sEnd, manuscriptChangedWords: added, sourceChangedWords: removed });
        }
      }
      const bucket = buckets.get(diagonal) ?? []; bucket.push({ m, s }); buckets.set(diagonal, bucket);
    }
  }
  candidates.sort((a, b) => b.ranges.reduce((n, range) => n + range.length, 0) - a.ranges.reduce((n, range) => n + range.length, 0)
    || a.manuscriptStart - b.manuscriptStart || a.sourceStart - b.sourceStart);
  const selected: NearWordAlignment[] = [];
  for (const candidate of candidates) {
    if (!candidate.ranges.some(range => covered.subarray(range.manuscriptStart, range.manuscriptStart + range.length).some(value => !value))) continue;
    selected.push(candidate); for (const range of candidate.ranges) covered.fill(1, range.manuscriptStart, range.manuscriptStart + range.length);
    if (selected.length > 1000) throw new Error('Near matching produced too many aligned passages. No final score was produced.');
  }
  return selected.sort((a, b) => a.manuscriptStart - b.manuscriptStart || a.sourceStart - b.sourceStart);
}
