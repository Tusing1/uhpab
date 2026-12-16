import { generateContent } from '@/integrations/gemini';
import { managedWriting, studentWriting } from './studentWriting';
import { getKeyRevision } from './aiKeys';

let personal: { key: string; revision: number } | undefined;

export function setPersonalDeepSeek(value: string): void {
  const key = value.trim();
  if (key && !/^sk-[A-Za-z0-9_-]{1,509}$/.test(key)) {
    throw new Error('Enter a DeepSeek API key starting with sk-.');
  }
  personal = key ? { key, revision: getKeyRevision() } : undefined;
}

export function hasPersonalDeepSeek(): boolean {
  if (personal && personal.revision !== getKeyRevision()) personal = undefined;
  return !!personal;
}

const failures: Record<number, string> = {
  400: 'Check your DeepSeek key and draft length.',
  401: 'Check your DeepSeek key.',
  402: 'Check your DeepSeek balance.',
  403: 'DeepSeek denied access.',
  429: 'DeepSeek rate limit reached.',
};

// Choose once, before dispatch. A failed request may still have been billed.
export async function generateWriting(prompt: string): Promise<string> {
  if (managedWriting) return (await studentWriting(prompt)).text!;
  if (!hasPersonalDeepSeek() || !personal) return generateContent(prompt);
  const session = personal;
  const response = await fetch('/api/deepseek', {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: session.key, prompt }),
  }).catch(() => null);
  if (!response?.ok) {
    const message = response && failures[response.status];
    throw new Error((message || 'DeepSeek did not return a complete draft.') + ' No retry or Gemini fallback was attempted.');
  }
  const data = await response.json().catch(() => null);
  if (!hasPersonalDeepSeek() || session !== personal) throw new Error('Your writing key changed. Draft discarded.');
  if (typeof data?.text !== 'string' || !data.text.trim()) throw new Error('No DeepSeek draft returned.');
  return data.text.trim();
}
