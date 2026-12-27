# Phase 41 | Ordinary student workflow

27 December 2026. Partial student journey, not academic sign-off. Only the dedicated test
account was used. No database migration, new provider call or change to existing reviews.

## Completed

- Registration form and field requirements inspected at 320 and 1280 px without
  registering another identity. New project created through the normal production dashboard.
- Reproduced rejection of a paired hand hygiene and water access topic. Confirmed two
  objectives and seven fields, saved in Study tools, then checked both matching questions.
  All three practice topic formats also have automated tests in the ordinary profile.
- Corrected the two generic survey suggestions manually in the live draft before the
  starter fix shipped. Tested revised starters through conversion and analysis locally.
- Separate report, 30 simulated rows, two objective links. Checked 17/30 and 9/30,
  no missing values, two tables and two bar charts after saving and reloading.
- Wrote the findings and all five Chapter Five sections as an exercise. Checked
  Word document contents, the 22-page review PDF including pages 17-19, and the
  10-slide report defence package. Downloaded the PDF with Tinos at 360 px.
- A tab open across deployment failed to load the old defence module. A refresh
  recovered the saved work and enabled download. Do not auto-refresh unsaved forms.

## Still needed before pilot sign-off

- Fresh signup and verification email with a dedicated unused address.
- The first walkthrough used an incomplete proposal. See 41.2 below for the
  follow-up. Do not submit the exercise as actual field research.
- Check the new starter wording on a fresh live questionnaire, saved profile wording,
  and stale-tab guidance after another deployment. Inspect native Word pagination,
  presenter layout and real phone behaviour. Supervisor review is still required.

## Repeatable checks

Run node scripts/check-phase40.mjs, node scripts/test-study-tools.mjs,
node scripts/test-research-formulation.mjs, npm run test:students,
npm run test:workflow and node scripts/build-public.mjs. Use simulated data only.

## Phase 41.2 | Revising a saved manuscript

The live student-test exercise used the existing paired proposal and report.
DeepSeek supplied section previews, the two literature themes, report material
and wording suggestions. The student workflow included manual decisions,
definitions, planned costs, a five-month schedule, and edits to the model text.
This was not an unattended generation or a supervisor assessment.

- In Roadmap, open a written section. Edit section supports direct changes.
  Revise passage offers a sentence, goal and optional supervisor wording note.
  Keep original discards the proposal; Accept into editor requires a separate
  save. Preview previous version opens the last saved wording for comparison.
  Verified rejection, acceptance, explicit save, reload and cancellation of a
  previous-version preview. Tested the correction form at 360 px and desktop.
- The linked report preview added 30 blanks without replacing the 11 sections
  already written. Copying a newly supplied questionnaire required rechecking
  the original anonymous exercise file. The application must not reuse stale
  analysis just because the two questions look similar.
- Confirmed two objectives and two questions; 30 valid simulated records per
  measure, no missing answers. Yes: 17/30 (56.7%) and 9/30 (30%). Two result
  tables and two bar graphs. No respondent profile or field activity inferred.
- Report conversion described the plan conditionally. Added six preliminary
  drafts, expanded the discussion and conclusions, and separated the actions.
  Checked proposal and report review copies in Word format and PDF. The PDF
  used Tinos. Section counts (36/42 and 47/52) include neither a certification
  of source accuracy nor academic approval. Generated lists, unsigned documents,
  unavailable maps, pictures and the genuine external similarity attachment
  must not be treated as verified student submissions.
- No change to database structure, access rules, provider secrets or quotas.
  Manual feedback is not a live supervisor inbox. The one-step earlier wording
  is not an unlimited revision archive.
