# Phase 40 | Academic accuracy audit

**Decision: hold unsupervised drafting.** No topic completed the unedited path. The next run should repeat these three cases after fixing draft recovery, source matching, report interpretation and question alignment. A document that opens is not evidence of academic readiness.

## What was tested

Phase 39 baseline, local app code and a signed-in test student using the protected writing service. This was an instrumented run, not a first-time student's walkthrough. Out of 27 requests, 25 returned text labelled DeepSeek. Two returned incomplete-response errors with no confirmed provider. No mock generations were counted. No students, patient records, institutional approvals or actual research results are represented.

| Stage | Hand hygiene, Kampala | Antenatal care, Lira | Cervical screening, Wakiso |
|---|---|---|---|
| Chapter One | Withheld: citation placement | Withheld: number support | Withheld: number support |
| Chapter Two | Incomplete | Withheld: 2.0 number | Incomplete |
| Design and sampling | Preview passed | Preview passed | Preview passed |
| Collection and analysis | Preview passed | Preview passed | Preview passed |
| Field documents | Preview passed | Preview passed | Preview passed |
| Experimental retry: Chapter One / literature objective 1 / objective 2 | Block / block / pass | Block / block / pass | Block / block / block |
| Raw report assembly | Block: discussion 1 | Block: discussion 1 | Block: discussion 2 |
| Matched bibliography entries in diagnostic draft | 11 | 9 | 15 |
| Positive responses A1 / B1 (simulation) | 17/29, 9/30 | 12/29, 15/30 | 20/29, 8/30 |

**9/15** original proposal batches passed preview. A batch failure does not imply every field failed. **2/9** exploratory batches passed browser validation after changing both prompts and source selection. Splitting by objective made the literature responses return, but did not resolve attribution. The two experiments are not a controlled comparison. **0/3** unedited report responses passed assembly. Passing preview is not academic approval.

The researcher supplied titles, two objectives and matching questions per study, design notes, source selections and comparisons. The diagnostic drafts combined experimental Chapter One and literature, including rejected text, with the original methods and forms. Thirty artificial records per topic included a blank first response; the second item had no blanks. Measures were deliberately simple, not validated scales. The app computed tables. DeepSeek supplied the aim and proposed discussion, conclusions, recommendations and implications. Neither the findings nor the site descriptions establish fieldwork.

## Academic checks

Use the [UHPAB guide](../public/uhpab-research-guidelines.pdf), printed pages 40-41 and 56-57, ahead of sample conventions. Check a short Chapter Two opening (up to half a page), objective order, at least five pages for the body, synthesis and gaps, recent sources, at least 20 in-text citations and a separate minimum of 20 cited references. Check the rendered body, not just the chapter span. In these copies Chapter Two spans six PDF pages. Sentence-level detection counted 44/46/47 citation mentions in the bodies, not unique, verified references. **None of the three lists meets 20.** A research aim is not a finding. Do not pad lists with unrelated papers.

Local older reports: 127 structured DOCX samples retained after filtering and a simple duplicate-signature check; not a representative sample. Tables and contents controls excluded. The median of report-level paragraph medians excludes fragments under ten words. Diagnostic counts use the app's section text before final question substitution and include some table labels. These figures describe scale, not official targets.

| Chapter | Older reports: middle half (words) | Median paragraph | Hand hygiene | Antenatal | Screening |
|---|---:|---:|---:|---:|---:|
| One | 1114-1602 | 40 | 1339 | 1428 | 967 |
| Two | 1173-2037 | 79 | 1982 | 2154 | 2000 |
| Three | 985-1239 | 36 | 1237 | 1097 | 1505 |
| Four | 545-824 | 24 | 202 | 218 | 199 |
| Five | 1327-1950 | 50 | 512 | 518 | 468 |

