# Phase 40.1 | Academic drafting reliability

See [Phase 40 baseline](phase-40-academic-audit.md). The release improves drafting and review. It does not certify a study or authorise unsupervised submission.

## Repeat run

The signed-in test account used the protected student writing service. The final set contained 31 DeepSeek responses, including repairs and revisions. This is not a count of all attempts or a billing estimate. The instrumented run reused intact responses during iteration, including offline replay through the final validators and exporters. No manual rewriting of generated academic prose, fabricated approvals, or new student records was needed. This was not a fresh one-click walkthrough of the production UI.

Inputs included the same titles, two objectives and questions per topic, planning notes, published-source metadata and 30 simulated records per topic. A1 had one missing answer. The automation selected comparisons, supplied test-only notices, used the app's report wording revisions and produced unsigned review copies. The normal interface still requires the student to choose source comparisons, review changes and approve additional requests.

| Topic | A1 / B1 affirmative | Matched references | Literature words | Withheld paragraphs | Proposal Word / PDF pages | Report Word / PDF pages |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Hand hygiene | 17/29 (58.6%), 9/30 (30%) | 23 | 1,929 | 3 | 39 / 36 | 48 / 45 |
| Antenatal care | 12/29 (41.4%), 15/30 (50%) | 25 | 2,051 | 0 | 38 / 36 | 47 / 45 |
| Cervical screening | 20/29 (69%), 8/30 (26.7%) | 24 | 2,180 | 1 | 40 / 38 | 50 / 48 |

All three reports assembled, compared with zero at baseline. No detected author-year citation lacked a bibliography entry. This tests matching, not full-text support for every claim. Four literature paragraphs failed evidence checks and were excluded, not silently approved. Recheck synthesis after exclusions. The training preview identifies table-derived summaries, including a wrong selected answer in the screening discussion and short conclusions. Actual collected-data conflicts require correction rather than substitution.

## Checks and limits

- Run node scripts/check-phase40.mjs (16/16), npm run test:students and npm run test:workflow. The automated suite uses fixtures, not the paid service.
- Word opened and rendered all six DOCX files read-only. The six native PDFs and six Word renderings had no blank pages or out-of-page words in automated checks. Visually sampled title, chapters, tables, references and appendices. Pagination differs between renderers. These checks cannot certify every line, source or hyperlink.
- The report checks still raise 5, 4 and 5 possible planning-language warnings respectively, plus missing genuine similarity evidence for each report. Do not convert proposed research into claims of completed fieldwork. Check the study-specific terms, instruments, budget, timetable, permissions and other administrative materials before real use.
- Before pilot: separately review claim support, the problem statements, local applicability, instrument validity and omitted content. Then repeat as a novice student on phone and desktop. No database schema or provider configuration changes in this release.

The final read also found staff described in terms of repeat visits and a transport-barriers objective paired with a cost-only item. The consistency review now directs the author to inspect these two cases rather than automatically changing a study population or objective. Review copies retain prompts for missing abbreviations, operational definitions, visual material, proposal costs and schedules, and genuine similarity evidence.
