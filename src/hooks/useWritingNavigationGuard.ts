import { useEffect } from 'react';
import { isProjectEditorPaneChange } from '@/lib/projectWorkspaceNavigation';

export function useWritingNavigationGuard(pending: boolean, intentionalTransfer?: { readonly current: boolean }) {
  useEffect(() => {
    if (!pending) return;
    const unload = (event: BeforeUnloadEvent) => { if (intentionalTransfer?.current) return; event.preventDefault(); event.returnValue = ''; };
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const navigate = (event: Event) => {
      if (intentionalTransfer?.current) return;
      const destination = (event as Event & { destination?: { url?: string; sameDocument: boolean } }).destination;
      if (destination?.url && isProjectEditorPaneChange(location.href, destination.url)) return;
      if ((event as Event & { destination?: { sameDocument: boolean } }).destination?.sameDocument === false) return;
      if (event.cancelable && !window.confirm('Your latest changes are not saved. Leave without saving?')) event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      if (intentionalTransfer?.current) return;
      const anchor = (event.target as Element)?.closest('a');
      if (anchor && isProjectEditorPaneChange(location.href, anchor.href)) return;
      if (anchor && !anchor.download && anchor.href !== location.href && !window.confirm('Your latest changes are not saved. Leave without saving?')) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener('beforeunload', unload);
    if (navigation) navigation.addEventListener('navigate', navigate);
    else document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); navigation?.removeEventListener('navigate', navigate); document.removeEventListener('click', click, true); };
  }, [pending, intentionalTransfer]);
}
