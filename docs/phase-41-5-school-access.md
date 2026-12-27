# Phase 41.5: school access

## Operating the register

- Start at /school-signup or sign in and open /school-access. Use the invited email address. School sign-up creates a personal account, not a school role. Ordinary registration still collects student details.
- The first administrator applies with the official institution name, code, district and position. Do not approve from the applicant's statement alone. The verifier must independently confirm the school's identity and the applicant's authority with an official contact, then record a short decision note visible to the applicant.
- No verifier is automatically appointed. An authorised database operator must explicitly enrol a confirmed account in school_access.verifiers by profile ID. Support access is separate. Self-approval is blocked. Without a verifier, applications remain pending. Do not invite actual schools until someone is responsible for the queue.
- Administrators create invitations in the app. Share the school link separately or use Draft email to review a message in a mail application. No automatic email is sent. The link is not a credential. Pending invitations expire after seven days.
- For a class list use the template with email, HTIN, cohort in that order, up to 100 rows and 64 KB. One invalid record prevents the entire import. Pending student invitations count against capacity. Cancel a pending invitation to correct it before joining.
- Accepting a student invitation applies the school HTIN; a supervisor accepts without an HTIN. Use a new school-linked project for supervision. Existing personal projects do not silently become school projects. Students request supervision, administrators assign, and students submit a copy for review at /manuscript-review.
- End access closes assignments. It does not erase submissions, marks or review history. A former member needs a new invitation. Pre-existing memberships outside this invitation system are not automatically imported or removed. Administrator transfers require separate operator review.

## Verification

- Migration: supabase/migrations/20261227114846_verified_school_access.sql. Apply after the Phase 41.4 review system. Do not replay it on an updated database.
- scripts/test-manuscript-review.mjs uses a temporary local PostgreSQL instance. scripts/test-school-access.sql runs entirely inside a rollback and checks synthetic identities, application review, batch integrity, membership, registration protection, private projects, assigned submissions, loss of access and preserved history. Run only with explicit approval on any hosted project.
- node scripts/test-manuscript-review-ui.mjs checks rendered views, registration isolation, navigation and CSV handling. This is distinct from testing individual mailbox delivery or signing in to three real accounts.
- Roster data is returned only to school managers via the authenticated function. Three private tables deny direct browser access, including for administrators. No service credentials are required by the client.
