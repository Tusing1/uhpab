import { z } from 'zod';
import type { Project } from '@/types';
import { snapshotPayloadMatchesProject } from './legacySnapshot';
import type { ArchivedProjectRevision, RevisionScope, SavedProjectReader } from './revisionArchive';
import { type CloudCaptureRequest, type CloudInputHeader, type CloudReceiptHeader, type CloudReviewKey, type CloudReviewKind, createCloudReviewArchive } from './cloudReviewArchive';
import { buildWholeProjectReceipt, WHOLE_PROJECT_REVIEW_ENGINE } from './wholeProjectReview';
import { reviewSavedSection, SECTION_REVIEW_ENGINE } from './sectionReview';
import { sectionFromArchivedInput } from './sectionHandoff';
import { buildSavedSourceUseReceipt, SAVED_SOURCE_USE_ENGINE } from './savedSourceUse';

export const CLOUD_HISTORY_SESSION_MARKER = 'private-cloud-history-session-1';
export const cloudHistoryEngines = { structure: WHOLE_PROJECT_REVIEW_ENGINE, wording: SECTION_REVIEW_ENGINE, 'source-use': SAVED_SOURCE_USE_ENGINE };
export type CloudHistoryReceipt = Awaited<ReturnType<ReturnType<typeof createCloudReviewArchive>['saveReceipt']>>;
type Pending = { kind: 'capture'; request: CloudCaptureRequest } | { kind: 'receipt'; key: CloudReviewKey; receipt: unknown };
export type CloudHistoryJournal = { read(): unknown; write(value: unknown): void; clear(): void };
const recoverySchema = z.object({ schemaVersion: z.literal(1), ownerId: z.string().uuid(), projectId: z.string().uuid(),
  pending: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('capture'), request: z.object({ ownerId: z.string().uuid(), projectId: z.string().uuid(), inputId: z.string().regex(/^[a-f0-9]{64}$/), snapshotText: z.string(), originalText: z.string(), expectedUpdatedAt: z.string() }).strict() }).strict(),
    z.object({ kind: z.literal('receipt'), key: z.object({ inputId: z.string().regex(/^[a-f0-9]{64}$/), kind: z.enum(['structure','wording','source-use']), sectionId: z.string(), componentId: z.string(), engineVersion: z.string() }).strict(), receipt: z.unknown() }).strict(),
  ]) }).strict();
export type CloudHistoryState = {
  phase: 'idle' | 'loading' | 'preparing' | 'saving' | 'refreshing' | 'opening' | 'checking' | 'recovering';
  message: string; tone: 'neutral' | 'success' | 'warning' | 'error';
  project: Project | null; inputs: CloudInputHeader[]; receipts: CloudReceiptHeader[];
  selected: ArchivedProjectRevision | null; selectedMatchesDraft: boolean;
  openedReceipt: CloudHistoryReceipt | null; pending: Pending | null;
  historyStale: boolean; recoveryBlocked: boolean; accountUnavailable: boolean;
};
type Host = { scope: RevisionScope; archive: ReturnType<typeof createCloudReviewArchive>; readSaved: SavedProjectReader;
  sessionOwner(): Promise<string | null>; journal: CloudHistoryJournal };

