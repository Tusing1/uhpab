# UHPAB | Phase 13 research quality and student review

Checkpoint: 14 December 2026 | Released baseline: 38647c8 | Previous: 7571999 (Phase 12)

## Release 13.8 | 13.5 to 13.8 combined | 14 December 2026

All eight implementation steps delivered in the release series. Earlier notes below are historical; unchecked acceptance items are follow-up checks, not a claim of independent validation. No schema or provider changes.

- 13.5: Methods and sample handles census and qualitative guidance separately; optional nonresponse arithmetic estimates invitations, not actual enrolment. Synthetic 385 completed responses at 10% nonresponse gives 428 invitations.
- 13.6: Chapter 4 registered results contribute percentages only for the linked objective. Chapter 5 own-study discussion and conclusions receive comparison prompts, not marks. Matching numbers alone do not demonstrate agreement. Check objective assignments after reordering.
- 13.7: Register review flags duplicate caption numbers, stale totals/percentages, unsupported chart sizes and image-name reminders. Replaced 4.X template heading. Synthetic DOCX to PDF checks: proposal 14 pages, report 20; annotations present, private note marker absent, report-only finding excluded from proposal. These draft fixtures are not complete submissions.
- 13.8: Editor > Roadmap > Research review > Review area > Submission checklist. Local desktop and 375px browser checks: checklist downloaded, Enter opened Study design, saved and reloaded synthetic paragraph, reopened Draft with save bar visible even after using Study tools. Physical Android/iPhone, full visual Word/PDF comparison with populated appendices and independent claim review remain manual follow-up.

## Start here

Use the recovered uhpab-github project, local branch phase-13-research-quality. Do not merge the older D: workspace. The eight labels below reconstruct the seven review categories in src/lib/researchQuality.ts plus their student workflow in src/components/projects/ResearchReview.tsx. The original planning chat and exact numbering were not recovered. These are not eight separate deployments.

**Status:** All eight areas have implementation in the released build. The open items are proposed acceptance checks, not evidence of broken features or promises recovered from the chat. Start with one synthetic proposal and its report, on desktop and a narrow phone screen. Record findings before adding features. Never use real patient details.

## 13.1 Topic and feasibility

Built: recognises supported title patterns for focus, population and site. Prompts for study period, eligibility, sampling and ethics. Links back to title editing.
- [ ] Check a straightforward title and an unconventional qualitative title. Confirm unclear wording prompts review rather than declaring a valid study wrong. Verify the title change survives reload.

## 13.2 Objectives and questions

Built: compares aim with title, detects missing, repeated or mismatched objectives/questions and surfaces links to measures and analysis.
- [ ] Try three objectives with four questions, then reorder and correct them. Confirm each issue opens the right section and clears after saving. Test synonyms; wording overlap is not proof of alignment.

## 13.3 Literature and gaps

Built: ties literature wording, study notes, comparisons and research gaps to objectives. Flags notes tied to previous objectives without rewriting the manuscript.
- [x] Local tests: renamed objective, merge preserving findings and locations, independent chapter wording and note status, and private-note exclusion from DOCX. Component rendering checked with renamed, removed and repeated objectives.
- [ ] Live student follow-up: confirm a move, save, reload on a phone and verify the combined notes.

## 13.4 Sources and citations

Built: compares DOI metadata with Crossref, rejects weak matches, flags conflicting details and bibliography issues, and guards generated additions against unknown sources. Lookup uses public identifiers, not the manuscript.
- [x] Tested public DOI 10.1038/nature12373 against Crossref, plus synthetic conflicting metadata, unavailable provider, repeated identifiers, distinct year suffixes and unchanged entries.
- [ ] Human check: compare a specific claim with the original full text. Metadata alone cannot verify support.

## 13.5 Methods and sample

Built: checks design and sample rationale, links instruments and analysis to objectives, and offers a single-proportion arithmetic check with rounding. Qualitative studies do not require that formula.
- [x] Check a census, qualitative recruitment and an adjusted sample. Ensure the base value is not mistaken for a compulsory final sample or a power calculation.

## 13.6 Across chapters

