# Assignment 1: Quality Attributes (draft)

**System:** Master Roadmap Tracker: a gamified learning tracker. Learners follow skill trees, mark course modules as done, earn Elo points and levels, see a shared activity heatmap, a 24h calendar and a leaderboard.

**Team:** Nurbek Yerbulekov, Askar Alimkulov

## Roles

| Member | Area | Decisions | Also owns |
|---|---|---|---|
| Nurbek Yerbulekov | Performance, Scalability, Maintainability | AD1, AD2, AD3, AD10, AD11 | C4 diagram (Task 3), final PDF |
| Askar Alimkulov | Security, Availability, Reliability | AD4, AD5, AD6, AD7, AD8, AD9 | Security part of the report and defence |

## Task 1. Quality attributes table

| ID | Quality attribute (ISO/IEC 25010) + measurable target | Functional requirement | Architectural decision |
|---|---|---|---|
| AD1 | **Performance (time behaviour):** Rating page and leaderboard load in p95 ≤ 300 ms with 1,000 concurrent users. | FR1: The user opens the Rating page and sees all users ranked by Elo with levels per tree. | Cache the computed leaderboard and tree snapshots in Workers KV (TTL 60 s); the Rating service refreshes the snapshot after every Elo change, so the API never computes rankings on read. |
| AD2 | **Performance (time behaviour):** After "mark module done" the UI updates in ≤ 100 ms; the new Elo is persisted in ≤ 2 s (p95). | FR2: The user marks a module as done and receives Elo points, streak bonuses and a heatmap update. | Optimistic UI update in the SPA + asynchronous processing: the API writes the progress row and publishes a `ModuleCompleted` event to the progress-events queue; the Rating service calculates Elo. |
| AD3 | **Performance (resource utilisation):** First Contentful Paint ≤ 1.5 s on 4G; initial JS bundle ≤ 200 KB gzip. | FR3: The user opens the skill tree page and expands skills into modules with animation. | Static React SPA served from Cloudflare CDN edge with per-page code splitting (Tree, Calendar, Rating, Settings loaded lazily) and long-lived cache headers for hashed assets. |
| AD4 | **Security (authenticity):** 0 plaintext passwords stored; login blocked for 10 min after 10 failed attempts per IP; session lifetime ≤ 7 days. | FR4: The user logs in with username and password and stays signed in. | Passwords hashed with PBKDF2-SHA256 (100,000 iterations, per-user salt, WebCrypto); session in HttpOnly + Secure + SameSite=Strict cookie; failed-login counter per IP (`login_attempts`); session token stored only as SHA-256 hash. |
| AD5 | **Security (confidentiality):** 0 cross-user data leaks; 100% of personal-data endpoints covered by authorization tests. | FR5: Personal skills and personal calendar events are visible only to their owner; shared skills are visible to all users of the tree. | Server-side authorization middleware in the API: every query on personal data filters by `owner_id` from the session (never from the request body); integration tests run user A against user B's data. |
| AD6 | **Security (integrity):** 100% of traffic over TLS 1.2+; HSTS max-age ≥ 1 year; A rating on securityheaders.com. | FR6: All data (progress, Elo, calendar) is sent between browser and server. | HTTPS-only at the edge gateway (HTTP→HTTPS redirect), HSTS, Content-Security-Policy, X-Frame-Options; same-origin check on every `/api/*` request; server-side state validation (`validateState`). |
| AD7 | **Availability:** 99.9% monthly uptime (≤ 43 min downtime/month); no single server failure stops the service. | FR7: The user can open the tracker and record progress at any time of day (24h calendar). | Stateless API on Cloudflare Workers (runs in many edge locations, no single VM); `/health` endpoint checked every 60 s by UptimeRobot with alerts; errors reported to Sentry. |
| AD8 | **Reliability (recoverability):** RPO ≤ 24 h, RTO ≤ 1 h; backups kept 30 days. | FR8: Progress history, Elo history and heatmap are never lost. | Scheduler (Cron Trigger, 03:00 daily) exports D1 to R2 backup storage with 30-day retention; D1 Time Travel for point-in-time restore; documented restore runbook. |
| AD9 | **Reliability (fault tolerance):** 99.9% of progress and notification events processed; failed events retried 3 times; 0 double-counted Elo. | FR9: Elo, streaks and idle penalties are calculated automatically; the user gets Telegram reminders. | Cloudflare Queues with 3 retries and a dead-letter queue; consumers are idempotent (each event has `eventId`, stored in a processed-events table before applying points). |
| AD10 | **Maintainability (modifiability):** A new tree or new scoring rule is added by changing 1 module in ≤ 1 day; scoring logic ≥ 80% unit-test coverage. | FR10: The admin creates a new skill tree with its own Elo, levels and rules (e.g. completion bonus +150). | Scoring rules isolated in a separate pure module (Strategy pattern): each tree references a rule set in config; the Rating service only calls the strategy. |
| AD11 | **Scalability (capacity):** Grows from 2 to 10,000 users without architecture change; ≤ 50 ms server CPU per request; $0 hosting within free-tier limits up to 100k requests/day. | FR11: New users (friends, classmates) can be added and join shared trees. | Stateless serverless API (auto-scaling Workers) with shared state only in D1/KV/Queues; read-heavy data served from cache. |

QAs covered: performance (3), security (3), availability, reliability (2), maintainability, scalability: 6 different QAs.

## Implementation status (checked against branch `claude/project-thread-p47eic`, 2026-12-18)

The site is not deployed yet (`database_id` in `wrangler.jsonc` is still a placeholder). Course decisions describe the target architecture; this column is for the team, not for the report.

| ID | Status | What exists in the code |
|---|---|---|
| AD1 | Target | No cache. `/api/ranking` recalculates Elo from both users' JSON state on every request. |
| AD2 | Target | No queue. Client saves the whole state (`PUT /api/state` with revision); Elo is computed synchronously. |
| AD3 | Partial | SPA served by Workers Static Assets, hashed assets cached 1 year (`_headers`). No code splitting (`React.lazy` not used). |
| AD4 | Implemented | PBKDF2-SHA256 100k (`worker/src/password.ts`), HttpOnly/Secure/SameSite=Strict cookie 7 days, 10 attempts/IP/10 min, constant-time compare, tests. |
| AD5 | Implemented | Each request reads/writes only the session user's workspace (`user_workspaces`); friend account managed only by owner (403). Model is per-user JSON, not `owner_id` rows. |
| AD6 | Implemented | HSTS 1 year, CSP, X-Frame-Options DENY, nosniff, Referrer-Policy; origin / sec-fetch-site check on API. |
| AD7 | Partial | Stateless Hono API on Workers, `GET /api/health`, Cloudflare observability on. No UptimeRobot/Sentry. |
| AD8 | Partial | Manual JSON export/import (`/api/export`, `/api/import`) + `backup-to-sql` script. No cron, no R2. |
| AD9 | Target | No queues, retries or Telegram yet. |
| AD10 | Partial | Scoring is in a separate shared module (`public/core.js`) with unit tests (`tests/rating.test.mjs`); not a per-tree strategy config. |
| AD11 | Partial | Stateless Workers scale automatically, but the schema is hard-limited to 2 accounts (`CHECK (id IN (1, 2))`). |

## Task 3

Diagram: `c4-container.puml` (PlantUML C4), rendered to `c4-container.png` / `.svg`. Decision IDs are shown in square brackets on each element.
