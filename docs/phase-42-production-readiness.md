# Phase 42: student pilot readiness

Scope: the questionnaire and annual study drafting routes. This is not an approval to collect data or a security certification.

## Repeatable release checks

- Run `npm run typecheck`, `npm run build`, `npm run test:readiness`, `npm run test:students`, `npm run test:workflow`, `npm run test:print`, `npm run test:audit` and `npm run test:guidelines`.
- Run `node scripts/test-survey-study.mjs "<local replay directory>"` with Study-plan.json and Responses.csv. The optional fixture is the published Uganda survey replay, not a student's fieldwork. No raw files belong in Git.
- Test interruption at the first completed stage, resume with matching inputs, try a changed study and another account, then retry saving. The automated tests substitute the writing provider. A save-only retry must make zero writing or allowance calls. Do not retry an unconfirmed provider call in the background.
- Open a saved proposal and report and inspect their review-copy exports. Verify contents and pagination, the four definitions, reported methods, links, tables, charts and genuine missing-document notices. Never use a generated signature or clearance.
- After deployment compare public entry and student route assets against the tested build. Check the frame, referrer and content-type policies on an application route and long-lived caching only on hashed assets. If rollout fails restore the last verified Pages deployment and investigate before continuing.

## Recovery and spend boundaries

The student can opt into a same-tab checkpoint when drafting. An interrupted report needs a fresh response file and confirmation. Recovery matches the proposal revision, validated plan, task definitions and grouped results. It never caches the response file, individual rows or sign-off details in the checkpoint. Generated prose and non-identifying proposal inputs are still sensitive: avoid shared devices. The 12-hour limit is checked on read, not a background erasure guarantee. Sign-out, a changed owner or confirmed save clears the corresponding copies.

The app budgets attempts, not dollars. Server reservations remain authoritative. Up to two attempts per planned stage across a run; a pre-dispatch cooldown is not a paid attempt. A timeout may already have consumed credit. Explicitly resuming an unfinished stage may submit a new request. A browser lock where supported limits simultaneous drafting in this browser, not across devices. Before adding pilot accounts, set a provider spending alert and reconcile daily provider usage against reservations; no price or token estimates should be treated as invoices.

## Deployment gates outside the app

See [Phase 42.1: permissions and recovery](phase-42-1-recovery.md) for the catalog checks, proposed SQL, local rehearsal and outstanding hosted decisions.

The StudyGram / Tusing1 dashboard showed no scheduled backups on the Free plan. Before inviting students with original work:

1. Assign a backup owner. Choose managed scheduled backups or a sanctioned encrypted off-site backup process. Back up uploaded Storage files separately from database metadata. Do not copy production data into the development workspace. See [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups).
2. Verify recovery on an isolated target with a labelled test proposal, report and attachment. Check project linkage, attachment integrity, ownership isolation and review history. Record restore time and the most recent recoverable date. Never rehearse over production.
3. Triage Security Advisor warnings by affected object: fix mutable search paths after reviewing function bodies and dependencies, check intended execution grants on privileged functions, review GraphQL visibility and row policies, and evaluate leaked-password protection. A warning is not proof of a data leak. Avoid blanket permission revocations.
4. Verify two separate test identities, server quotas and protected writing status. Confirm that neither can read the other's project. Use no real participant information. Check interrupted generation on a mobile connection and confirm a user can recover after a refresh.
5. Keep public expansion on hold until the backup owner and reviewer confirm the above. No database schema, role, billing or retention change is included in this app release.
