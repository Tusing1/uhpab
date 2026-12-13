import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createSourceComparisonExports, type SourceExportInput, type SourceExportRecovery } from '@/lib/sourceComparisonExports';
import { clearPreparedDownloads } from '@/lib/download';

export function useSourceExportRecovery(ownerId: string | null, jobId: string | null) {
  const store = useMemo(() => createSourceComparisonExports(), []);
  const [prepared, setPrepared] = useState<SourceExportRecovery['prepared']>(null), [error, setError] = useState('');
  const [checking, setChecking] = useState(false), [saving, setSaving] = useState(false);
  const generation = useRef(0), url = useRef<string | null>(null);
  const publish = useCallback((bytes: ArrayBuffer, fileName: string) => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    setPrepared({ url: url.current, fileName });
  }, []);
  useEffect(() => {
    const token = ++generation.current;
    setPrepared(null); setError(''); setSaving(false); setChecking(!!ownerId && !!jobId);
    if (ownerId && jobId) void store.latest(ownerId, jobId).then(saved => {
      if (generation.current === token && saved) publish(saved.bytes, saved.fileName);
    }).catch(cause => { if (generation.current === token) setError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The retained report could not be verified. You can prepare another copy without changing the original.'); })
      .finally(() => { if (generation.current === token) setChecking(false); });
    return () => {
      // Invalidate any newer load/save too, rather than a captured operation.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++; if (url.current) URL.revokeObjectURL(url.current); url.current = null; clearPreparedDownloads();
    };
  }, [store, ownerId, jobId, publish]);
  const save = useCallback(async (input: SourceExportInput) => {
    if (!ownerId || !jobId) throw new Error('This comparison is not retained on this device.');
    const token = generation.current; setSaving(true); setError('');
    try { const saved = await store.save(ownerId, jobId, input); if (generation.current === token) publish(saved.bytes, saved.fileName); }
    catch (cause) {
      if (generation.current === token) setError(cause instanceof Error && cause.name !== 'ZodError' ? cause.message : 'The ready PDF could not be retained. Download it from this tab; earlier copies are unchanged.');
    } finally { if (generation.current === token) setSaving(false); }
  }, [ownerId, jobId, store, publish]);
  const recovery = useMemo<SourceExportRecovery | undefined>(() => ownerId && jobId ? { prepared, save } : undefined, [ownerId, jobId, prepared, save]);
  return { recovery, prepared, error, checking, saving };
}