- **Front matter and Chapter One:** diagnostic covers, notices and unsigned approvals are test material. Content, geographical and time scope appear in order. Background/problem length and citation placement need attention. The same two objectives and questions were present, but the app refused grammatical alternatives. Its own replacement introduced "What are the proportion" in two topics. Accept equivalent phrasing without accepting a different population, variable, time or sequence.
- **Chapter Two:** objective bodies were about 1,901 / 2,067 / 1,939 words. Four segments contained comments about the drafting material. Verify each study's participants, measured variable, denominator, result, limits and relevance. Some search matches were tangential. A sentence with study numbers should cite its own evidence, not rely on a subsequent sentence. The antenatal protocol's 12-week definition needs separate handling from numerical claims about a published study.
- **Chapter Three and instruments:** short descriptive designs fit the planned questions. Avoid applying "repeat visits" to staff; prevent duplicate enrolment instead. The estimated census frame is not a guaranteed attendance or response count. Match staff shifts, postnatal attendance and age restrictions to the correct population. Distinguish a missed visit from late attendance and all transport barriers from cost alone. The two binary items per topic cannot establish broad knowledge, practice or causation. Verify translations, piloting, consent contacts, retention, access and approval before field use.
- **Chapters Four and Five:** older reports commonly used "respondents" (125/127) and "reported" (91/127) in Four. All 127 had comparison and hedging vocabulary in Five. These drafts need more substantive interpretation, not extra boilerplate. Show the valid base, missing responses and limits alongside each item. Keep interpretation descriptive, contrast measurement methods, and explain feasibility for the named actor. A negative answer to early attendance does not establish late attendance. Eight of 30 is 26.7%, not exactly a quarter. Nine of 29 is 31.0%, not exactly one third.
- **References and appendices:** candidate metadata checks against 78 indexed records found no author/year/available DOI mismatches for the matched entries checked. This is not full APA, full-text or claim verification. Hand hygiene still had an unresolved Twinomugisha et al. (2026) citation: distinct studies concern [patients](https://pubmed.ncbi.nlm.nih.gov/43169427/) and [healthcare workers](https://pubmed.ncbi.nlm.nih.gov/42206166/). Require an explicit work selection and unambiguous APA citation. Forms are drafts. No genuine maps, photos, letters, signatures, clearances, cost quotations or completed approvals were provided.

## Six comparison claims checked against published abstracts

1. Observed hand hygiene rose from 19.9% to 53.8% during a hospital programme. Observation opportunities are not nurses reporting a whole shift. [Kasujja et al.](https://pubmed.ncbi.nlm.nih.gov/39502813/)
2. Access to materials includes alcohol-based hand rub; it does not measure water difficulty alone. [Ishida et al.](https://pubmed.ncbi.nlm.nih.gov/39293424/)
3. Early attendance in Lira was associated with several factors. Compare recruitment and time definitions before interpreting a postnatal sample. [Acup et al.](https://pubmed.ncbi.nlm.nih.gov/37524555/)
4. The Lira travel measure concerned time, not expense. It cannot establish that cost delayed a visit. This is the same study, not independent corroboration. [Acup et al.](https://pubmed.ncbi.nlm.nih.gov/37524555/)
5. Screening awareness was 635/701 among women who had heard of cervical cancer, not all 783. Awareness does not establish knowledge of screening before symptoms. [Bulamba et al.](https://pubmed.ncbi.nlm.nih.gov/40901840/)
6. The 35% screening figure refers to female participants, not all adults or just this outpatient age band. [Baik et al.](https://pubmed.ncbi.nlm.nih.gov/39740540/)

## Export evidence, not a successful generation

Separate local review copies replaced the aim, discussions and conclusions editorially, retained AI recommendations and implications, added a simulated age distribution (17/13), app-generated questions and administrative test notices. The report keeps a planned protocol, not a completed study. The proposal contains a sample work plan and an uncosted budget notice. No app validation was disabled. Rejected material was assembled offline for diagnosis only.

| Topic | Proposal: PDF / Word pages | Report: PDF / Word pages |
|---|---:|---:|
| Hand hygiene | 36 / 36 | 41 / 42 |
| Antenatal care | 34 / 36 | 40 / 42 |
| Cervical screening | 35 / 38 | 41 / 44 |

All six DOCX packages passed integrity checks and opened read-only in Microsoft Word. Word repaginated and rendered each independently. Page counts differ; do not reuse PDF page numbers in Word. Automated text bounds checks and selected visual checks are not a full typography, hyperlink or contents certification. The local audit viewer contains the unedited text and separate diagnostic files. No release or database migration is part of this audit.

## Retest before pilot

1. Recover valid sections individually after an incomplete or withheld generation. Do not insert rejected text or automatically spend credits on retries.
2. Distinguish source claims from protocol definitions. Show the exact offending sentence, matched publication and reason. Resolve ambiguous works and enforce the separate reference minimum without fabricating citations.
3. Preserve supplied facts. In report validation distinguish allowed age/time boundaries, exact results and invalid new figures; pass actual majority context, handle negated causal language and test numeric words. The current checks rejected "without assuming cause" and warned that no answer exceeded half for 17/29.
4. Preserve alternative aligned questions and correct subject-verb agreement. Retest wrong-order, changed-population and extra-question negatives.
5. Repeat the three unedited paths, inspect all citations, revise instruments with a supervisor, and obtain independent academic review before a pilot. Phase 41 should then verify the novice journey on phone and desktop; Phase 42 covers operations, Phase 43 a controlled pilot and Phase 44 launch only after review.
