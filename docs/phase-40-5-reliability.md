# Phase 40.5: evidence and student practice

## Student route

Sign in as a student and choose My research work > Guided practice. Pick a topic and review its objectives, questions and simulated denominators. No request to a writing provider is made on opening the page. The optional exercise uses the existing daily writing allowance and managed provider. Choose a ceiling of 8 or 12 requests per topic. Corrections count towards the ceiling. Stop prevents the next dispatch, not a request already sent. Resume reuses responses for identical prompts while the page remains open. Download any review copies before navigating away.

The practice route uses the proposal batch, evidence, analysis, report and export modules. It is not a test of account creation, manual data entry, saving a student project or collecting field data. The three study plans, instrument questions, consent examples, dates, simulated rows and illustrative costs are teaching inputs. Europe PMC supplies public records for the reading lists. The app checks identifiers and citations, assembles the tables, and calculates the results. The writing provider drafts academic text, not participant responses, signatures or approvals. Unavailable evidence can prevent completion; unsuccessful requests can consume allowance. The PDF uses the selected font or bundled Tinos; the Word file specifies Times New Roman.

## Checks in ordinary projects

- Check respondent questions separately from scoring keys. Flag repeated current age, repeated prompts and missing choices for human review without rewriting saved answers.
- Allocate narrower literature matches before general papers. Ask for synthesis within each objective and flag missing comparison, method or local gap in a preview. This is a wording check, not verification against full text.
- Distinguish first-visit timing from visit totals, transport costs from wealth, pre-contact hand hygiene from general compliance, and screening before symptoms from general awareness. Show limitations in comparison selection and pass them to the writing provider.
- Keep short questionnaire sections together when space permits, separate the analyst key, and list absent review attachments at the end. A review copy never verifies similarity or approval.

## Release checks

Run node scripts/check-phase40.mjs, npm run test:students, npm run test:workflow and npm run build. The offline suites do not prove live provider performance. For each live exercise, record available publications, provider, attempts, outstanding review points and the Word and PDF results. Each exercise has 30 simulated rows; verify A1 has one blank and B1 has none. No database migration or new provider secret is required.

## Live student review, 22 December 2026

Version 40.5, commit 3f4913a, on the production student interface. The project list needed one reload during deployment. No manual edits, extra runner or changes to saved student projects. Each topic used seven DeepSeek requests including corrections (21 total, from 24 available). The student selected each topic and downloaded both formats. These are three-question teaching examples, not validated field instruments.

| Topic | Eligible / matched | Review flags (proposal / report) | A1 / B1 yes | Proposal pages (Word / PDF) | Report pages (Word / PDF) |
|---|---:|---:|---|---|---|
| Hand hygiene | 22 / 22 | 7 / 9 | 17 of 29 / 9 of 30 | 36 / 35 | 43 / 43 |
| Antenatal care | 23 / 22 | 5 / 11 | 12 of 29 / 15 of 30 | 37 / 36 | 44 / 43 |
| Cervical screening | 26 / 25 | 5 / 10 | 20 of 29 / 8 of 30 | 37 / 36 | 44 / 43 |

All six Word documents were rendered with Microsoft Word. The six Word renders and six direct PDFs had no blank pages, out-of-page words, broken internal page targets or double-bracket prompts in the automated checks. Sampled results, questionnaire, budget and schedule pages visually. Not an audit of every sentence, table or external link. Review copies list absent maps and pictures and do not verify similarity.

## What still needs review

The linked author and year are not proof that every interpretation follows from the original article. Background paragraphs and figures were withheld. The hand hygiene and antenatal problem statements were short (about 112 and 99 words); cervical screening study design was long (85 words). Check the local gap, subgroup, direction and denominator against each original study. General awareness is not evidence of knowledge about asymptomatic screening. The screening discussion incorrectly implied a time or site restriction on an ever-screened item. Recommendations must not drive actual clinical decisions based on simulated data.

Version 40.5.1 addresses these findings with prompts, a lifetime-history check, length guidance, a training-only recommendation boundary and prioritisation of evidence corrections. The downloaded files above predate that follow-up. Its offline checks are separate from a future full paid retest.
