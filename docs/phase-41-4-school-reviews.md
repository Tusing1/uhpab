# Phase 41.4: school-managed reviews

The signed-in entry point is /manuscript-review. The hosted school routes
point here instead of opening the previous browser-only demonstration.
The demo remains available only in local mode.

## Pilot setup

An authorised operator must verify the school's roster first. Membership in
public.school_memberships and the matching public.profiles.school_id are both
required. The administrator must have owner or admin membership, the supervisor
teacher membership, and the project owner student membership. The project must
belong to the same school. A signup name or profile role alone is insufficient.
This release does not enrol people, promote accounts or automatically share work.

The older school-staff SELECT policy may still grant staff access to projects
outside this review process. Check that policy before enrolling real staff.
Projects entering this flow are restricted to the owner for direct browser
reads from the first request onward, including after withdrawal or closure.
Administrators see a request's title, registration and progress, not the
manuscript or the discussion. Supervisors only see submitted copies.

## Workflow

1. Student: open a project, select Supervisor review and request supervision.
   A pending request may be withdrawn until assignment.
2. Admin: open the school register, search by student, registration or project,
   select Assign, choose a verified teacher and a deadline, then confirm.
3. Student: open the assignment notification, preview the saved text, then
   explicitly submit. The teacher receives a notification.
4. Supervisor: comment on a paragraph. The student's alert opens the thread.
   The student can reply, correct privately, resubmit and mark it ready to check.
5. Admin: monitor counts and use Manage for a deadline on the next version.
   Dates run through the end of the day in Africa/Kampala. Late submissions
   are accepted and labelled, never automatically penalised.
6. Supervisor: compare the versions, resolve or reopen the correction.
   These statuses are not grades.
7. Admin: changing supervisor ends the previous assignment. The student must
   submit separately to the new reviewer. Ending an assignment removes it from
   the active register, preserving read-only student history.

Notifications are in-app only. The bell checks for unread alerts every minute
while active. Up to 50 are shown at once. Marking them read is account-specific.
Use Refresh for the current register and submission status.

## Checks

Apply both school_reviews and school_review_indexes after the Phase 41.3
migration. Run the two manuscript-review scripts described in the 41.3 notes,
the student and workflow suites, TypeScript and the public build.

The isolated Supabase test used separate authenticated role contexts in one
rollback transaction, not three separate browser logins. A temporary admin
without credentials coordinated the simulated hand hygiene report. The
student requested supervision, received a deadline and submitted V1. The
teacher commented on section 1.2, the admin set a V2 deadline and the student
replied, changed only the simulated passage and sent V2. The check confirmed
the teacher could not read the working draft, saw V1 until resubmission,
then resolved the correction. Admin counts, notifications and archival access
were checked. The prior report and its two copies and four events were unchanged
after rollback; neither temporary admin nor teacher membership persisted.
