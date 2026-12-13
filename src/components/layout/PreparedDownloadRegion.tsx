import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { registerPreparedDownloadRegion } from '@/lib/download';

export function PreparedDownloadRegion() {
  const ref = useRef<HTMLDivElement>(null);
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (ref.current) return registerPreparedDownloadRegion(ref.current);
  }, [pathname, search]);
  return <div ref={ref} role="region" aria-label="Prepared download" className="container min-w-0 py-3 empty:hidden" data-prepared-download-region />;
}
