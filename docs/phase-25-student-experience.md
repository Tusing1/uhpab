# Phase 25 | Student experience

Release uhpab-2026.12.14-phase25. No database or permission changes.

- Registration: a signed-in student with an existing topic goes to title confirmation. The topic-generator, email confirmation and undecided paths remain distinct.
- Dashboard: new students see the research sequence. An active project has a direct Prepare for submission link.
- Navigation: proposal and report Defence links use the corresponding project type. The project overview no longer repeats Write or displays an empty action menu when deletion is disabled.
- Editor: searchable roadmap, compact study tools and profile, clearer preparation prompts, a single writing-assistance selector and live word count. The project save notice expires sooner; the persistent status remains.
- Performance: defer loading study tools until first use, reuse saved chapter word counts, project snapshots and citation scans, and restrict manuscript-artifact inspection to the relevant views.
- Local walkthrough: isolated Chrome and fictional student, external calls blocked. Verified title prefill, project creation, study tools, sample-size search, focus mode, save and reopen, writing selection, submission shortcut, proposal conversion and automatic report selection on Defence at 320 and 1280 pixels. A 390 px run also covered the main path. This did not send email, generate paid AI text or submit anything to a school.
- Regression: npm run test:students, test:workflow, test:print, typecheck and the public build. File-based tests use separate synthetic projects for statistical analysis, Word/PDF and editable slides. Phone-sized Chrome checks do not replace testing on physical devices.
