# Phase 34: Chapters Four and Five

18 December 2026. Review of the report rules, full draft and Word export code, not a rendered manuscript or certification.

**Authority.** Read the [UHPAB Academic Research Guidelines for Health TVET Provider Institutions](../public/uhpab-research-guidelines.pdf#page=60), first edition, August 2025, UHPAB RESEARCH GUIDELINES/25/001. Printed pp. 46-51 correspond to PDF pages 60-65. The Ministry's [2026 UHPAB Rules, rule 50(5), p. 1351](https://www.education.go.ug/wp-content/uploads/2026/12/The-Technical-and-Vocational-Education-and-Training-Uganda-Health-Professions-Assessment-Board-Rules-2026.pdf#page=49) defer to Board guidelines without naming an edition. No newer official chapter text was verified. Confirm any later institutional circular before release.

## What the guide requires

- **Four: Findings of the study** (9.4.4, pp. 46-49). 4.0 gives sample size and presentation methods. 4.1 combines recorded demographics in one table (characteristic, category, frequency, percentage). Omit redundant totals when complete. Use 4.2, 4.3 and so on in specific-objective order. Allow at most two tables and figures combined per objective; additional findings can be narrative only.
- Number and subtitle each display or standalone narrative. Directly below each display, describe salient values without explaining causes or comparing studies. Use majority only above 50%, half at 50%, and most for the largest category when all are below 50% (pp. 47-48). Describe ties explicitly.
- **Five: Discussions, recommendations and conclusions** (9.4.5, pp. 49-51). After 5.0 introduction, 5.1 interprets key results in objective order, compares each with relevant cited research and gives the researcher's considered view (APA 7 recommended, 9.5). In 5.2 give at least one finding-based recommendation per objective: who, what, how and when. In 5.3 answer the questions or objectives from results in paragraphs totalling about half a page. In 5.4 explain relevance to health profession practice.
- [General principles, pp. 58-59](../public/uhpab-research-guidelines.pdf#page=72): fresh page per chapter, bold centred uppercase chapter titles with numbers in words, bold left-aligned sentence-case subheadings, double-spaced 12 pt Times New Roman. The 30-page minimum runs from Chapter One through appendices. Neither chapter has a prescribed word count.

## Historical writing only

Local Sample Report folder: shuffled DOCX files (seed 34), screened 63, retained 50 with ordered chapter and reference headings and substantial text. Excluded nine near-duplicates (>65% overlap of distinct six-word sequences relative to the shorter set) and four other exclusions. Approximate whitespace word counts include body headings and captions but exclude table cells and embedded charts. PDF copies not pooled. This is a convenience sample, not a grading standard.

| Text | Median words | Middle 50% |
| --- | ---: | ---: |
| Four | 618 | 529-743 |
| Five | 1,617 | 1,313-1,981 |

In 30 reports with four separable closing sections, median words by function were discussion 1,326, recommendations 139, conclusions 108 and implications 89. Use the relative emphasis, not historical numbering or quotas.

Chapter Four used percentages in 50/50 reports, respondents in 49 and reported in 37. Prefer short past-tense statements with a count, valid denominator and percentage. Chapter Five used comparison vocabulary in 48/50, may or could in 49 and should in 46. Use cautious explanations and direct actions. Median within-report paragraph lengths were about 37 versus 56 words respectively (10+ words, excluding obvious numbered headings and captions).

## Implementation priorities

1. **Correct 4.0 and 4.1 first.** In `src/lib/fullReport.ts:196`, give the reviewed sample size and actual presentation methods. Keep simulated records labelled. Item response ranges are not demographics: leave 4.1 pending without verified categories, otherwise build the combined table and account for missing values.
2. **Export by objective.** In `src/lib/api.ts:330`, a note can be suppressed because it appears elsewhere; line 339 can collapse objectives under one 4.2 heading. Render each objective with its numbered displays and immediate summaries. Retain Phase 33 grouping, check the final combined count even with manual figures or grouping off, and flag overflow without discarding evidence.
3. **Give discussion room.** Keep the order in `src/data/researchGuidelineRules.ts:61`. Align the 5.0 preview with it. In `src/lib/fullReport.ts:124`, relax the 100-140 discussion words per objective and 18-word conclusion prompt where evidence supports more. Adjust the 1,300-character validator alongside it. Require an explicit method in recommendations. Generate separate abstract summaries so fuller conclusions do not break the 300-word check.

Verify with a two-objective export: missing demographics, unequal valid counts, a tied result, a third display and one incomplete recommendation. Check both chapter-only and whole-report output, including the rendered length of 5.3.
