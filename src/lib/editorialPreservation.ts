type Range = { start: number; end: number };

/** Protect literal quoted/code text, including multiline and unfinished passages. */
export function editorialLiteralRanges(text: string): { ranges: Range[]; unclosed: boolean } {
  const ranges: Range[] = [];
  let opening: { start: number; close: string } | null = null;
  for (let at = 0; at < text.length; at++) {
    const char = text[at];
    if (text[at - 1] === '\\') continue;
    if (opening) {
      if (char !== opening.close || (char === "'" || char === '\u2019') && /[\p{L}\p{N}]/u.test(text[at - 1] ?? '') && /[\p{L}\p{N}]/u.test(text[at + 1] ?? '')) continue;
      ranges.push({ start: opening.start, end: at + 1 }); opening = null; continue;
    }
    if (char === '`') {
      const marker = text.startsWith('```', at) ? '```' : '`', close = text.indexOf(marker, at + marker.length);
      if (close < 0) { ranges.push({ start: at, end: text.length }); return { ranges, unclosed: true }; }
      ranges.push({ start: at, end: close + marker.length }); at = close + marker.length - 1; continue;
    }
    const close = char === '"' ? '"' : char === '\u201c' ? '\u201d' : char === '\u00ab' ? '\u00bb' : char === "'" ? "'" : char === '\u2018' ? '\u2019' : null;
    if (close && !/[\p{L}\p{N}]/u.test(text[at - 1] ?? '')) opening = { start: at, close };
  }
  if (opening) ranges.push({ start: opening.start, end: text.length });
  return { ranges, unclosed: !!opening };
}

/** Union/index ranges once; repeated protected phrases must not trigger quadratic lookup. */
export function protectedEditorialLookup(input: readonly Range[]) {
  const merged: Range[] = [];
  for (const range of [...input].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return (start: number, end: number) => {
    let low = 0, high = merged.length;
    while (low < high) { const middle = (low + high) >>> 1; if (merged[middle].end <= start) low = middle + 1; else high = middle; }
    return !!merged[low] && merged[low].start < end;
  };
}

export function preserveEditorialWording(text: string, rule: string, start: number, before: string) {
  const after = text.slice(start + before.length, start + before.length + 45), prefix = text.slice(Math.max(0, start - 90), start);
  if (rule === 'plural-determiner' && (/^[-\u2010-\u2015]/.test(after) || /^[ \t]+(?:section|chapter|table|summary|report|discussion|review|heading|framework|approach|instrument|manual)\b/i.test(after))) return true;
  if (rule === 'concise-purpose' && /\b(?:put|puts|putting|place|placed|placing|keep|keeps|kept|arrange|arranged|arranging|sort|sorted|sorting|set|setting|organize|organized|organise|organised)\b[^.!?;:\n]{0,85}$/i.test(prefix)) return true;
  return /\b(?:book|booklet|article|paper|title|heading|label|term|phrase|word|instrument)(?:[ \t]+(?:entitled|titled|called|named))?[ \t]+$/i.test(prefix);
}

export function explicitlyNegatedEditorialClaim(text: string, start: number) {
  return /\b(?:not|never|cannot|can['\u2019]t|couldn['\u2019]t|doesn['\u2019]t|didn['\u2019]t)[ \t]+$/i.test(text.slice(Math.max(0, start - 40), start));
}
