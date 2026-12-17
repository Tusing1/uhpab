# Phase 32: student audit follow-up

Baseline: Phase 30 audit (2c885da), applied over Phase 31 (39a0153).

* New batch replacements retain the previous aggregate findings, not the source spreadsheet. Compare both batches in the editor; abstract and Chapter Four/Five writing stays intact. The academic-copy option requires a fresh review of populated result sections. This is not an automated guarantee of factual accuracy or completeness.
* Simulation status is stored with the chapters and batch, independently of the title. Legacy projects can be recognised by retained disclosures, but provenance cannot be reconstructed if every label was already removed. Simulation downloads are for practice.
* The full-report builder distinguishes writing, review, evidence and approval. Select a headline measure and explain each comparison. Topic screening is not verification of a paper or proof that populations are comparable.
* Registration retains the chosen destination. Confirm that Supabase Auth allows the deployed login callback with its returnTo query before testing email confirmation. No database migration. Premium activation is unavailable; no checkout or student payments.
* Check structure is grouped by chapter with priority corrections. Proposal and report defence are distinct. A linked report opens its own Chapter Four analysis and returns to that report.

Verification: npm run typecheck, test:students, test:audit, test:workflow, test:print and build. In local Chrome at widths 360, 390, 1024 and 1280: homepage, registration, annual Premium notice, dashboard, guide, editor, defence and expanded document checklist. Created a local demo proposal and separate report, then followed its defence link to analysis and back. Automated output checks include DOCX, PDF and editable slides; no new live student records, email delivery, payments, physical phones or paid AI calls tested.
