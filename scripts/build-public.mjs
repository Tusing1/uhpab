import { build, loadEnv } from 'vite';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';

const configuration = loadEnv('production', process.cwd(), 'VITE_');
if (!configuration.VITE_SUPABASE_URL?.startsWith('https://') || !configuration.VITE_SUPABASE_ANON_KEY) throw new Error('Set public Supabase URL and anon key before building.');
const privateFields = ['VITE_GOOGLE_AI_API_KEY', 'VITE_GEMINI_API_KEY', 'VITE_OPENAI_API_KEY', 'VITE_DEEPSEEK_API_KEY'];
const privateValues = privateFields.map(name => configuration[name]).filter(value => value?.length >= 8);
for (const name of privateFields) process.env[name] = '';
process.env.VITE_ENABLE_DEMO_AUTH = 'false';
process.env.VITE_ALLOW_BROWSER_OPENAI = 'false';
process.env.VITE_PROJECT_REVIEW_HISTORY = 'false';
process.env.VITE_PROJECT_STUDY_JOURNEY = 'false';
process.env.VITE_PROJECT_APPENDIX_UPLOADS = 'false';
process.env.VITE_PRIVATE_RESEARCH_READY = 'false';
const privateProposalPreview = false;
process.env.VITE_PRIVATE_PROPOSAL_DRAFT = privateProposalPreview ? 'true' : 'false';

const browserKey = configuration.VITE_SUPABASE_ANON_KEY || '';
if (browserKey.startsWith('sb_secret_')) throw new Error('A private database credential cannot be used in a public build.');
if (browserKey.split('.').length === 3) {
  let role;
  try { role = JSON.parse(Buffer.from(browserKey.split('.')[1], 'base64url').toString('utf8')).role; }
  catch { throw new Error('The browser database credential could not be validated.'); }
  if (role !== 'anon') throw new Error('The browser database credential must have the public anon role.');
}

// Check the draft preview using public fixtures. Keep the output outside dist.
const auditPreview = process.env.CF_PAGES_BRANCH === 'codex/phase-40-academic-checks';
process.env.VITE_PHASE40_AUDIT = auditPreview ? 'yes' : 'no';
if (auditPreview) {
  // The suite builds a second, public-only bundle with CF_PAGES_BRANCH unset.
  // Run in a child so the test build cannot change the preview environment.
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, ['scripts/check-phase40.mjs'], { stdio: 'inherit' });
}
let reviewIncluded = false;

