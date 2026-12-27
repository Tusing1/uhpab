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
- Finish evidence, references, Chapters One to Three and appendices in an ordinary
  project before testing full automatic drafting. This walkthrough used a deliberately
  incomplete proposal. Do not submit the exercise as actual field research.
- Check the new starter wording on a fresh live questionnaire, saved profile wording,
  and stale-tab guidance after another deployment. Inspect native Word pagination,
  presenter layout and real phone behaviour. Supervisor review is still required.

## Repeatable checks

Run node scripts/check-phase40.mjs, node scripts/test-study-tools.mjs,
node scripts/test-research-formulation.mjs, npm run test:students,
npm run test:workflow and node scripts/build-public.mjs. Use simulated data only.
