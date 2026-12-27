# Phase 41.6: institutional workflow

## Operations

- The designated verifier signs in at /school-access. Verification does not grant school membership or manuscript access. Check the school code and the applicant's authority via an independently obtained contact before approving. Declining also requires a decision note. Do not put private contact details in the note.
- A confirmed signed-in invitee receives an in-app notice. The register and access page refresh once a minute while open. Administrators can draft an email or share/copy an invitation. External sending remains manual: a share action is not proof of mailbox delivery or acceptance. The message contains no sign-in credential, HTIN or cohort. Renew expired invitations with Invite again. The seven-day invitation and school capacity checks still apply.
- The review register at /manuscript-review shows the total workload for each active supervisor, including supervisors with no assignments. Counts are projects (not unique students), except the correction counts which are threads. Selecting a supervisor narrows the project list. Assignment choices show current loads, lightest first.
- Progress and CSV exports cover current requests, not personal research, archived assignments or students who have not requested supervision. The export respects search, cohort, supervisor and status filters. Treat exported registers as private school records. Keep them only on authorised devices.
- An overdue target is still awaiting submission. A target submitted after its deadline is counted as late instead. Dates use East Africa Time. Resolution counts are not marks or supervisor approval.
- Supervisors see only submitted work. Students see their own current tasks and a separate archive. Ending an assignment does not remove the student's archive.

## Release checks

No new database structure or email service required. The verifier appointment uses the existing private verifier register; no other school role or membership changes are necessary. Real institutions are not approved automatically.

The local PostgreSQL role test uses scripts/test-manuscript-review.mjs with PG_BIN set to the PostgreSQL executable directory. Run node scripts/test-manuscript-review-ui.mjs for filters, protected report fields, formula-safe CSV, role-specific actions, invitation content and notice checks. Also run npm run test:students, npm run test:workflow, the application TypeScript check and node scripts/build-public.mjs.