Built: flags population/site inconsistencies, explicit participant-count differences, causal wording with cross-sectional designs and report conclusions with unsupported figures.
- [ ] Compare planned invitations with actual respondents, then introduce a real count error. Trace one percentage from a results table through discussion and conclusion. Confirm proposals are not asked for report findings.

## 13.7 Document format and exports

Built: directs students to manuscript corrections and placeholders. Word export checks reference scope, styling and private notes. Phase 13 includes PDF and DOCX safeguards.
- [ ] Export the same proposal and report in both formats. Inspect contents destinations, flowing paragraphs, citations, bibliography links, tables, appendix images, Gantt shading, last page and absence of private notes. Check Word fallback when PDF fonts are unavailable.

## 13.8 Guided review and student handoff

Built: Research review in editor and project view, first three priorities, filters, direct correction links and save-first guidance for pending changes.
- [ ] On desktop and phone, open a finding, correct it, save, return, refresh and export. Confirm keyboard navigation, no clipped actions, no lost draft and useful feedback when there are no detected issues. This is guidance, not a final grade.

## Verification and publication

- GitHub Tusing1/uhpab: production codex/production-launch-clean and backup/phase-13 both verified at 38647c8f2d166b1c11a4c94e14b8ec2d84b9f143. backup/phase-12 verified at 75719993f4fe6a5cf37eb90d6a6dacb777962f05.
- Cloudflare Pages uhpab-study: https://uhpab-study.pages.dev served uhpab-2026.12.14-phase13, index-D-iFhtQf.js, stylesheet and ProjectEdit-DGZpbEsO.js with the Crossref control. This checks public assets, not signed-in interactions.
- Reran node scripts/test-student-phase13.mjs: 17/17 passed. Existing pdf13.log records five PDF groups passing. Existing build13.log records public build success and a large-bundle warning. Check startup on slower phones.
- No Supabase changes in the Phase 12 to 13 diff. Keep database work separate. No deployment or Supabase operation performed to reconstruct this tracker.
- For each agreed release: check current remote and local history first; run npm run typecheck, npm run test:students and npm run build after checking package scripts. Review changes, back up the release on GitHub, fast-forward the production branch without forcing, then verify Cloudflare automatic deployment, live release label, key feature and signed-in student journey. Stop on unexpected remote changes. Do not reuse the Phase 13 publisher for future commits: it pins specific hashes.
- Record next release here: date | phase | GitHub commit and backup | Cloudflare build and URL | tests | remaining issues | next action. This tracker is local until included in a GitHub update.

## Acceptance pass | 14 December 2026 | local follow-up to 38647c8

- Live: 360 x 800 project list and creation controls fit. Session belonged to the owner, not student-test. No live saves, deployment, provider calls or database changes.
- Local demo: created separate fictional proposal and report. Followed Research review to purpose, saved, reloaded and confirmed the objective prompts dropped from two to one. Saved and reloaded Chapter 4 findings. No horizontal page overflow at checked 360 px steps. Word download links worked at phone width; both PDFs downloaded at desktop width with local Times New Roman files.
- Inspected downloaded DOCX XML and extracted PDF text: purpose preserved; 15 of 24 (62.5%) and the causal limitation preserved in both report files. Browser drafts are incomplete layout checks (15/20 PDF pages), not finished studies. Separate tmp/phase13-pdf.mjs synthetic full-section fixtures passed five groups including page bounds, contents, long tables and appendix handling (19/25 PDF pages). The temporary fixture runner is not a tracked release test.
- Fixed a false warning for explicit limits on causation while retaining a warning for a separate causal claim. Added tests for three objectives with four questions and simulated Crossref 503 without retry. Student suite including 20 Phase 13 cases and typecheck passed. No real source provider request.
- Development-only: first PDF export caused Vite to reload on discovery of pdfmake. Pre-optimised that dependency in vite.config.ts. Forced a cold restart and confirmed Download ready on the first attempt without a reload.
- Performance: local production-mode profile with dummy configuration, no deployment: entry approximately 819 kB (245 kB gzip). Largest pre-minification contributors: Supabase client, Zod and Radix. This is a JavaScript bundle warning, not a report upload limit. Measure real slow-phone startup before changing shared loading.
- Remaining: dedicated student-test live session for full proposal through report, not two partial drafts; native Word visual pagination, device PDF font availability and real phone performance; broader wording and source tests above. Public build keeps the guided study journey flag off. Do not assume a live automatic proposal-to-report transition.