const profiling = process.argv.includes('--profile');
const outputIndex = process.argv.indexOf('--out-dir');
if (outputIndex !== -1 && (!process.argv[outputIndex + 1] || process.argv[outputIndex + 1].startsWith('--'))) throw new Error('A local build output directory is required.');
const outputDirectory = resolve(outputIndex !== -1 ? process.argv[outputIndex + 1] : profiling ? 'tmp/mobile-profile/application' : 'dist');
const outputRelative = relative(process.cwd(), outputDirectory);
if (!outputRelative || outputRelative.startsWith('..') || isAbsolute(outputRelative)) throw new Error('Build output must stay inside a workspace subdirectory.');
if (!/^(?:dist|(?:tmp|releases)\/.+)$/i.test(outputRelative.replaceAll('\\', '/'))) throw new Error('Build output must use a generated dist, tmp or releases directory, never source files.');
if (privateProposalPreview && !/^tmp\/protected-preview\//.test(outputRelative.replaceAll('\\', '/'))) throw new Error('Private proposal drafting can only be built into an explicitly protected preview folder.');
await build({ configFile: 'vite.public.ts', configLoader: 'runner', mode: 'production', build: { outDir: outputDirectory, ...(profiling ? { manifest: true } : {}) } });
let feedbackReleaseFound = false;
async function inspect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await inspect(path);
    else if (/\.(?:js|mjs|html|css|json|map)$/.test(entry.name)) {
      const text = await readFile(path, 'utf8');
      if (text.includes('phase40-audit-only')) reviewIncluded = true;
      // The feedback endpoint rejects normal phase names in its optional diagnostic field.
      if (entry.name.endsWith('.js') && /["']20\d\d\.\d\d\.\d\d-feedback\.\d{1,3}["']/.test(text)) feedbackReleaseFound = true;
      if (!privateProposalPreview && ['private-proposal-drafts-1', 'research-proposal-draft'].some(marker => text.includes(marker))) throw new Error('The private proposal drafting connection entered a public build. Do not publish this output.');
      if (text.includes('native-editorial-receipt-1')) throw new Error('The private native review receipt entered the public build. Do not publish this output.');
      if (text.includes('disabled-native-editorial-backup-1') || text.includes('research_native_editorial_receipts')) throw new Error('The disabled native receipt backup entered the public build. Do not publish this output.');
      if (['private-anchored-marking-execution-1','private-anchored-marking-execution-2','research-marking-provider-pilot'].some(marker=>text.includes(marker))) throw new Error('The private anchored-marking adapter entered the public build. Do not publish this output.');
      if (text.includes('uhpab-calibration-anchors-v1') || text.includes('weighted-evidence-credit-v2')) throw new Error('The unapproved scoring-anchor preview entered the public build. Do not publish this output.');
      if (text.includes('synthetic-anchor-review-cases-1')) throw new Error('The private synthetic calibration cases entered the public build. Do not publish this output.');
      if (text.includes('synthetic-marking-calibration-2026-12-02-v1')) throw new Error('The expanded offline marking calibration entered the public build. Do not publish this output.');
      if (['private-table-bound-marking-5','private-table-marking-response-5','private-table-marking-prompt-5','weighted-evidence-credit-v6-linked-results','source-bound-result-links-1'].some(marker=>text.includes(marker))) throw new Error('The local-only prose/objective linking trial entered the public build. Do not publish this output.');
      if (['local-trusted-result-execution-1','local-trusted-native-source-1','local-trusted-result-record-1','synthetic-local-v5-ledger-1'].some(marker=>text.includes(marker))) throw new Error('The local-only trusted-source execution design entered the public build. Do not publish this output.');
      if (text.includes('local-v5-transaction-model-1') || text.includes('local_v5_tx')) throw new Error('The isolated transactional/crash test model entered the public build. Do not publish this output.');
      if (['local-verified-private-source-adapter-1','local-server-seal-keyring-1','readiness_budget'].some(marker=>text.includes(marker))) throw new Error('The local release-readiness prototypes entered the public build. Do not publish this output.');
      if (['private-pdf-table-prose-boundary-2','private-document-column-capture-2','private-captured-table-arithmetic-2'].some(marker=>text.includes(marker))) throw new Error('The local PDF table/prose boundary trial entered the public build. Do not publish this output.');
      if (['local-protected-pdf-boundary-execution-1','local-sealed-pdf-boundary-source-1','local-pdf-boundary-response-1','synthetic-local-pdf-boundary-v2-ledger-1'].some(marker=>text.includes(marker))) throw new Error('The local protected PDF execution trial entered the public build. Do not publish this output.');
      if (['local-pdf-narrative-objectives-1','local-sealed-pdf-narrative-source-1','local-pdf-narrative-link-review-1'].some(marker=>text.includes(marker))) throw new Error('The local PDF narrative/objective diagnostic entered the public build. Do not publish this output.');
      if (['local-protected-pdf-diagnostics-1','local-protected-pdf-diagnostic-record-1','local-verified-private-pdf-adapter-1','local-whole-pdf-review-gate-1','local-academic-and-anchor-review-gate-1','local-phase6-operational-gates-1'].some(marker=>text.includes(marker))) throw new Error('The private Phase 6 diagnostics or release gates entered the public build. Do not publish this output.');
      if (text.includes('local-academic-partial-review-2')) throw new Error('The private human follow-up intake entered the public build. Do not publish this output.');
      if (['local-reviewer-allocation-preview-2','local-reviewed-allocation-scorer-2'].some(marker=>text.includes(marker))) throw new Error('The draft local scoring allocations entered the public build. Do not publish this output.');
      if (['local-readable-reference-format-3','local-readable-reference-format-scorer-3'].some(marker=>text.includes(marker))) throw new Error('The private readable-reference formatting trial entered the public build. Do not publish this output.');
      if (['local-trusted-formatting-v3-execution-1','local-sealed-formatting-v3-text-source-1','local-sealed-formatting-v3-record-1','local-bound-formatting-v3-response-1'].some(marker=>text.includes(marker))) throw new Error('The private trusted-source formatting execution entered the public build. Do not publish this output.');
      if (['local-formatting-pdf-docx-capture-1','local-sealed-formatting-document-source-1','local-formatting-document-authority-1','local-formatting-document-execution-1','local-formatting-document-record-1','local-formatting-document-response-1'].some(marker=>text.includes(marker))) throw new Error('The private PDF/DOCX formatting adapters entered the public build. Do not publish this output.');
      if (['local-formatting-pdf-docx-layout-capture-2','local-sealed-formatting-layout-source-2','local-formatting-layout-authority-2','local-formatting-layout-execution-2','local-formatting-layout-record-2','local-formatting-layout-response-2'].some(marker=>text.includes(marker))) throw new Error('The private formatting layout V2 trial entered the public build. Do not publish this output.');
      if (text.includes('local-readonly-citation-identity-1')) throw new Error('The private citation identity diagnostic entered the public build. Do not publish this output.');
      if (['local-citation-pattern-policy-2','local-citation-pattern-request-2','local-citation-pattern-native-capture-2','local-sealed-citation-pattern-source-2','local-citation-pattern-authority-2','local-readonly-citation-pattern-review-2'].some(marker=>text.includes(marker))) throw new Error('The private multi-author/year-label citation trial entered the public build. Do not publish this output.');
      if (['local-citation-occurrence-policy-3','local-citation-occurrence-request-3','local-citation-occurrence-native-capture-3','local-sealed-citation-occurrence-source-3','local-citation-occurrence-authority-3','local-readonly-citation-occurrence-review-3'].some(marker=>text.includes(marker))) throw new Error('The private group/repeated-citation trial entered the public build. Do not publish this output.');
      if (['local-citation-disambiguation-policy-4','local-citation-disambiguation-request-4','local-citation-disambiguation-native-capture-4','local-sealed-citation-disambiguation-source-4','local-citation-disambiguation-authority-4','local-readonly-citation-disambiguation-review-4'].some(marker=>text.includes(marker))) throw new Error('The private initials/expanded-author trial entered the public build. Do not publish this output.');
      if (['local-citation-year-context-policy-5','local-citation-year-context-request-5','local-citation-year-context-native-capture-5','local-sealed-citation-year-context-source-5','local-citation-year-context-authority-5','local-readonly-citation-year-context-review-5'].some(marker=>text.includes(marker))) throw new Error('The private contextual-year trial entered the public build. Do not publish this output.');
      if (['synthetic-citation-discovery-v1','local-phase6-anchor-coverage-1','local-phase6-operational-gates-1','phase6-gate-evidence-1','phase6-operation-approval-1','phase6-closed-recovery-plan-1','local-phase6-atomic-execution-1','phase6_atomic.gate'].some(marker=>text.includes(marker))) throw new Error('A private Phase 6 batch entered the public build. Do not publish this output.');
      if (['local-remaining-scoring-rule-drafts-1','local-remaining-scoring-review-packet-1'].some(marker=>text.includes(marker))) throw new Error('Unapproved scoring-rule drafts entered the public build. Do not publish this output.');
      if (['private-document-column-capture-1', 'private-captured-table-arithmetic-1', 'private-arithmetic-marking-1', 'weighted-evidence-credit-v3-table-arithmetic', 'research-table-arithmetic-1'].some(marker => text.includes(marker))) throw new Error('The private table-arithmetic marking trial entered the public build. Do not publish this output.');
      if (['private-table-bound-marking-1','weighted-evidence-credit-v4-native-tables','private-table-marking-execution-1','research-table-marking-pilot'].some(marker=>text.includes(marker))) throw new Error('The private protected native-table marking service entered the public build. Do not publish this output.');
      if (['private-table-bound-marking-2','private-table-marking-response-2','private-table-marking-prompt-2','private-table-response-refusal-2'].some(marker=>text.includes(marker))) throw new Error('The local-only v2 table response contract entered the public build. Do not publish this output.');
      if (['private-table-marking-execution-2','private-table-marking-record-2','research-table-response-v2-pilot','research_table_response_v2_gate','research_table_response_v2_private'].some(marker=>text.includes(marker))) throw new Error('The private v2 execution and recovery service entered the public build. Do not publish this output.');
      if (['private-table-bound-marking-3','private-table-marking-response-3','private-table-marking-prompt-3','weighted-evidence-credit-v5-nonoverlap','uhpab-calibration-anchors-v2-nonoverlap','table-deduction-ownership-1'].some(marker=>text.includes(marker))) throw new Error('The local-only non-overlapping deduction trial entered the public build. Do not publish this output.');
      if (['private-table-marking-execution-3','private-table-marking-record-3','private-table-response-refusal-3','research-table-response-v3-pilot','research_table_response_v3_gate','research_table_response_v3_private'].some(marker=>text.includes(marker))) throw new Error('The private v3 execution and recovery service entered the public build. Do not publish this output.');
      if (['private-table-bound-marking-4','private-table-marking-response-4','private-table-marking-prompt-4','source-percentage-references-1'].some(marker=>text.includes(marker))) throw new Error('The local reference-based evidence format entered the public build. Do not publish this output.');
      if (['private-table-marking-execution-4','private-table-marking-record-4','private-table-response-refusal-4','research-table-response-v4-pilot','research_table_response_v4_gate','research_table_response_v4_private'].some(marker=>text.includes(marker))) throw new Error('The private v4 execution and recovery service entered the public build. Do not publish this output.');
      if (text.includes('Private authentication validation')) throw new Error('The private authentication test entered the public build. Do not publish this output.');
      if (text.includes('Synthetic archive load failure') || text.includes('Add synthetic record examples')) throw new Error('The private record-list trial entered the public build. Do not publish this output.');
      if (text.includes('Synthetic UI Training School')) throw new Error('The private school UI fixture entered the public build. Do not publish this output.');
      if (text.includes('Private project revision trial') || text.includes('uhpab-project-revision-trial')) throw new Error('The private project revision archive entered the public build. Do not publish this output.');
      if (text.includes('Private section connection trial') || text.includes('/project-section-trial')) throw new Error('The private section handoff entered the public build. Do not publish this output.');
      if (text.includes('uhpab-section-review-trial') || text.includes('local-section-wording-1')) throw new Error('The private section review entered the public build. Do not publish this output.');
      if (text.includes('development-project-review-history')) throw new Error('The development overview history entered the public build. Do not publish this output.');
      if (text.includes('development-project-section-correction')) throw new Error('The development correction workspace entered the public build. Do not publish this output.');
      if (text.includes('development-project-study-journey')) throw new Error('The development study journey entered the public build. Do not publish this output.');
      if (text.includes('development-project-objective-findings')) throw new Error('The development findings workspace entered the public build. Do not publish this output.');
      if (text.includes('development-project-report-wording')) throw new Error('The development report wording workspace entered the public build. Do not publish this output.');
      if (text.includes('development-whole-project-review') || text.includes('uhpab-whole-project-review-trial')) throw new Error('The private whole-project review entered the public build. Do not publish this output.');
      if (text.includes('development-saved-writing-tool') || text.includes('saved-writing-tool-1')) throw new Error('The private saved-section writing tool entered the public build. Do not publish this output.');
      if (text.includes('development-saved-source-use') || text.includes('uhpab-saved-source-use-trial')) throw new Error('The private saved-source check entered the public build. Do not publish this output.');
      if (text.includes('research_working_archive')) throw new Error('The dormant cloud review adapter entered the public build. Do not publish this output.');
      if (text.includes('private-appendix-transfer-plan-1')) throw new Error('The private appendix transfer preparer entered the public build. Do not publish this output.');
      if (text.includes('private-appendix-sync-client-1')) throw new Error('The private attachment-sync prototype entered the public build. Do not publish this output.');
      if (text.includes('private-appendix-http-1')) throw new Error('The private attachment HTTP prototype entered the public build. Do not publish this output.');
      if (text.includes('private-appendix-resume-1') || text.includes('uhpab-private-appendix-resume')) throw new Error('The private resumable upload prototype entered the public build. Do not publish this output.');
      if (text.includes('X-Private-Raster-Probe')) throw new Error('The private worker raster probe entered the public build. Do not publish this output.');
      if (text.includes('private-attachment-cloud-pilot-1') || text.includes('research_attachment_pilot') || text.includes('research_attachment_verified_pilot') || text.includes('uhpab-attachment-pilot')) throw new Error('The private attachment-cloud pilot entered the public build. Do not publish this output.');
      if (text.includes('__private-attachment-verify') || text.includes('X-Private-Host-Probe')) throw new Error('The private attachment verification host entered the public build. Do not publish this output.');
      if (text.includes('__ATTACHMENT_LIVE_CONFIG__') || text.includes('Private Attachment Cloud Pilot') || text.includes('research_attachment_verifier_gate')) throw new Error('The private deployed attachment trial entered the public build. Do not publish this output.');
      if (text.includes('blocknote-0.57-private-section-') || text.includes('Isolated BlockNote safeguard check')) throw new Error('The private BlockNote section adapter entered the public build. Do not publish this output.');
      if (text.includes('private-cloud-history-session-1') || text.includes('private-cloud-history-preview') || text.includes('__private-cloud-history')) throw new Error('The private cloud-history trial entered the public build. Do not publish this output.');
      if (text.includes('private-cloud-history-live-pilot-1')) throw new Error('The isolated live-history pilot entered the public build. Do not publish this output.');
      if (privateValues.some(value => text.includes(value))) throw new Error('A local AI credential entered the public build. Do not publish this output.');
      if (['uhpab-foundation-private-pilot-v1','foundation-blocknote-0.57-v1', 'synthetic-appendix-owner','uhpab-private-appendix-check-v1','Private extraction validation','Private navigation validation','synthetic-navigation-user','Private defence export validation','synthetic-defence-export','Private shell preview','synthetic-shell-user','Private controls preview','Synthetic history write failure','Synthetic project save failure','Synthetic storage check failure','Synthetic backup failure'].some(marker=>text.includes(marker))) throw new Error('The private access-test workspace entered the public build. Do not publish this output.');
    }
  }
}
await inspect(outputDirectory);
if (!feedbackReleaseFound) throw new Error('No Supabase-compatible tester feedback release in the build.');
if (reviewIncluded !== auditPreview) throw new Error('Phase 40 review page does not match the selected build.');
console.log(`${privateProposalPreview ? 'Private preview' : 'Public build'} verified: local AI keys excluded; demo login and browser OpenAI disabled.`);


