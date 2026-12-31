# Phase 2 — PostgreSQL-backed family accounts pilot

## Decision and scope

The original Notion repository was not found in the connected GitHub installation. In the visible Neon organization, 10 projects and 17 branches were found; all listed databases were named `neondb`. Read-only catalog searches on the ten default branches found no education/school/learner/lesson/quiz-related schema or table names. No project, branch, credential, table, or production record was created or modified in Neon. This does not rule out another account/organization, an unrelated table name, or a database outside Neon.

Keep the current local family's `/` route unchanged. Add an independent `/account` pilot backed by the existing standalone Node/Express server and a dedicated PostgreSQL schema. Do not automatically transfer any existing children's identities, images, passwords, notebooks, or local progress. Use pseudonyms and coarse educational levels.

## Implemented

- Parent accounts provisioned only by a local operator command; no open self-registration. Parents create child accounts. Server-side password hashing with unique scrypt salts; opaque random session tokens stored only as hashes; eight-hour expiry, revocation on logout, HttpOnly/SameSite=Strict cookies, Secure for HTTPS. Explicit same-origin JSON mutation checks; DB-backed username/source login throttles and generic errors.
- Parent/child authorization from the authenticated session, never a client-supplied actor. Database constraints require child records and lesson attempts to reference the appropriate account role. Parent can see their own children and aggregate progress; another parent's child returns 404. Child can see their own progress and assigned level.
- Eighteen synthetic starter lessons: early, primary and middle levels, each covering Arabic, English, mathematics, science, Islamic studies and values. Answer keys live on the server. A child cannot submit a lesson belonging to another level. The server grades answers and stores only aggregate attempts, not raw answers. Client-provided scores and actor IDs are rejected. Compound unique attempt IDs allow safe retries; a replay returns the original recorded result. Each learner gets a suggested unfinished or lower-scoring lesson.
- Removed active analytics and debug/session-replay plugins from the app, particularly important for credential-entry and children. The existing static family assets and the old local route still require a separate privacy review. Existing remote TTS is not used by this pilot.
- App is disabled by default; `/account` shows an unavailable message with link back to local school. Remote AI remains independently disabled by default. No real-provider calls or real child data are used in the pilot.

## Deployment preparation (no automatic database migration)

1. Confirm the intended dedicated education project and test branch with the owner. Do not use another product's production database. Use an isolated test database, and synthetic fixtures only. Existing Neon projects are unrelated by visible name and table search.
2. Inspect the exact target schema and schema history before running migrations. On a fresh dedicated test database, use the **direct** admin connection, not a pooled app URL. Run `psql -v ON_ERROR_STOP=1 "$FAMILY_DB_ADMIN_URL" -f migrations/001_family_accounts.sql` only after verifying the target. SQL is isolated in `linda_school` and uses a transaction; it is additive and repeatable on the tested schema, not a migration strategy for incompatible preexisting tables. Then, on the same verified database, apply `psql -v ON_ERROR_STOP=1 "$FAMILY_DB_ADMIN_URL" -f migrations/002_attempt_rls.sql`. Do not enable the account APIs until both migrations and the application update are present.
3. Create a dedicated runtime role with minimum privileges for the account/session/login/attempt operations. Keep the admin credential separate. Prefer a pooled connection for application traffic, TLS certificate verification (`sslmode=verify-full`); no connection string in frontend variables or source. Phase 3 adds RLS for lesson attempts; apply the second migration below before enabling account APIs. The remaining account and session tables still need a privilege/authorization redesign.
4. Create a parent in the **test** database using the bootstrap script. E.g. on an interactive Bash terminal with echo disabled:

   ```bash
   export FAMILY_BOOTSTRAP_CONFIRM=verified-education-database
   export FAMILY_BOOTSTRAP_USERNAME=demo_guardian
   export FAMILY_BOOTSTRAP_NICKNAME='Demo Guardian'
   read -rs -p 'Password (12+ characters): ' FAMILY_PARENT_PASSWORD; printf '\n'
   printf '%s' "$FAMILY_PARENT_PASSWORD" | node scripts/bootstrap-family-parent.js
   unset FAMILY_PARENT_PASSWORD
   ```

   Set `FAMILY_DB_ADMIN_URL` securely before this command; never print it or commit it. No real child account should be created until the guardian and deployment are verified.
5. Configure the standalone Node server: `FAMILY_ACCOUNTS_ENABLED=true`, `DATABASE_URL` (app role), and `FAMILY_ORIGIN` (exact HTTPS app origin, no trailing slash/path). Local-only HTTP testing can explicitly set `FAMILY_ALLOW_INSECURE_LOCAL=true` with localhost or 127.0.0.1. Then `pnpm build && pnpm start` and visit `/account`. This pilot is not wired to Vercel's separate serverless routing. No live preview or production deployment is authorized by this branch.
6. Confirm UI flow and authentication before inviting a family. Avoid exposing the legacy public profile assets. Keep remote tutor off unless deployment access control and consent are verified.

