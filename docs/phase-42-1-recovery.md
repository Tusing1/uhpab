# Phase 42.1: permissions and restore rehearsal

**Controlled pilot decision: hold original work.** The repository contains a proposed permissions change, not a live migration. A successful exercise does not mean there is an operational backup.

## Read-only review

The project dashboard showed 0 errors, 59 warnings and 56 informational items. Catalog checks queried definitions, policies and permissions only, not user records.

| Warning group | Count | Disposition |
| --- | ---: | --- |
| Guest / signed-in GraphQL visibility | 18 / 26 | Visibility is not evidence of a data leak. Row security was enabled on public tables. Remove unnecessary guest table grants, preserve signed-in app operations. |
| Mutable function lookup path | 3 | Two timestamp triggers use built-ins. The legacy unread-count helper needs public tables; neither browser role could create in public. Pin lookup order and put temporary objects last. |
| Guest privileged RPC | 1 | Restrict the school staff check and its associated school policy to signed-in use. Preserve service access. |
| Signed-in privileged RPCs | 10 | Keep the school helper, two workspace functions, four feedback functions, manuscript review and two legacy revision functions pending separate usage review. Do not revoke by warning count. |
| Leaked password screening off | 1 | Subscription decision; not enabled by this change. |

Separately, both browser roles held TRUNCATE, TRIGGER and REFERENCES on eight older tables. These are not needed for normal app operations. Some whole-table permissions are not governed by [row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html). This does not establish that any user accessed another account or that a browser API exposes these commands.

## Verification and change control

1. Use [check-permissions.sql](../scripts/phase42/check-permissions.sql) before and after the change. It returns seven catalog counts, not documents. Investigate any nonzero result. It does not certify column privileges, trigger behavior, new schemas, storage links or every school and feedback authorization path.
2. Review [pilot-permissions.sql](../scripts/phase42/pilot-permissions.sql) against current definitions, dependencies and grants. Recheck legacy integrations for guest dependencies. Guest SELECT remains on the private document metadata table because a restrictive Storage policy depends on it. The owner-only row policy must continue to deny guest rows. No signed-in project CRUD grant is removed.
3. Only after explicit approval, capture current ACLs, policy roles and function settings privately. First run the candidate in a disposable restore. For a transaction-only rehearsal replace the terminal COMMIT with ROLLBACK. If any guard fails, roll back and investigate. Do not rerun old migrations on an existing installation. Cloudflare does not run the candidate.
4. Following an approved installation, rerun the catalog checks, refresh Advisor and verify signup, two separate test sessions, saving, review, protected writing status, private file separation and any public assets. No paid generation is needed. If a regression occurs, pause rollout and restore only the documented affected settings after review; a Pages rollback does not undo SQL.

## Local rehearsal

Result: PostgreSQL 17.12 loaded 16 migrations, passed the permission rollback and onboarding exercises and returned zero outstanding items on all seven checks before and after restore. The small fixture took 2.55 seconds to restore and verify in the recorded run, excluding setup and dump. Hosted PostgreSQL was 17.6. This is a same-major rehearsal, not an exact production replica.

Run as a non-root user with PostgreSQL 17 tools installed:

    npm run test:restore -- "/path/to/pgsql/bin"

The test uses a disposable password-authenticated loopback cluster. No hosted URL, production dump, real accounts, provider keys or student files are used. It loads the repository migrations, plus minimal stand-ins for managed Auth, Storage and legacy tables. A deliberately unexpected grant must roll back the candidate. It then applies the candidate twice, checks role permissions, runs the existing school onboarding exercise and creates two students, one tutor, a proposal, a linked report, a submitted copy, a supervisor comment, a marked review, a quota reservation and a separate synthetic attachment.

The exercise dumps the source database, changes its title and restores into an empty database in the same cluster. It checks the earlier title, links and feedback, tutor vs. student access, guest isolation, an ordinary save, server-only quota state and the attachment against its stored digest. Missing or truncated bytes must fail. Roles already exist in this cluster. This does not test identity-provider login, managed service restoration, network upload or production-scale recovery time.

## Before accepting original research

- Name a backup owner and alternate. Agree on a maximum data-loss window and recovery time. Suggested initial targets: one day and one working day, subject to approval and rehearsal.
- The dashboard showed no scheduled project backups on Free. Choose managed backups or an approved encrypted off-site process. **Storage file bytes require separate protection** even with managed database backups. Follow [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups). Do not put backups or key material in Git, chat or a development folder.
- Keep the database snapshot, required role/configuration inventory and a versioned storage manifest together by recovery point. For each object record bucket, path, size, version and checksum. Protect the manifest like student data. Keep decryption access separate, limit operators and alert the owner on missed runs, incomplete objects or integrity failures. Respect retention limits, withdrawals and expired files during restoration. Never restore queued deletions into active access.
- Rehearse on a separate approved destination with outbound mail, scheduled tasks and AI calls disabled. Reconcile accounts and ownership, project/version links, reviewer assignments, quotas and file hashes before allowing sign-in. Record snapshot time, most recent recoverable time, elapsed restore time, exceptions and reviewer. Never restore over production for an exercise.
- Keep pilot expansion on hold until the owner confirms a recoverable off-site copy and the post-change hosted checks. Review provider spending alerts and daily usage separately.
