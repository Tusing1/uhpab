import type { ManuscriptFonts } from './manuscriptPdfRuntime';

let current: ManuscriptFonts | undefined;
let bundled: ManuscriptFonts | undefined;
let activeRequest: AbortController | undefined;
const FONT_READ_TIMEOUT_MS = 15_000;
const POSTSCRIPT = ['TimesNewRomanPSMT', 'TimesNewRomanPS-BoldMT', 'TimesNewRomanPS-ItalicMT', 'TimesNewRomanPS-BoldItalicMT'];
export const selectedManuscriptFonts = () => current;
export const manuscriptFontsReady = () => !!current && current!==bundled;
export const installedFontAccessAvailable = () => typeof window !== 'undefined' && typeof (window as Window & { queryLocalFonts?: unknown }).queryLocalFonts === 'function';
export const currentManuscriptFonts = () => {
  if (!current) throw new Error('Select Times New Roman for PDF first, or download the Times New Roman DOCX. No substitute font was used.');
  return current;
};

async function readManuscriptFonts(files: Array<Blob>, signal: AbortSignal) {
  signal.throwIfAborted();
  if (files.length !== 4 || files.some(file => !file.size || file.size > 3_000_000)) throw new Error('Choose the four Times New Roman TTF files: regular, bold, italic and bold italic, each up to 3 MB.');
  const { default: fontkit } = await import('@pdf-lib/fontkit');
  signal.throwIfAborted();
  const faces: Partial<ManuscriptFonts> = {};
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    signal.throwIfAborted();
    const font = fontkit.create(bytes);
    if (!/^Times New Roman$/i.test(font.familyName || '') || !POSTSCRIPT.includes(font.postscriptName)) throw new Error('These files are not the complete genuine Times New Roman family. No substitute was configured.');
    const rights = (font['OS/2'] as { fsType?: number | { noEmbedding?: boolean; noSubsetting?: boolean; bitmapOnly?: boolean } })?.fsType;
    if (rights === undefined || (typeof rights === 'number' ? rights & (2 | 256 | 512) : rights.noEmbedding || rights.noSubsetting || rights.bitmapOnly)) throw new Error('This font restricts document embedding or its permissions could not be read. Use the DOCX export instead.');
    const style = POSTSCRIPT.indexOf(font.postscriptName);
    const key = (['normal', 'bold', 'italics', 'bolditalics'] as const)[style];
    if (faces[key]) throw new Error('Choose one file for each Times New Roman style; duplicate styles were selected.');
    faces[key] = bytes;
  }
  if (Object.keys(faces).length !== 4) throw new Error('All four Times New Roman styles are required.');
  return faces as ManuscriptFonts;
}

function configureFonts(read: (signal: AbortSignal) => Promise<ManuscriptFonts>, signal?: AbortSignal): Promise<void> {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  return new Promise<void>((resolve, reject) => {
    const cancel = () => request.abort(signal?.reason);
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      request.signal.removeEventListener('abort', aborted);
      if (activeRequest === request) activeRequest = undefined;
    };
    const aborted = () => { cleanup(); reject(request.signal.reason); };
    const timer = setTimeout(() => request.abort(new Error('Reading fonts timed out. Select the four Times New Roman TTF files below, retry installed fonts, or use DOCX.')), FONT_READ_TIMEOUT_MS);
    request.signal.addEventListener('abort', aborted, { once: true });
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) { cancel(); return; }
    // The browser permission prompt cannot be cancelled; only a live request may commit.
    void read(request.signal).then(faces => {
      if (request.signal.aborted) return;
      current = faces;
      cleanup();
      resolve();
    }, error => { cleanup(); reject(error); });
  });
}

export function configureManuscriptFonts(files: Array<Blob>, signal?: AbortSignal) {
  return configureFonts(request => readManuscriptFonts(files, request), signal);
}

export function configureBundledFonts(signal?:AbortSignal){
  return configureFonts(async request=>{
    if(bundled)return bundled;
    const {default:urls}=await import('./tinosFonts');
    const [normal,bold,italics,bolditalics]=await Promise.all(urls.map(async url=>{
      const response=await fetch(url,{signal:request});
      if(!response.ok)throw Error('Could not load Tinos. Retry or download Word.');
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(bytes[0]!==0||bytes[1]!==1)throw Error('Invalid PDF font. Refresh and try again.');
      return bytes;
    }));
    request.throwIfAborted();
    bundled={normal,bold,italics,bolditalics};
    return bundled;
  },signal);
}

export function configureInstalledManuscriptFonts(signal?: AbortSignal) {
  return configureFonts(async request => {
    const api = window as Window & { queryLocalFonts?: (options: { postscriptNames: string[] }) => Promise<Array<{ blob: () => Promise<Blob> }>> };
    if (!api.queryLocalFonts) throw new Error('This browser cannot read installed fonts. Select the four TTF files below, or use DOCX.');
    const fonts = await api.queryLocalFonts({ postscriptNames: POSTSCRIPT });
    request.throwIfAborted();
    const files = await Promise.all(fonts.map(font => font.blob()));
    return readManuscriptFonts(files, request);
  }, signal);
}
