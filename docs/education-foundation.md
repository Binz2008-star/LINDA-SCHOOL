# Education platform foundation — decision and scope

**Source:** Notion “Core Implementation Complete – Database Models & AI Agents” (legacy design, dated 2025). The original AI Education Platform MENA repository was not located in the connected GitHub account. No unrelated repository/code was copied. This is an independent incremental implementation on LINDA-SCHOOL, based on main at 7bda7ca.

## Decision

Keep React/TypeScript and existing educational activities, rather than replace the working UI with a speculative FastAPI rewrite. Implement the documented five subject-specific AI teaching roles as a single server-side allowlisted specialist registry (Arabic, English, mathematics, science and Islamic studies), with a general fallback. This is prompt routing, not separate autonomous agents. Keep the existing DeepSeek provider and local explanations; remote tutoring now requires an explicit server opt-in (`TUTOR_REMOTE_ENABLED=true`) in a protected deployment; no new provider, paid service, or dependency is introduced. Centralize Vercel/Node endpoint logic and use server-only `DEEPSEEK_API_KEY`. The browser sends the question, selected/correct index, language, subject, coarse learning level and a Boolean extra-support hint; no direct learner profile fields. Prepared questions or options containing known profile names use the local explanation instead of sending or altering the curriculum. The API ignores legacy learner objects. The server additionally removes common contact patterns. These limited checks do not guarantee anonymization.

Free-text notebook responses remain on the device: the UI shows a local practice suggestion, not AI grading, and the remote writing endpoint fails closed pending a consent and identity model. Existing quiz fallback remains available without a key or provider. Node `pnpm build && pnpm start` and Vercel route the same tutor handler. Static-only hosting/Vite dev falls back locally.

## Verification

Run `pnpm test`, `pnpm check`, and `pnpm build`. Tests mock the provider, cover specialist routing, coarse context, request validation, obvious contact patterns, remote writing rejection, output guards and missing configuration. Use only synthetic data. No real provider requests or production configuration changes are part of this branch.

## Production gates (not implemented by this change)

- Repository is currently public and includes family-specific learner information and image assets. Review ownership, history, public deployment exposure and remove/replace private assets before public launch; do not assume converting the repository to private removes historical copies. Rotate any API key if a previous public frontend bundle contained it. Do not expose secrets in `VITE_*`.
- Current PIN/progress/rewards remain client-side. Implement real parent/child server authentication, role-based authorization, session ownership, and per-child storage before accepting multi-user data.
- Add durable PostgreSQL schema and tested migrations for Users, profiles/guardian relationships, learning sessions, progress and chat messages; migrate only with explicit approval and rollback. Do not persist child conversations by default.
- Add verified guardian consent, data minimization, deletion/retention, provider data-handling review, content moderation, adversarial tests and age-appropriate escalation. Prompt instructions and simple output guards are not a safety guarantee.
- The existing TTS provider and debug/telemetry code are separate privacy risks and require review. Current API rate limiting is local-process only, not a distributed authorization or quota mechanism. Add authenticated server-side quotas, request logging without personal content and security tests.
- Only then add authenticated chat, parent dashboard sync, uploads, and real-time transport as warranted. No Notion API migration until the actual integration and its need are established.

## Rollback

Keep main unchanged; discard/revert this branch if verification fails. Do not restore the old browser-exposed key. If merged later, leave remote tutoring disabled to use local quiz explanations. No database migration or production settings changed.

### Local verification evidence

On the isolated development checkout, the pinned pnpm 10.4.1 lockfile install completed, seven automated tests passed with mocked networking, the TypeScript check and production build passed, and the standalone Node server returned the app shell plus 503 for disabled remote tutor and 403 for free-text writing. No real-provider calls were made. The existing analytics placeholder and bundle-size warnings remain. No live Vercel/Netlify deployment or browser interaction has been verified.
