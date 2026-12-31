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
2. Inspect the exact target schema and schema history before running migrations. On a fresh dedicated test database, use the **direct** admin connection, not a pooled app URL. Run `psql -v ON_ERROR_STOP=1 "$FAMILY_DB_ADMIN_URL" -f migrations/001_family_accounts.sql` only after verifying the target. SQL is isolated in `linda_school` and uses a transaction; it is additive and repeatable on the tested schema, not a migration strategy for incompatible preexisting tables.
3. Create a dedicated runtime role with minimum privileges for the account/session/login/attempt operations. Keep the admin credential separate. Prefer a pooled connection for application traffic, TLS certificate verification (`sslmode=verify-full`); no connection string in frontend variables or source. This change does not establish RLS or a least-privilege role in a real database.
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
