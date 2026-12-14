# Phase 22 | Questionnaire and analysis

Release: uhpab-2026.12.14-phase22. Builds on Phase 21. No database migration.

1. Draft questionnaire items from objectives. Review wording and response options before use.
2. Expand a select-many item into individual Yes/No columns. Use 1 for Yes, 2 for No; blank is not No.
3. Route a follow-up using one earlier unconditional question. Leave skipped cells blank. Correct conflicting entries before analysis.
4. Set explicit points in answer order for each scored item, including reverse scoring. Check the codebook; scoring keys are not printed on participant forms.
5. Convert a proposal into a separate report. In Chapter Four > Objective findings > Analyse responses, check the response batch and open Statistical analysis before applying the batch.
6. Use complete responses for multiple selections and separate domain sums. Percentages for multiple selections can exceed 100%. No automatic diagnostic thresholds.
7. Inspect cross-tabulations and margins. Only request inference for independent, unweighted, non-clustered observations. Pearson chi-square requires expected counts of at least five throughout. Sparse 2 by 2 tables use a two-sided Fisher test. No test for empty margins or larger sparse tables.
8. Review before adding narrative to findings. Save the report. Summary CSV and SVG are separate downloads; adding narrative does not embed the SVG. Recheck after changes. Word uses Times New Roman; Tinos is an explicit portable PDF option.

## Data and regression checks

Project data uses existing project JSON. Do not paste names or identifying records. The response sheet is temporary; retain an authorised source copy separately. Displayed summaries do not need respondent IDs.

Run npm run test:workflow, npm run test:students, npm run test:print and npm run typecheck, then the public build. Synthetic fixtures include a routed five-record proposal-to-report conversion, participant key exclusion, Word and PDF output and a separate report defence. Browser smoke checks used desktop and 360 px widths. These checks do not certify the instrument or a student's choice of statistical test.
