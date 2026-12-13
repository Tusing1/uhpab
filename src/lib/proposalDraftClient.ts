import { z } from 'zod';
import { ResearchServiceError } from './researchServiceError';
import { PROPOSAL_DRAFT_DATABASE, PROPOSAL_DRAFT_POLICY, PROPOSAL_DRAFT_SERVICE, proposalDraftInputHash, type DraftProject } from './protectedProposalDraft';

const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);
const resultSchema = z.object({ status: z.literal('completed'), requestId: z.string().uuid(), inputHash: hashSchema, content: z.string().min(1), notices: z.array(z.string()), provider: z.enum(['deepseek', 'gemini']), recovered: z.boolean() });
const pointerSchema = z.object({ ownerId: z.string(), projectId: z.string(), section: z.string(), component: z.string(), policyVersion: z.literal(PROPOSAL_DRAFT_POLICY), requestId: z.string().uuid(), inputHash: hashSchema }).strict();
type Session = { access_token: string; user: { id: string } };
export function createProposalDraftClient(options: { url: string; publicKey: string; session(): Promise<Session | null>; storage?: Storage; send?: typeof fetch }) {
  if (options.url !== PROPOSAL_DRAFT_DATABASE) throw new Error('The protected drafting connection is not configured.');
  let busy = false;
  const call = async (session: Session, body: unknown) => {
    const response = await (options.send || fetch)(`${options.url}/functions/v1/${PROPOSAL_DRAFT_SERVICE}`, { method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: options.publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(55000) });
    const text = await response.text();
    if (text.length > 100000) throw new ResearchServiceError('Protected drafting returned an oversized response. No writing was changed.', 502, 'private_draft_response');
    let data: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      data = parsed as Record<string, unknown>;
    } catch { throw new ResearchServiceError('Protected drafting returned an unreadable response. No writing was changed.', 502, 'private_draft_response'); }
    return { response, data };
  };
  return { async draft(project: DraftProject, section: string, component: string) {
    if (busy) throw new Error('A private draft is already being prepared.');
    busy = true;
    try {
      const initial = await options.session();
      const session = initial ? { access_token: initial.access_token, user: { id: initial.user.id } } : null;
      if (!session || session.user.id !== project.userId) throw new ResearchServiceError('Sign in to the test proposal owner account again.', 401, 'private_draft_session');
      const ownerId = project.userId, projectId = project.id;
      const inputHash = await proposalDraftInputHash(project);
      const assertCurrent = async () => {
        const current = await options.session();
        if (!current || current.user.id !== session.user.id || current.access_token !== session.access_token || project.userId !== ownerId || project.id !== projectId)
          throw new ResearchServiceError('The sign-in session changed. The draft was discarded; your writing is unchanged.', 401, 'private_draft_session');
        if (await proposalDraftInputHash(project) !== inputHash) throw new Error('The proposal version changed. The draft was discarded; your writing is unchanged.');
      };
      const key = `uhpab-private-draft:${[ownerId, projectId, section, component].map(encodeURIComponent).join(':')}`;
      const identity = { ownerId, projectId, section, component, policyVersion: PROPOSAL_DRAFT_POLICY, inputHash } as const;
      const storage = options.storage;
      if (!storage) throw new Error('Durable request recovery is unavailable in this browser; no paid draft was started.');
      // Never overwrite an uncertain request, even if its pointer is stale or damaged.
      const saved = storage.getItem(key);
      let pointer: z.infer<typeof pointerSchema>;
      if (saved !== null) {
        pointer = pointerSchema.parse(JSON.parse(saved));
        if (Object.entries(identity).some(([field, value]) => pointer[field as keyof typeof pointer] !== value))
          throw new Error('The saved draft request belongs to another owner, project, section or proposal version. No new draft was started.');
      } else pointer = { ...identity, requestId: crypto.randomUUID() };
      await assertCurrent();
      const created = saved === null;
      const serialized = JSON.stringify(pointer);
      // Retain only bound request identity, never credentials, prompts or manuscript text.
      if (created) {
        storage.setItem(key, serialized);
        if (storage.getItem(key) !== serialized) throw new Error('Durable request recovery could not be confirmed; no paid draft was started.');
      }
      const lookup = { projectId, requestId: pointer.requestId, inputHash };
      let reply: Awaited<ReturnType<typeof call>>;
      try {
        reply = await call(session, created
          ? { operation: 'generate', ...lookup, section, component, approved: true, policyVersion: PROPOSAL_DRAFT_POLICY }
          : { operation: 'status', ...lookup });
      } catch (error) {
        await assertCurrent();
        throw error;
      }
      await assertCurrent();
      const { response, data } = reply;
      if (!response.ok) {
        // Only a definite pre-dispatch denial can release this invocation's pointer.
        if (created && data.notStarted === true && storage.getItem(key) === serialized) storage.removeItem(key);
        throw new ResearchServiceError(typeof data.message === 'string' ? data.message : 'Protected drafting is unavailable. No writing was changed.', response.status, typeof data.error === 'string' ? data.error : 'private_draft_unavailable');
      }
      const result = resultSchema.parse(data);
      if (result.inputHash !== inputHash || result.requestId !== pointer.requestId || (!created && !result.recovered)) throw new Error('The draft belongs to another request. Your writing is unchanged.');
      return result;
    } finally { busy = false; }
  } };
}