## Local follow-up: startup and font access

- Deferred project context to workspace routes. Synthetic production-style build entry 704.15 kB / 212.18 kB gzip versus about 819 / 245 previously. Not a real phone timing; large chunk warnings remain. Student tests, typecheck and local build passed.
- Where installed font access is absent, Word fallback appears before manual font files. Dialog scrolls on short screens. Still needs device testing.
- Native Word proposal spot check: purpose and subsequent sections flow on the same page, footer clear. Report visual check and live student-test walkthrough outstanding. No release or database changes.

## Live student-test walkthrough and Word report check

- Verified test identity, opened existing Nebbi proposal, prepared Word export and followed the population finding to 3.3. No direct proposal-to-report action on live overview/editor. Opened separate fictional Kito RC6 report; conversion remains untested and unavailable in this build.
- Downloaded report DOCX and reviewed all 20 pages at 30% in Word Protected View for pagination. Contents continues onto a short second page; methodology flows and last appendix is populated. Draft placeholders remain. Not a detailed proofreading or populated-table check.
- Live Chapter Four preview: 15 and 9 gave 62.5% and 37.5%; empty rows incorrectly reported a majority. No manuscript changes saved. Local interpretation fix exercised with zero, tie, 40% plurality and 62.5% majority. Not deployed.

## Phase 13.1 | Separate report from saved proposal | 14 December 2026

Release candidate: project overview > Start report > Create report. Snapshot of chapters 1-3, shared appendix sections, references and sources; no generated results or later synchronisation. Owner and saved version checked. Stable report UUID, insert only, origin in chapters._reportOrigin. No database migration. Legacy private study journey remains disabled.

Student suite, typecheck and synthetic production build passed. Local browser: cancelled first, confirmed second, reloaded and switched four times after correcting duplicate component keys. Same report, one return link. Includes acceptance corrections above. Verify live build label uhpab-2026.12.14-phase13.1 and cloud insert after publishing.

## December 14 release follow-up

- 13.1 (363b4c4): linked proposal and report, checked both directions and Word download with the synthetic student account.
- 13.2: Chapter 4 accepts pasted category counts for mutually exclusive groups. Table, pie, bar and combined outputs use the same counts. Review planned wording against actual methods before submission. Word tables are editable; charts are embedded images generated from saved rows at export. No database migration.
- Regression case: save 15/9 attendance and 14/10 shifts, reload, export both formats, check total 24, 62.5% attendance and each figure's caption on its own graph page.

## Phase 13.3 | Literature and gaps | 14 December 2026

Chapter 2 > Compare studies by objective: inspect note status, select an earlier objective, preview the target and combined finding count, confirm or cancel, then Save project. Repeated targets need distinct wording before moving notes. No automatic reassignment. New reports now copy the proposal's literature notes alongside its sources; existing reports do not synchronise. No schema changes. Next: 13.4 Sources and citations.

## Phase 13.4 | Source verification and citation intelligence | 14 December 2026

Project sources > References manager: filter entries needing attention or without detected citations. Open cited sections and missing-reference locations. Repeated author-year keys are possible matches only; resolve ambiguity before using the entry's Cite button. Standard APA personal bylines support two authors and et al. Crossref comparisons check title boundaries. All new checks run in the editor; no migration or paid service. Next: 13.5 Methods and sample.

## Older resources: reference only

Keep the reviewed UHPAB scoring decisions and deferrals, writing-length guidance, synthetic proposals and export proofs as comparison material. Selectively port relevant tests for questionnaire quality, Word/PDF layout, originality annotations and saved-review preservation only after checking compatibility. Review earlier database safeguards separately if a future phase requires them; do not apply them now. Do not import old UI, navigation, pilots, rollout settings or roadmap.
