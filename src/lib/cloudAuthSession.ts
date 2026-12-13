import type { User as CloudUser } from '@supabase/supabase-js';
import type { User } from '@/types';

type SessionCallbacks = {
  loadUser: (identity: CloudUser, isCurrent: () => boolean) => Promise<User>;
  setOwner: (owner: string | null) => void;
  setUser: (user: User | null) => void;
  setReady: () => void;
};

/** Deferred profile reads must never outlive the account that requested them. */
export function createCloudAuthSession(callbacks: SessionCallbacks) {
  let revision = 0;
  let owner: string | null = null;
  let active = true;
  let blocked = false;
  let pending: { owner: string; promise: Promise<void> } | null = null;

  const clear = () => {
    revision++;
    owner = null;
    pending = null;
    callbacks.setOwner(null);
    callbacks.setUser(null);
    callbacks.setReady();
  };

  return {
    start() { active = true; },
    cancel() { active = false; revision++; pending = null; },
    signOut() { blocked = true; clear(); },
    allowSignIn() { blocked = false; },
    getOwner: () => owner,
    isPending: () => pending !== null,
    async accept(identity: CloudUser | null): Promise<void> {
      if (!active || blocked) return;
      if (!identity) { clear(); return; }
      if (pending?.owner === identity.id) return pending.promise;
      const changedOwner = owner !== identity.id;
      owner = identity.id;
      const ticket = ++revision;
      const isCurrent = () => active && !blocked && ticket === revision;
      callbacks.setOwner(identity.id);
      if (changedOwner) callbacks.setUser(null);

      const promise = (async () => {
        // Keep database/key requests outside Supabase's auth event callback.
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        if (!isCurrent()) return;
        try {
          const user = await callbacks.loadUser(identity, isCurrent);
          if (isCurrent()) callbacks.setUser(user);
        } catch {
          if (isCurrent()) callbacks.setUser(null);
        } finally {
          if (isCurrent()) {
            pending = null;
            callbacks.setReady();
          }
        }
      })();
      pending = { owner: identity.id, promise };
      return promise;
    },
  };
}
