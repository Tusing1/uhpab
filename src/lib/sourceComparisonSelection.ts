import type { ComparisonDocument } from './originalityComparison';
import { SOURCE_JOB_LIMITS, type SourceComparisonJob } from './sourceComparisonJobs';
import { cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';

/** Reuse only explicitly retained source inputs; never a job's manuscript or settings. */
export function prepareRetainedSourceSelection(input: {
  ownerId: string; job: SourceComparisonJob; currentSources: readonly ComparisonDocument[];
  currentFiles: Readonly<Record<string, File>>; manuscriptCharacters: number;
}) {
  const { job, currentSources, currentFiles } = input;
  if (job.ownerId !== input.ownerId) throw new Error('These retained sources belong to another account. Nothing was added.');
  if (new Set(currentSources.map(source => source.id)).size !== currentSources.length) throw new Error('The current source identities are ambiguous. Nothing was added.');
  const sources = [...currentSources], added: ComparisonDocument[] = []; let duplicates = 0;
  for (const source of job.input.sources) {
    const identical = sources.find(selected => source.sourceSha256 ? selected.sourceSha256 === source.sourceSha256
      : selected.id === source.id && wire(selected) === wire(source));
    if (identical) { duplicates++; continue; }
    if (sources.some(selected => selected.id === source.id)) throw new Error('A saved source identity conflicts with a selected source. Neither source was replaced.');
    sources.push(source); added.push(source);
  }
  if (sources.length > 8) throw new Error('Adding these saved sources would exceed eight comparison sources. Remove a selected source first; the current selection is unchanged.');
  if (!Number.isSafeInteger(input.manuscriptCharacters) || input.manuscriptCharacters < 0
    || input.manuscriptCharacters + sources.reduce((sum, source) => sum + source.segments.reduce((n, segment) => n + segment.text.length, 0), 0) > 8_000_000) {
    throw new Error('This source selection exceeds the local eight-million-character comparison limit. Nothing was added or shortened.');
  }
  const ids = new Set(added.map(source => source.id)), originals = job.input.originals.filter(original => ids.has(original.documentId));
  const activeFiles = Object.entries(currentFiles).filter(([id]) => sources.some(source => source.id === id));
  if (activeFiles.some(([, file]) => !Number.isSafeInteger(file.size) || file.size < 0)) throw new Error('A selected source file has no valid size. Nothing was added.');
  const retainedBytes = activeFiles.reduce((sum, [, file]) => sum + file.size, 0)
    + originals.reduce((sum, original) => sum + original.bytes.byteLength, 0);
  if (retainedBytes > SOURCE_JOB_LIMITS.inputBytes) throw new Error('These source files exceed the local retained-input limit. Nothing was added or deleted.');
  // Construct all files before the caller commits state, so a failure cannot add half a selection.
  const files = { ...currentFiles };
  for (const original of originals) files[original.documentId] = new File([original.bytes], original.name, { type: original.type, lastModified: original.lastModified });
  return { sources, files, added: added.length, duplicates };
}
