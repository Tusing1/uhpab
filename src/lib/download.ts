import { toast } from 'sonner';
import { savePreparedDownload, type PreparedDownloadPicker } from './savePreparedDownload';

export const sanitizeFileName = (name: string) => {
  const clean = name
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, '-')
    .replace(/\s+/g, ' ')
    .trim();
  const extension = clean.match(/\.(?:pdf|docx?|pptx?|txt|csv|json|zip)$/i)?.[0] || '';
  return (clean.length > 120 && extension ? clean.slice(0, 120 - extension.length) + extension : clean.slice(0, 120)) || 'download';
};

type DownloadOptions = {
  notify?: boolean;
  message?: string;
};

const DOWNLOAD_BACKUP_ID = 'uhpab-download-backup';
let downloadSequence = 0;
let releaseBackup: (() => void) | null = null;
const pendingLinks = new Set<HTMLAnchorElement>();
let downloadToast: string | number | undefined;
let downloadRegion: HTMLElement | null = null;

export const clearPreparedDownloads = () => {
  downloadSequence++;
  if (typeof document !== 'undefined') document.getElementById(DOWNLOAD_BACKUP_ID)?.remove();
  releaseBackup?.();
  releaseBackup = null;
  pendingLinks.forEach(link => link.remove());
  pendingLinks.clear();
  if (downloadToast !== undefined) toast.dismiss(downloadToast);
  downloadToast = undefined;
};

export const registerPreparedDownloadRegion = (region: HTMLElement) => {
  if (downloadRegion && downloadRegion !== region) clearPreparedDownloads();
  downloadRegion = region;
  return () => {
    if (downloadRegion !== region) return;
    clearPreparedDownloads();
    downloadRegion = null;
  };
};

const showDownloadBackup = (url: string, fileName: string, release: () => void, blob?: Blob) => {
  const generation = downloadSequence;
  let activeSave: AbortController | null = null;
  releaseBackup?.();
  releaseBackup = () => { activeSave?.abort(); release(); };
  const existing = document.getElementById(DOWNLOAD_BACKUP_ID);
  existing?.remove();

  const panel = document.createElement('div');
  panel.id = DOWNLOAD_BACKUP_ID;
  panel.setAttribute('role', 'status');
  panel.style.position = 'relative';
  panel.style.width = '100%';
  panel.style.maxWidth = '100%';
  panel.style.minWidth = '0';
  panel.style.overflowWrap = 'anywhere';
  panel.style.boxSizing = 'border-box';
  panel.style.padding = '14px';
  panel.style.border = '1px solid #bfdbfe';
  panel.style.borderRadius = '8px';
  panel.style.background = '#ffffff';
  panel.style.color = '#0f172a';
  panel.style.fontFamily = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const title = document.createElement('p');
  title.textContent = 'Download ready';
  title.style.margin = '0 0 4px';
  title.style.fontWeight = '700';
  title.style.fontSize = '14px';

  const filename = document.createElement('p');
  filename.textContent = fileName;
  filename.style.margin = '0 0 6px';
  filename.style.fontSize = '13px';
  filename.style.fontWeight = '600';

  const detail = document.createElement('p');
  detail.textContent = 'If it did not save automatically, choose where to save it or use the download link.';
  detail.style.margin = '0 0 10px';
  detail.style.fontSize = '12px';
  detail.style.lineHeight = '1.5';
  detail.style.color = '#475569';

  const actions = document.createElement('div');
  actions.style.display = 'flex';
  actions.style.gap = '8px';
  actions.style.alignItems = 'center';
  actions.style.flexWrap = 'wrap';

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.textContent = 'Download again';
  link.setAttribute('aria-label', `Download ${fileName}`);
  link.style.display = 'inline-flex';
  link.style.alignItems = 'center';
  link.style.minHeight = '34px';
  link.style.padding = '0 12px';
  link.style.borderRadius = '8px';
  link.style.background = '#0f766e';
  link.style.color = '#ffffff';
  link.style.fontWeight = '700';
  link.style.fontSize = '13px';
  link.style.textDecoration = 'none';

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.setAttribute('aria-label', `Close download options for ${fileName}`);
  close.style.minHeight = '34px';
  close.style.padding = '0 10px';
  close.style.border = '1px solid #cbd5e1';
  close.style.borderRadius = '8px';
  close.style.background = '#ffffff';
  close.style.color = '#334155';
  close.style.cursor = 'pointer';
  close.onclick = clearPreparedDownloads;

  const picker = (window as Window & { showSaveFilePicker?: PreparedDownloadPicker }).showSaveFilePicker;
  if (picker && blob) {
    const save = document.createElement('button');
    save.type = 'button'; save.textContent = 'Save to file'; save.style.cssText = link.style.cssText; save.style.border = '0'; save.style.cursor = 'pointer';
    save.onclick = async () => {
      if (activeSave || generation !== downloadSequence) return;
      const controller = new AbortController(); activeSave = controller; save.disabled = true;
      try {
        const result = await savePreparedDownload(blob, fileName, picker.bind(window), controller.signal, phase => {
          if (generation === downloadSequence) detail.textContent = phase === 'choosing' ? 'Choose a new filename in the Save window.' : phase === 'writing' ? 'Saving file...' : 'Checking the saved file...';
        });
        if (generation === downloadSequence) {
          title.textContent = result.status === 'saved' ? 'File saved and verified' : 'Download ready';
          detail.textContent = result.status === 'saved' ? `${result.fileName} was saved and checked against the prepared copy.` : 'Direct saving is unavailable. Use Download again.';
        }
      } catch (error) {
        if (generation === downloadSequence) detail.textContent = error instanceof DOMException && error.name === 'AbortError' ? 'Save cancelled. Your prepared file is still ready.' : error instanceof Error ? error.message : 'File not saved. Your prepared copy is still ready.';
      } finally { if (activeSave === controller) activeSave = null; save.disabled = false; }
    };
    actions.append(save);
  }
  actions.append(link, close);
  panel.append(title, filename, detail, actions);
  (downloadRegion ?? document.body).appendChild(panel);
};

const createBackupUrl = async (url: string) => {
  if (!url.startsWith('blob:')) return { url, revoke: false };

  try {
    const blob = await fetch(url).then((response) => response.blob());
    return { url: URL.createObjectURL(blob), revoke: true, blob };
  } catch {
    return { url, revoke: false };
  }
};

export const triggerBrowserDownload = (
  url: string,
  fileName: string,
  { notify = true, message = 'Download started' }: DownloadOptions = {}
) => {
  const sequence = ++downloadSequence;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  pendingLinks.add(link);
  document.body.appendChild(link);
  link.click();

  createBackupUrl(url).then(({ url: backupUrl, revoke, blob }) => {
    const release = () => { if (revoke) URL.revokeObjectURL(backupUrl); };
    if (sequence !== downloadSequence) { release(); return; }
    // Keep this one backup usable while its visible download action is available.
    showDownloadBackup(backupUrl, fileName, release, blob);
  });

  if (notify) {
    if (downloadToast !== undefined) toast.dismiss(downloadToast);
    downloadToast = toast.success(message, {
      description: `${fileName} is ready. Confirm the browser's save prompt. ${downloadRegion ? 'Download options are available above the workspace.' : 'Download options follow the page content.'}`,
      duration: 6500,
    });
  }

  window.setTimeout(() => {
    link.remove();
    pendingLinks.delete(link);
  }, 3000);
};
