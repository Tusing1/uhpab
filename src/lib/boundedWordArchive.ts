import { Unzip, UnzipInflate, zipSync } from 'fflate';
import { RESEARCH_WORD_LIMITS } from './documentFilePolicy';

export const WORD_REVIEW_ARCHIVE_VERSION = 'bounded-word-review-1';
export const WORD_REVIEW_ARCHIVE_LIMITS = { ...RESEARCH_WORD_LIMITS, bytes: 25 * 1024 * 1024 } as const;

/** Bound actual streamed expansion, then give converters only checked archive parts. */
export function prepareWordReviewArchive(buffer: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buffer), limits = WORD_REVIEW_ARCHIVE_LIMITS;
  if (!bytes.length || bytes.length > limits.bytes) throw new Error('Choose a non-empty Word DOCX up to 25 MB. Your original file is unchanged.');
  if (bytes[0] !== 80 || bytes[1] !== 75 || bytes[2] !== 3 || bytes[3] !== 4) throw new Error('This is not a supported DOCX archive. Save a fresh DOCX copy before reviewing it.');
  const parts: Record<string, Uint8Array> = Object.create(null), names = new Set<string>(), completed = new Set<string>();
  let expanded = 0;
  let refusal: Error | undefined;
  const refuse = (message: string): never => { refusal = new Error(message); throw refusal; };
  const unzip = new Unzip(file => {
    if (names.size >= limits.files) throw new Error('This Word document has more than 256 archive parts. Review a simpler copy; no text was shortened.');
    const name = file.name, key = name.toLowerCase();
    if (!name || name.length > 512 || /[\\:]/.test(name) || Array.from(name).some(char => char.charCodeAt(0) < 32) || name.startsWith('/')
      || name.split('/').some(part => part === '.' || part === '..') || names.has(key)) {
      throw new Error('This Word archive contains ambiguous or duplicate paths. Save a fresh DOCX copy.');
    }
    names.add(key);
    if (file.compression !== 0 && file.compression !== 8) throw new Error('This Word archive uses unsupported compression. Save a standard DOCX copy.');
    const xml = /\.(xml|rels)$/i.test(name), cap = xml ? limits.xmlPart : limits.part;
    if ((file.originalSize ?? 0) > cap) throw new Error('A Word document part exceeds the local expansion limit. Use smaller appendix images or a simpler chapter copy.');
    const chunks: Uint8Array[] = []; let size = 0;
    file.ondata = (error, chunk, final) => {
      if (error) throw refusal ?? new Error('This Word archive could not be expanded. Save a fresh DOCX copy.');
      size += chunk.length; expanded += chunk.length;
      if (size > cap || expanded > limits.expanded) refuse('The expanded Word document exceeds the local reading limit (32 MB total; 6 MB per XML part; 10 MB per other part). No partial result was created.');
      chunks.push(chunk.slice());
      if (!final) return;
      if (file.originalSize !== undefined && size !== file.originalSize) refuse('This Word archive has inconsistent part sizes. Save a fresh DOCX copy.');
      completed.add(key);
      if (name.endsWith('/')) {
        if (size) refuse('A Word archive directory contains unexpected data.');
        return;
      }
      const part = new Uint8Array(size); let offset = 0;
      for (const data of chunks) { part.set(data, offset); offset += data.length; }
      if (xml) {
        let text: string;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(part); }
        catch { refuse('This Word archive uses unsupported XML text encoding. Save a standard DOCX copy.'); }
        if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(text)) refuse('Word XML with document types or custom entities is not supported.');
      }
      parts[name] = part;
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  // Small compressed inputs prevent a single inflation call allocating the full expansion.
  for (let at = 0; at < bytes.length; at += 512) unzip.push(bytes.subarray(at, at + 512), at + 512 >= bytes.length);
  if (names.size !== completed.size) throw new Error('The Word archive is incomplete. Save a fresh DOCX copy.');
  for (const required of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml']) {
    if (!parts[required]) throw new Error('The Word archive is missing a required document part. Save a fresh DOCX copy.');
  }
  // Do not let a converter reinterpret an unchecked central-directory entry.
  // This bounded in-memory copy is never saved over the uploaded original.
  return zipSync(parts, { level: 0 }).buffer as ArrayBuffer;
}
