# Phase 41.3: manuscript corrections

Open Supervisor review in the sidebar or on a project. This is a review of the
submitted text, not the downloaded Word/PDF layout, signatures or a grade.

1. A trusted administrator verifies the student, supervisor, project ownership,
   school and consent. Provision one named project assignment in
   manuscript_review.assignments. There is no school-wide supervisor role grant
   and no browser self-assignment. Use recognisable labels, not contact details.
2. The student saves their project, previews the submitted text and sends it.
   The supervisor's inbox shows nothing before this step. Refresh for updates.
3. The supervisor opens a version, selects a section and comments on a paragraph.
   The server checks the paragraph against the immutable submitted copy.
4. The student opens the thread, clicks Correct this section, edits, saves and
   returns to the thread. Saving never shares a change. Preview again, enter a
   change summary and send a revision.
5. The student can mark a changed section Ready to check with an explanation.
   The supervisor compares versions and resolves or reopens the request. Only
   the supervisor resolves it. The original quote is retained even if removed.
6. The administrator ends the assignment by setting closed_at on its exact row.
   Do not reuse an assignment with another reviewer. Students retain read-only
   history. Closing denies further supervisor reads; it cannot retract text
   already read. Copies and discussions have no delete action.

## Operations

Apply the manuscript_review migration once before publishing the UI. Three
private tables use row-level security with no client policies or table grants.
The single authenticated public function intentionally runs with owner
privileges and an empty search path, validating the user and assignment on
each request. Its text extractor is private. Do not expose that schema.
Anonymous function access is revoked. No provider secret, AI request, signup,
role, school membership, historical mark or other review system is involved.

Only recognised manuscript text fields are included. The separate response
dataset, uploaded files, chart register and editor history are excluded.
Identifying text manually written into sections is still text: inspect the
preview for sensitive material. A stale save or discussion is rejected;
refresh and compare before retrying. A changed or ambiguous paragraph is not
automatically reassigned. Earlier versions display discussion as of that version.

## Verification

- Run node scripts/test-manuscript-review.mjs with PostgreSQL 17 binaries on
  PATH or PG_BIN set to the binary directory. The test starts an isolated
  local cluster with generated credentials, synthetic records and no live URL.
- Run node scripts/test-manuscript-review-ui.mjs for both rendered roles,
  ambiguous anchors, correction links, version labels and archive restrictions.
- Run npm run test:students, npm run test:workflow, the app TypeScript check
  and node scripts/build-public.mjs.
- The isolated simulated hand hygiene check used the signed-in student UI
  and supervisor-test's authenticated database context, not a browser login
  for the supervisor. The student submitted 47 text sections, replied and
  changed section 1.2 paragraph 3. Before resubmission the supervisor could
  only read the original. After resubmission all other submitted text compared
  equal. The supervisor resolved the correction. The assignment was closed,
  both copies retained and further supervisor access refused.