## Verification

`pnpm test` covers the prior tutor phase plus scrypt salts, disabled runtime and HTTPS requirements, three curricula, schema repeated application, real HTTP login, cookie flags, hashed sessions, two-parent isolation, role rejection, spoofed child IDs, denied cross-level lessons, server scoring, duplicate replay, logout/expiry, database role constraints and login rate limiting. Tests run the exact migration on local embedded PostgreSQL (PGlite WASM); they do not validate Neon networking or production performance.

`pnpm check` and `pnpm build` verify the TypeScript client and Node bundle.

## Production gates and rollback

This is a **restricted pilot**, not a production-ready authentication product or a full school LMS. Before real children use it: private deployment and source/personal asset cleanup; verified guardian consent and age-appropriate privacy notice; account recovery/credential reset and deletion; durable audited authorization and database privileges/RLS review; distributed abuse protection and memory/time limits; provider and moderation review; backup/restore and data-retention policies; security review and end-to-end tests against selected actual test branch. Managed authentication can be evaluated once the education Neon project exists. Real course content should be reviewed by an educator. There are no chat sessions, unrestricted chat, notebook sync or uploaded private files in this phase.

Rollback: keep the branch draft. Disable `FAMILY_ACCOUNTS_ENABLED` to preserve the local app; no live schema migration is performed by the server. Do not delete a schema containing any user data. A future rollback must preserve the database and export consented records before destructive changes.

### Local result

The prior tutor tests and new account/curriculum tests passed using the embedded PostgreSQL engine and HTTP endpoints; type checking and the production build passed. Removing the active analytics script eliminated the previous missing-placeholder warning; the existing large bundle warning remains. Automated browser verification could not start because the execution environment lacked a usable Chromium binary and its cloud browser could not reach the local test server. Real Neon connectivity and deployment have not been tested.

## Phase 3 — learning-attempt row isolation

- The isolated Neon test project was created after explicit approval, using PostgreSQL 17. The original inventory above describes the state **before** this provisioning. Both migrations are limited to the education schema. The application still defaults to disabled.
- `002_attempt_rls.sql` enables PostgreSQL RLS for `lesson_attempts`. A learner can see/insert only their own attempts; a guardian can read their own learners' attempts. There is no runtime update/delete policy. Without an authenticated actor context, rows are invisible and inserts denied. Database owner/administrative connections remain outside the application trust boundary.
- The authenticated actor ID is taken from the existing server-side session and passed to a transaction-local setting on a single checked-out pool client. Protected queries, duplicate replay and guardian aggregate counts run within that transaction. The real pool path refuses owner/BYPASSRLS or missing-RLS connections using `row_security_active`. Rollback clears the context, and a client with failed rollback is discarded. Existing application-level ownership filters remain.
- **Limit:** RLS is a second layer against accidental missing filters; a compromised runtime database credential can set an arbitrary actor context, and account/session/login tables still have broader privileges. It is not a complete tenant security boundary or consent system. Keep the pilot private, synthetic-only, and remote AI off. Do not invite real children yet.
- Live Neon verification uses `tests/rls/verify-attempt-isolation.sql` as the dedicated non-owner `linda_app` role on **only** the empty test database. Fixtures always roll back in a subtransaction. The checks exercised no actor, both guardians, both learners, own insert, denied cross-family and guardian insert, and confirmed enforcement as the runtime role. The database remained empty. Separate SQL confirmed no residual identity context. The transaction helper's normal, error and fail-closed behavior was exercised with a simulated pool; Node/PGlite HTTP, typecheck/build and live browser/Node-to-Neon verification remain outstanding for this phase because the computer was unavailable. Do not mark the draft production-ready.
- For rollback, first disable `FAMILY_ACCOUNTS_ENABLED`; do not downgrade the app while RLS is active because the prior runtime does not set context. Preserve the test schema and review any eventual minimum-privilege changes separately.

## Standalone integration acceptance (no hosting dependency)

The GitHub Actions check now provisions a disposable PostgreSQL 17 service named
`linda_e2e`, runs both migrations as its administrator, then checks RLS and the
synthetic fixture rollback under a dedicated non-owner runtime role. The browser
test launches the built Node application on the CI runner's loopback address.
Chromium exercises the real Arabic UI in desktop and mobile-sized contexts:
guardian login, creation of two independent synthetic households, learner login,
server grading, duplicate-attempt replay, reload persistence, guardian progress,
cross-household denial, rejected cross-origin mutation and logout. It blocks
non-local browser requests and disables the remote tutor. No live Neon credential
or real-child record is required. The disposable CI service is discarded by the
runner; this is not a deployment. Running the checks successfully does not establish
network connectivity from any future hosted Node environment to Neon.