/** Private trial controller. Its journal is request recovery, never a cloud-save acknowledgement. */
export function createCloudHistorySession(host: Host) {
  const scope = Object.freeze({ ...host.scope });
  const initial = (): CloudHistoryState => ({ phase: 'idle', message: '', tone: 'neutral', project: null, inputs: [], receipts: [],
    selected: null, selectedMatchesDraft: false, openedReceipt: null, pending: null, historyStale: false, recoveryBlocked: false, accountUnavailable: false });
  let state = Object.freeze(initial()), running = false, epoch = 0, disposed = false, restored = false;
  const listeners = new Set<() => void>();
  const update = (change: Partial<CloudHistoryState>) => { if (!disposed) { state = Object.freeze({ ...state, ...change }); listeners.forEach(listener => listener()); } };
  function accountChanged() {
    epoch++; running = false;
    try { host.journal.clear(); } catch { /* Do not expose an old account's recovery text. */ }
    update({ ...initial(), accountUnavailable: true, tone: 'error', message: 'The test account changed. Previous documents and recovery details are hidden.' });
  }
  async function active(token: number) {
    if (disposed || token !== epoch) throw new Error('This history request is no longer active.');
    const owner = await host.sessionOwner();
    if (disposed || token !== epoch) throw new Error('This history request is no longer active.');
    if (owner === null) throw new Error('The owner sign-in could not be verified.');
    if (owner !== scope.ownerId) { accountChanged(); throw new Error('The owner account is unavailable.'); }
    if (disposed || token !== epoch) throw new Error('This history request is no longer active.');
  }
  async function ownedProject(token: number) {
    await active(token); const project = await host.readSaved(scope); await active(token);
    if (!project || project.id !== scope.projectId || project.userId !== scope.ownerId) throw new Error('The saved project is unavailable in this account. No history was replaced.');
    return project;
  }
  function remember(pending: Pending) {
    try { host.journal.write({ schemaVersion: 1, ...scope, pending }); }
    catch { throw new Error('Recovery details cannot be kept in this tab. No save was sent.'); }
    update({ pending });
  }
  function clearPending() { host.journal.clear(); update({ pending: null, recoveryBlocked: false }); }
  function restore() {
    if (restored) return; restored = true;
    try {
      const raw = host.journal.read(); if (raw == null) return;
      const recovery = recoverySchema.parse(raw);
      if (recovery.ownerId !== scope.ownerId || recovery.projectId !== scope.projectId ||
        (recovery.pending.kind === 'capture' && (recovery.pending.request.ownerId !== scope.ownerId || recovery.pending.request.projectId !== scope.projectId))) throw new Error('Different recovery owner.');
      update({ pending: recovery.pending as Pending, tone: 'warning', message: 'An earlier save is waiting for confirmation. Check its saved status or retry that same save.' });
    } catch { update({ recoveryBlocked: true, tone: 'error', message: 'Recovery details could not be read. No new save will be sent until those temporary details are cleared.' }); }
  }
  async function history(token: number) {
    const project = await ownedProject(token), inputs = await host.archive.list(scope), receipts = await host.archive.listReceipts(scope); await active(token);
    update({ project, inputs, receipts, historyStale: false, selectedMatchesDraft: state.selected ? snapshotPayloadMatchesProject(state.selected.snapshot, project) : false });
  }
  async function action(phase: CloudHistoryState['phase'], run: (token: number) => Promise<void>) {
    if (running || disposed || state.accountUnavailable) return;
    running = true; const token = ++epoch; update({ phase, message: '', tone: 'neutral' });
    try { await active(token); await run(token); }
    catch (error) {
      if (!disposed && token === epoch) {
        const currentOwner = await Promise.resolve().then(() => host.sessionOwner()).catch(() => null);
        if (disposed || token !== epoch) return;
        if (currentOwner === null) update({ project: null, inputs: [], receipts: [], selected: null, selectedMatchesDraft: false,
          openedReceipt: null, historyStale: true, tone: 'error', message: 'Sign-in could not be verified. Saved text is hidden; pending recovery details are kept. Reconnect and refresh or retry.' });
        else if (currentOwner !== scope.ownerId) accountChanged();
        else update({ tone: 'error', historyStale: state.pending ? true : state.historyStale, message: state.pending ? 'Save not confirmed. The same request is kept in this tab; check its saved status or retry it.'
          : error instanceof Error && error.name !== 'ZodError' ? error.message : 'History could not be verified. Your saved draft is unchanged.' });
      }
    } finally { if (!disposed && token === epoch) { running = false; update({ phase: 'idle' }); } }
  }
  async function selected(copy: ArchivedProjectRevision, token: number) {
    const project = await ownedProject(token); update({ selected: copy, project, openedReceipt: null, selectedMatchesDraft: snapshotPayloadMatchesProject(copy.snapshot, project) });
  }
  async function refreshAfterConfirmed(token: number, message: string) {
    update({ phase: 'refreshing', tone: 'success', message });
    try { await history(token); }
    catch { await active(token); update({ historyStale: true, tone: 'warning', message: `${message} The history list could not refresh; its previous entries are still shown.` }); }
  }
  async function commit(pending: Pending, token: number) {
    update({ phase: 'saving' });
    if (pending.kind === 'capture') {
      const copy = await host.archive.commitCapture(scope, pending.request); await active(token);
      clearPending(); await selected(copy, token);
      await refreshAfterConfirmed(token, 'Saved version confirmed. An identical save reuses its existing version.');
    } else {
      const receipt = await host.archive.saveReceipt(scope, pending.key, pending.receipt); await active(token);
      const copy = await host.archive.get(scope, pending.key.inputId); await active(token);
      if (!copy) throw new Error('The original saved version is unavailable.');
      clearPending(); await selected(copy, token); update({ openedReceipt: receipt });
      await refreshAfterConfirmed(token, 'Check result confirmed for this exact saved version.');
    }
  }
  return {
    getState: () => state,
    activate() { if (disposed) { disposed = false; running = false; restored = false; epoch++; update(initial()); } },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    accountChanged,
    dispose() { disposed = true; epoch++; listeners.clear(); },
    load: () => action('loading', async token => { restore(); try { await history(token); } catch (error) { update({ historyStale: true }); throw error; } }),
    keepVersion: () => action('preparing', async token => {
      if (state.pending || state.recoveryBlocked) throw new Error('Resolve the earlier save before keeping another version.');
      const project = await ownedProject(token), request = await host.archive.prepareCapture(scope, project.updatedAt); await active(token);
      remember({ kind: 'capture', request }); await commit({ kind: 'capture', request }, token);
    }),
    retry: () => action('recovering', async token => { if (!state.pending) throw new Error('No earlier save is waiting.'); await commit(state.pending, token); }),
    recover: () => action('recovering', async token => {
      const pending = state.pending; if (!pending) throw new Error('No earlier save is waiting.');
      const copy = await host.archive.get(scope, pending.kind === 'capture' ? pending.request.inputId : pending.key.inputId); await active(token);
      const receipt = pending.kind === 'receipt' && copy ? await host.archive.getReceipt(scope, pending.key) : null; await active(token);
      if (!copy || (pending.kind === 'receipt' && !receipt)) { update({ tone: 'warning', message: 'That exact save was not found. Nothing new was sent. Retry the same save when ready.' }); return; }
      clearPending(); await selected(copy, token); update({ openedReceipt: receipt }); await refreshAfterConfirmed(token, 'The earlier save was found and verified. No duplicate was created.');
    }),
    abandonRecovery: () => action('recovering', async token => {
      clearPending(); update({ tone: 'warning', message: 'Temporary recovery details cleared. Any already saved version remains in history.' }); await history(token);
    }),
    openVersion: (inputId: string) => action('opening', async token => {
      update({ openedReceipt: null, selected: null, selectedMatchesDraft: false });
      const copy = await host.archive.get(scope, inputId); await active(token);
      if (!copy) throw new Error('This exact saved version is unavailable. A newer version was not substituted.');
      await selected(copy, token);
    }),
    check: (kind: CloudReviewKind) => action('checking', async token => {
      if (state.pending || state.recoveryBlocked) throw new Error('Resolve the earlier save before checking another version.');
      const inputId = state.selected?.inputId;
      if (!inputId) throw new Error('Open a saved version before checking it.');
      const copy = await host.archive.get(scope, inputId); await active(token);
      if (!copy) throw new Error('The original saved version is unavailable.');
      const key: CloudReviewKey = { inputId, kind, engineVersion: cloudHistoryEngines[kind], sectionId: kind === 'structure' ? '' : 'chapter1', componentId: kind === 'structure' ? '' : 'introduction' };
      const reference = { projectId: scope.projectId, inputId, sectionId: 'chapter1', componentId: 'introduction', purpose: 'review' as const };
      const receipt = kind === 'structure' ? await buildWholeProjectReceipt(copy) : kind === 'source-use' ? buildSavedSourceUseReceipt(copy, reference)
        : reviewSavedSection({ ...sectionFromArchivedInput(reference, copy), status: 'current' });
      await active(token); const pending: Pending = { kind: 'receipt', key, receipt }; remember(pending); await commit(pending, token);
    }),
    openReceipt: (key: CloudReviewKey) => action('opening', async token => {
      update({ openedReceipt: null });
      const copy = await host.archive.get(scope, key.inputId); await active(token);
      if (!copy) throw new Error('The original saved version is unavailable.');
      const receipt = await host.archive.getReceipt(scope, key); await active(token);
      if (!receipt) throw new Error('The saved check is unavailable. No new result was generated.');
      await selected(copy, token); update({ openedReceipt: receipt });
    }),
  };
}
