import { detectDocumentSection, partitionPageLines } from './documentSectionDetection';
import { capturePdfPage, pdfTextCoverage, type ExtractedPdfPage, type PdfTextCoverage } from './documentPageAnchors';
import { readWordTextInWorker, wordReadCancelled } from './wordReviewWorkerClient';
import type { WordReadStage } from './wordReviewText';
import { inspectPdfReadingFlow } from './pdfReadingFlow';

export const DOCUMENT_EXTRACTION_VERSION = 'document-text-page-anchor-2';

export type ExtractedDocumentText = {
  text: string;
  pageCount: number | null;
  wordCount: number;
  characterCount: number;
  sourceType: "pdf" | "docx" | "text";
  chunks: ExtractedDocumentChunk[];
  pdfPages?: ExtractedPdfPage[];
  coverage?: PdfTextCoverage;
  sourceSha256?: string;
  extractionVersion?: typeof DOCUMENT_EXTRACTION_VERSION;
};

export type ExtractedDocumentChunk = {
  pageNumber: number | null;
  sectionTitle: string;
  chapter: string;
  text: string;
};

export type DocumentExtractionOptions = { allowPartialPdf?: boolean; pdfFlowBoundaries?: boolean; signal?: AbortSignal; onProgress?: (stage: WordReadStage) => void };
const checkCancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw wordReadCancelled(); };

const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

const normalizeText = (text: string) =>
  text
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const fileExtension = (file: File) => file.name.split(".").pop()?.toLowerCase() || "";

const chunkPlainText = (text: string): ExtractedDocumentChunk[] => {
  const paragraphs = normalizeText(text).split(/\n{2,}/).filter(Boolean);
  const chunks: ExtractedDocumentChunk[] = [];
  let previous: Pick<ExtractedDocumentChunk, "sectionTitle" | "chapter"> | undefined;

  paragraphs.forEach((paragraph) => {
    const detected = detectDocumentSection(paragraph, previous);
    previous = detected;
    chunks.push({
      pageNumber: null,
      sectionTitle: detected.sectionTitle,
      chapter: detected.chapter,
      text: paragraph,
    });
  });

  return chunks.length
    ? chunks
    : [
        {
          pageNumber: null,
          sectionTitle: "unknown",
          chapter: "Unknown section",
          text: normalizeText(text),
        },
      ];
};

const buildResult = (
  text: string,
  sourceType: ExtractedDocumentText["sourceType"],
  pageCount: number | null,
  chunks?: ExtractedDocumentChunk[]
): ExtractedDocumentText => {
  const normalized = normalizeText(text);
  if (!normalized) {
    throw new Error(sourceType === 'pdf'
      ? 'No readable text was found in this PDF. It may be blank, scanned or image-only. Use a text-based PDF, DOCX or TXT, or paste the text. OCR is not available here.'
      : 'No readable text was found in this document. Choose a file containing text, or paste the text instead.');
  }
  const normalizedChunks =
    chunks?.map((chunk) => ({ ...chunk, text: normalizeText(chunk.text) })).filter((chunk) => chunk.text) ??
    chunkPlainText(normalized);

  return {
    text: normalized,
    pageCount,
    wordCount: countWords(normalized),
    characterCount: normalized.length,
    sourceType,
    chunks: normalizedChunks,
  };
};

