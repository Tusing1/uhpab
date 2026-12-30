# Phase 43: guided practice pilot

Status: tooling prepared. Recruitment and original-work testing are separate decisions. No invitations, automatic enrolment, access changes or paid drafting are triggered by the link.

[Open the practice checklist](https://uhpab-study.pages.dev/projects/practice?pilot=43) | [Feedback and support](https://uhpab-study.pages.dev/feedback)

The pilot URL selects an optional questionnaire on the existing signed-in practice page. It is not an invitation token or a private access boundary. Anyone signed in with the link may see it. The reviewer perspective is self-reported, not an application permission. Practice does not save projects. Do not use original coursework, personal information, patient records or school submissions.

## Run order

1. Internal check: use an existing test login. Confirm the link returns to Guided practice after login. Rate a task, preview and submit once with technical details enabled. Confirm the reference appears under My reports, the reviewer can reply, the sender sees the reply but not internal notes, and the second test account cannot see the ticket. Distinguish test receipts from participant feedback.
2. Before invitations, resolve and verify the [Phase 42.1 permissions and backup decisions](phase-42-1-recovery.md). Confirm writing allowance and provider spending alerts. Name a facilitator and a support reviewer. If privacy, document mix-ups or unexpected charges are reported, stop immediately.
3. Start with three volunteers, one per topic. Expand only after reviewing those receipts, to 10-20 nursing and midwifery students across schools plus 2-3 supervisors total. Include phone and laptop users and at least one slower connection per topic. Ask volunteers individually; no shared credentials. Do not record student identifiers in this repository.
4. Give each participant one topic. Do not coach the first attempt. Ask them to report the first sticking point even if they stop. Sign-in failures should go straight to the facilitator without passwords, codes or screenshots of private data.
5. Only after a separate original-work go-ahead should the study include saved drafts, real survey imports, supervisor assignment or submissions. This exercise alone does not validate those paths.

## Participant brief

Choose the assigned practice topic: hand hygiene, antenatal care or cervical screening. Read the objectives and open Questionnaire and simulated results. AI drafting is optional, uses your allowance and requires separate consent. Keep the default limit and stop on an error. If drafts are ready, download the proposal and report in Word and PDF before leaving. Compare the results with the simulated answers and check one cited source. Do not submit practice copies for academic credit.

Select Rate this practice. Choose Student or Supervisor. Mark each attempted task Clear, Needed help or Blocked. Leave unattempted tasks as Not tried. Select Review feedback, add a short comment, then Review report. Check the preview, remove any private details, consent and select Send report. Keep the reference number. Feedback is linked to the signed-in account and visible to authorised support. Ratings are temporary until submitted.

## Review

In Feedback and support, authorised reviewers select Practice pilot. This filters by the visible [Practice 43] prefix before pagination. It is a triage aid, not proof of participation. Check the full inbox for other reports. Track receipts, not names; distinguish retries, second devices and tests before counting. A submitted questionnaire is not proof of successful download.

For each topic and perspective record the number invited, started, finished, stopped and reporting. Use separate denominators per task: Clear / (Clear + Needed help + Blocked). Count missing ratings separately. Record the first obstacle, device class if shared, severity, owner, fix and retest. Use participant confirmation for timing, offline failures and successful file opening. Do not estimate these from page views.

Proposed exit: at least 10 students and 2 supervisors, all three topics reviewed, Word and PDF opened on both phone and desktop, at least 80% unaided completion per core task with at least five attempts each, and no unresolved privacy, data loss, billing or materially incorrect findings. Otherwise fix and repeat affected tasks before any launch decision.

## Local checks

Run npm run test:feedback, npm run test:restore with PostgreSQL 17, npm run test:students, npm run test:workflow, npm run test:readiness, npm run typecheck and npm run build. The feedback endpoint requires a dated feedback build marker, not the phase name. Verify a live receipt separately; the demo account cannot send.
