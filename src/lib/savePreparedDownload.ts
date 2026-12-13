type PreparedWriter = { write(data: Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> };
export type PreparedDownloadHandle = { getFile(): Promise<Blob>; createWritable(): Promise<PreparedWriter> };
export type PreparedDownloadPicker = (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<PreparedDownloadHandle>;
export type PreparedDownloadPhase = 'choosing' | 'writing' | 'verifying';

const formats: Record<string, { mime: string; description: string; limit: number }> = {
  pdf: { mime: 'application/pdf', description: 'PDF report', limit: 25000000 },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', description: 'Word manuscript', limit: 10000000 },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', description: 'PowerPoint presentation', limit: 25000000 },
  txt: { mime: 'text/plain', description: 'Text document', limit: 25000000 },
  json: { mime: 'application/json', description: 'Working copy', limit: 25000000 },
};
const hash = async (blob: Blob) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), byte => byte.toString(16).padStart(2, '0')).join('');

// Adapted from the tested prepared-file pilot; no cloud or private service dependency.
export async function savePreparedDownload(blob: Blob, fileName: string, picker: PreparedDownloadPicker | undefined, signal: AbortSignal, onPhase: (phase: PreparedDownloadPhase) => void) {
  const extension = fileName.split('.').at(-1)?.toLowerCase() || '';
  const format = formats[extension];
  if (!format || !fileName || /[<>:"/\\\p{Cc}]/u.test(fileName) || blob.size < 1 || blob.size > format.limit || blob.type.split(';')[0].toLowerCase() !== format.mime) throw new Error('This prepared file has an unsupported format or size. Use its download link or prepare it again.');
  signal.throwIfAborted();
  if (!picker) return { status: 'unsupported' as const };
  onPhase('choosing');
  // Invoke the picker inside the student's click, before any asynchronous hashing.
  const pending = picker({ suggestedName: fileName, types: [{ description: format.description, accept: { [format.mime]: ['.' + extension] } }] });
  const handle = await new Promise<PreparedDownloadHandle>((resolve, reject) => {
    const cancel = () => reject(new DOMException('Save cancelled.', 'AbortError'));
    signal.addEventListener('abort', cancel, { once: true });
    pending.then(value => { signal.removeEventListener('abort', cancel); if (signal.aborted) cancel(); else resolve(value); }, error => { signal.removeEventListener('abort', cancel); reject(error); });
    if (signal.aborted) cancel();
  });
  signal.throwIfAborted();
  const existing = await handle.getFile();
  signal.throwIfAborted();
  if (existing.size) throw new Error('Choose a new filename. The existing file has not been overwritten.');
  let writer: PreparedWriter | undefined, closed = false;
  try {
    writer = await handle.createWritable(); signal.throwIfAborted(); onPhase('writing');
    await writer.write(blob); signal.throwIfAborted(); await writer.close(); closed = true;
    signal.throwIfAborted(); onPhase('verifying');
    const saved = await handle.getFile();
    if (saved.size !== blob.size || await hash(saved) !== await hash(blob)) throw new Error('The saved file could not be verified. The prepared copy is still available; try a new filename.');
    signal.throwIfAborted();
    return { status: 'saved' as const, fileName: (saved as File).name || fileName, bytes: saved.size };
  } catch (error) { if (writer && !closed) await writer.abort().catch(() => {}); throw error; }
}
