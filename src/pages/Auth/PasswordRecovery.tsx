import { type FormEvent, useEffect, useRef, useState } from 'react';
import '@/components/home/public.css';
import { KeyRound } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { passwordCallback, supabase } from '@/integrations/supabase/client';
import { PasswordField } from './PasswordField';

type Recovery = { owner: string; expiresAt: number };

// Rendered outside AuthProvider. Use full-page links to restore the ordinary
// client after leaving this in-memory, single-use recovery screen.
export default function PasswordRecovery() {
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid' | 'done'>('checking');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const recovery = useRef<Recovery | null>(null);
  const submitting = useRef(false);
  const alert = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!supabase || passwordCallback !== 'recovery') {
      setStatus('invalid');
      return;
    }
    let timeout: number | undefined;
    // PASSWORD_RECOVERY can fire before this lazy page mounts. In this isolated
    // client INITIAL_SESSION can only come from the current email callback.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (submitting.current) return;
      if (event !== 'PASSWORD_RECOVERY' && event !== 'INITIAL_SESSION' && event !== 'SIGNED_OUT') return;
      window.clearTimeout(timeout);
      const expiresAt = (session?.expires_at ?? 0) * 1000;
      if (!session?.user?.id || !(expiresAt > Date.now())) {
        recovery.current = null;
        setStatus('invalid');
        return;
      }
      recovery.current = { owner: session.user.id, expiresAt };
      setStatus('ready');
      timeout = window.setTimeout(() => {
        if (recovery.current && !submitting.current) setStatus('invalid');
      }, expiresAt - Date.now());
    });
    return () => { data.subscription.unsubscribe(); window.clearTimeout(timeout); };
  }, []);

  useEffect(() => { if (error) alert.current?.focus(); }, [error]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || status !== 'ready') return;
    const identity = recovery.current;
    if (!supabase || !identity || identity.expiresAt <= Date.now()) {
      setStatus('invalid');
      return;
    }
    const form = new FormData(event.currentTarget);
    const password = String(form.get('new-password') ?? '');
    if (!password || password !== form.get('confirm-password')) {
      setError('Enter the same new password in both fields.');
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError('');
    try {
      const { data, error: identityError } = await supabase.auth.getUser();
      if (identityError || data.user?.id !== identity.owner || identity.expiresAt <= Date.now()) {
        if (identityError?.status === 0 || identityError?.status >= 500) {
          setError('Could not verify the link. Check your connection and try again.');
        } else setStatus('invalid');
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        if ([401, 403].includes(updateError.status ?? 0) || identity.expiresAt <= Date.now()) {
          setStatus('invalid');
        } else setError(updateError.message || 'Could not update your password. Please try again.');
        return;
      }
      recovery.current = null;
      setStatus('done');
      // A failed cleanup must not invite the student to submit a second time.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    } catch {
      setError('Could not confirm the change. Check your connection or try signing in with your new password.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <main className="public-study public-auth flex min-h-screen items-center justify-center px-3 py-6 text-foreground">
      <section className="access-form min-w-0 w-full max-w-md space-y-5 border bg-card">
        <div className="access-heading flex items-center gap-3">
          <KeyRound aria-hidden="true" className="access-icon h-11 w-11 shrink-0 p-3" />
          <div>
            <p className="access-eyebrow">UHPAB Study</p>
            <h1 className="text-2xl font-semibold leading-tight">
              {status === 'done' ? 'Password updated' : status === 'invalid' ? 'Link unavailable' : 'Reset password'}
            </h1>
          </div>
        </div>
        {status === 'checking' && <p role="status">Checking your email link…</p>}
        {status === 'invalid' && <>
          <p role="alert">This email link has expired or is invalid. Use the latest email or request a new password reset link.</p>
          <Button asChild className="w-full"><a href="/forgot-password">Request another link</a></Button>
        </>}
        {status === 'done' && <p role="status">Sign in with your new password to continue to your workspace.</p>}
        {status === 'ready' && <form onSubmit={submit} className="space-y-4">
          {error && <Alert ref={alert} tabIndex={-1} variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="space-y-2">
            <Label htmlFor="password">New password</Label>
            <PasswordField id="password" name="new-password" autoComplete="new-password" required disabled={saving} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm new password</Label>
            <PasswordField id="confirmPassword" name="confirm-password" autoComplete="new-password" required disabled={saving} />
          </div>
          <Button type="submit" disabled={saving} className="w-full">{saving ? 'Saving…' : 'Save new password'}</Button>
        </form>}
        {!saving && <Button variant={status === 'done' ? 'default' : 'outline'} asChild className="w-full">
          <a href="/login">{status === 'done' ? 'Sign in' : 'Back to sign in'}</a>
        </Button>}
      </section>
    </main>
  );
}
