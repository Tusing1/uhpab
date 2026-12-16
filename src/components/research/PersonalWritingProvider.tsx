import { managedWriting, studentWriting, usageChanged, writingNotice } from '@/lib/studentWriting';
import { getKeyOwner } from '@/lib/aiKeys';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getKeyRevision } from '@/lib/aiKeys';
import { hasPersonalDeepSeek, setPersonalDeepSeek } from '@/lib/personalWritingProvider';

function ManagedWriting() {
  const [message,setMessage]=useState('Checking daily allowance...');
  const [provider,setProvider]=useState('');
  const [last,setLast]=useState('');
  useEffect(()=>{
    let version=0;
    async function refresh(event?:Event){
      const detail=(event as CustomEvent | undefined)?.detail;
      if(detail?.owner && detail.owner!==getKeyOwner()) return;
      if(detail?.provider) setLast(detail.provider);
      const check=++version;
      try {
        const usage=await studentWriting();
        if(check!==version)return;
        setProvider(usage.primary+(usage.fallback?' with Gemini fallback':''));
        setMessage(writingNotice(usage));
      } catch(e) {
        if(check===version)setMessage(e instanceof Error?e.message:'Usage unavailable.');
      }
    }
    void refresh();
    window.addEventListener(usageChanged,refresh);
    return ()=>{version++;window.removeEventListener(usageChanged,refresh)};
  },[]);
  return <section className="space-y-2 border-t pt-3 text-sm">
    <p className="font-medium">Project drafting{provider && ': '+provider}</p>
    <p role="status">{last && 'Last draft: '+last+'. '}{message}</p>
    <p className="text-muted-foreground">Each request counts, including unsuccessful attempts. Drafting sends relevant study text, notes and sources to the provider. Remove identifying details before generating.</p>
  </section>;
}

export default function PersonalWritingProvider() {
  return managedWriting ? <ManagedWriting/> : <PersonalKey/>;
}

function PersonalKey() {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [, refresh] = useState(0);
  const active = hasPersonalDeepSeek();
  const revision = getKeyRevision();

  function update() {
    if (revision !== getKeyRevision()) {
      setError('Your session changed. Check the account before entering a key.');
      return;
    }
    try {
      const value = input.current?.value.trim() || '';
      if (!active && !value) throw new Error('Enter your DeepSeek API key.');
      setPersonalDeepSeek(active ? '' : value);
      if (input.current) input.current.value = '';
      setError('');
      refresh(n => n + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your key.');
    }
  }

  return (
    <section className="space-y-2 text-sm">
      <p className="font-medium" aria-live="polite">Project drafting: {active ? 'DeepSeek Flash' : 'Gemini'}</p>
      <p className="text-muted-foreground">
        Optional for all project drafts in this tab until reload, sign-out or a key change.
        The app forwards your key and draft prompt to DeepSeek. This may include project details,
        notes, sources and text from uploads. Remove identifying information first.
        Your DeepSeek account may be charged. No Gemini search or automatic fallback.
      </p>
      <div className="flex flex-wrap gap-2">
        {!active && <Input key={revision} ref={input} type="password" autoComplete="off"
          aria-label="Personal DeepSeek API key" placeholder="DeepSeek API key (sk-...)"
          className="min-w-0 flex-auto sm:w-48" maxLength={512}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              update();
            }
          }} />}
        <Button type="button" size="sm" variant="outline" onClick={update}>
          {active ? 'Clear key and use Gemini' : 'Use DeepSeek'}
        </Button>
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </section>
  );
}