const extractTextFromPdf = async (buffer: ArrayBuffer, options: DocumentExtractionOptions): Promise<ExtractedDocumentText> => {
  const { pdfjsLib, pdfWorkerUrl } = await (async () => {
    try {
      const [pdfjsLib, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.mjs?url'),
      ]);
      return { pdfjsLib, pdfWorkerUrl: worker.default };
    } catch {
      throw new Error('The PDF reader could not load. Reconnect, keep any unsaved text, and reload before trying again. Your file has not been changed.');
    }
  })();
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  checkCancelled(options.signal);
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const cancel = () => { void loadingTask.destroy().catch(() => {}); };
  options.signal?.addEventListener('abort', cancel, { once: true });
  try {
    const pdf = await loadingTask.promise.catch((error: unknown) => {
      checkCancelled(options.signal);
      if (error && typeof error === 'object' && 'name' in error && error.name === 'PasswordException') {
        throw new Error('This PDF is password-protected. Unlock a copy before opening it here.');
      }
      throw new Error('This PDF could not be read. It may be damaged or incomplete. Download a fresh copy, or choose a text-based PDF, DOCX or TXT.');
    });
    if (pdf.numPages > 500) throw new Error('This PDF exceeds the local 500-page review limit. Review a smaller document.');
    const pages: string[] = [];
    const chunks: ExtractedDocumentChunk[] = [];
    const pdfPages: ExtractedPdfPage[] = [];
    let previous: Pick<ExtractedDocumentChunk, "sectionTitle" | "chapter"> | undefined;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      checkCancelled(options.signal);
      let page: Awaited<ReturnType<typeof pdf.getPage>> | undefined;
      try {
        page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const captured = capturePdfPage({ pageNumber, viewBox: page.view, rotation: page.rotate, userUnit: page.userUnit,
          items: content.items, styles: content.styles });
        if (options.pdfFlowBoundaries) captured.readingFlow = inspectPdfReadingFlow(captured);
        const lines: string[] = [];
        let line = '';
        for (const item of content.items) {
          if (!('str' in item)) continue;
          line += `${line ? ' ' : ''}${item.str}`;
          if (item.hasEOL) { lines.push(line.trim()); line = ''; }
        }
        if (line.trim()) lines.push(line.trim());
        const pageText = lines.join('\n').trim();

        if (pageText) {
          const detected = partitionPageLines(lines, pageNumber, previous);
          previous = detected.lastSection;
          pages.push(`Page ${pageNumber}\n${pageText}`);
          chunks.push(...detected.chunks);
        }
        pdfPages.push(captured);
      } catch {
        checkCancelled(options.signal);
        if (!options.allowPartialPdf) throw new Error(`Page ${pageNumber} could not be read. Choose a fresh copy before reviewing this PDF.`);
        pdfPages.push({ pageNumber, viewBox: page?.view ?? [], rotation: page?.rotate ?? 0,
          userUnit: page?.userUnit ?? 1, text: '', spans: [], status: 'read-failed', unanchoredRuns: 0 });
      } finally {
        page?.cleanup();
      }
    }

    checkCancelled(options.signal);
    return { ...buildResult(pages.join("\n\n"), "pdf", pdf.numPages, chunks),
      wordCount: countWords(pdfPages.map(page => page.text).join('\n')),
      pdfPages, coverage: pdfTextCoverage(pdfPages) };
  } finally {
    options.signal?.removeEventListener('abort', cancel);
    await loadingTask.destroy();
  }
};

const extractTextFromDocx = async (buffer: ArrayBuffer, options: DocumentExtractionOptions): Promise<ExtractedDocumentText> => {
  // Standalone Node checks use the same reader directly; browsers require a terminable worker.
  const text = typeof window === 'undefined' && typeof Worker === 'undefined'
    ? await (await import('./wordReviewText')).readWordTextDirect(buffer, options.onProgress)
    : await readWordTextInWorker(buffer, options);
  checkCancelled(options.signal);
  return buildResult(text, "docx", null);
};

const extractTextFromPlainText = (buffer: ArrayBuffer): ExtractedDocumentText => {
  const text = new TextDecoder().decode(buffer);
  return buildResult(text, "text", null);
};

export const extractDocumentText = async (file: File, options: DocumentExtractionOptions = {}): Promise<ExtractedDocumentText> => {
  checkCancelled(options.signal);
  const extension = fileExtension(file);
  if (file.size === 0) throw new Error('This file is empty. Choose a file containing text, or paste the text instead.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Use a document up to 25 MB. Compress large appendix images or review a chapter separately.');

  const isPdf = file.type === "application/pdf" || extension === "pdf";
  const isDocx = file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || extension === "docx";
  const isText = file.type.startsWith("text/") || extension === "txt";
  if (!isPdf && !isDocx && !isText) throw new Error("Unsupported file type. Please upload a PDF, DOCX, or TXT file.");
  const buffer = await file.arrayBuffer();
  checkCancelled(options.signal);
  // Hash before PDF.js transfers the buffer to its worker.
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  checkCancelled(options.signal);
  const sourceSha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const provenance = { sourceSha256, extractionVersion: DOCUMENT_EXTRACTION_VERSION } as const;

  if (isPdf) {
    return { ...await extractTextFromPdf(buffer, options), ...provenance };
  }

  if (isDocx) {
    return { ...await extractTextFromDocx(buffer, options), ...provenance };
  }

  return { ...extractTextFromPlainText(buffer), ...provenance };
};
