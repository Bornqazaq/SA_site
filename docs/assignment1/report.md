---
title: "Assignment 1: Quality Attributes"
---

::: titlepage
<div class="course">APO 3215 Software Architecture · Team assignment</div>

<h1 class="maintitle">Assignment 1<br>Quality Attributes</h1>

<div class="subtitle">Project: Master Roadmap Tracker</div>

<div class="team">
<b>Team</b><br>
Nurbek Yerbulekov<br>
Askar Alimkulov
</div>

<div class="date">December 2026</div>
:::

# 1. System overview

**Master Roadmap Tracker** is a gamified learning tracker that we are designing. Learners follow skill trees (for example Full Stack, Mobile, Security), split each skill into course modules and mark modules as done. Every completed module gives Elo points; points are scaled so that finishing a whole tree reaches level 10. The system adds streak bonuses and idle penalties, shows a shared GitHub-style activity heatmap, a 24-hour calendar with personal and shared deadlines, and a leaderboard where learners compare progress. Skills and calendar events can be shared (visible to everyone in a tree) or personal (visible only to the owner).

**Users:** Learner (tracks progress and competes), Tree owner / Admin (creates trees, modules and scoring rules).
**External systems:** Telegram Bot API (reminders, level-up messages), Monitoring (Sentry, UptimeRobot).

The target platform is serverless: a React single-page application on a CDN, an API on Cloudflare Workers, Cloudflare D1 as the main database, Workers KV as cache, Cloudflare Queues for asynchronous work and Cloudflare R2 for backups. All numbers below are target values that the architecture is designed to meet.

**Team roles:** Nurbek Yerbulekov: performance, scalability, maintainability (AD1, AD2, AD3, AD10, AD11) and the architecture diagram. Askar Alimkulov: security, availability, reliability (AD4–AD9).

# 2. Task 1. Quality attributes table

::: {.qatable}
| ID | Quality attribute (ISO/IEC 25010) and measurable target | Functional requirement | Architectural decision |
|----|---------------------|-----------------|------------------|
| AD1 | **Performance (time behaviour).** Rating page and leaderboard respond in p95 ≤ 300 ms with 1,000 concurrent users. | FR1. The user opens the Rating page and sees all learners ranked by Elo, with a level for every tree. | Precomputed leaderboard and tree snapshots stored in Workers KV (TTL 60 s). The Rating service refreshes the snapshot after every Elo change, so the API never computes rankings on read. |
| AD2 | **Performance (time behaviour).** After "mark module done" the UI updates in ≤ 100 ms; the new Elo is persisted in ≤ 2 s (p95). | FR2. The user marks a module as done and receives Elo points, streak bonuses and a heatmap update. | Optimistic UI update in the SPA plus asynchronous processing: the API stores the progress record and publishes a `ModuleCompleted` event to the progress-events queue; the Rating service calculates Elo. |
| AD3 | **Performance (resource utilisation).** First Contentful Paint ≤ 1.5 s on a 4G connection; initial JavaScript ≤ 200 KB gzip. | FR3. The user opens the skill tree page and expands a skill into its modules with an animation. | Static React SPA served from the CDN edge with route-level code splitting (Tree, Calendar, Rating, Settings are separate chunks) and 1-year immutable caching of hashed assets. |
| AD4 | **Security (authenticity).** 0 plaintext passwords stored; an IP is blocked for 10 min after 10 failed logins; session lifetime ≤ 7 days. | FR4. The user logs in with a username and password and stays signed in. | Passwords hashed with PBKDF2-SHA256 (100,000 iterations, per-user salt). Random 256-bit session token in an HttpOnly, Secure, SameSite=Strict cookie, stored only as a hash. Failed-login counters per IP in KV. |
| AD5 | **Security (confidentiality).** 0 cross-user data leaks; 100% of personal-data endpoints covered by authorization tests. | FR5. Personal skills and personal calendar events are visible only to their owner; shared skills are visible to all learners of the tree. | Server-side authorization layer in the API: the user id is always taken from the session, and every query on personal data is filtered by owner. An integration test suite calls each endpoint as user B against user A's data. |
| AD6 | **Security (integrity).** 100% of traffic over TLS 1.2+; HSTS max-age ≥ 1 year; grade A on securityheaders.com. | FR6. Progress, Elo and calendar data are sent between the browser and the server. | HTTPS only at the edge gateway (HTTP redirected to HTTPS), HSTS, Content-Security-Policy, X-Frame-Options DENY, same-origin check on every `/api/*` request and schema validation of all input. |
| AD7 | **Availability.** 99.9% monthly uptime (≤ 43 min downtime per month); failure of one server or location does not stop the service. | FR7. The user can open the tracker and record progress at any time of day. | Stateless API on Cloudflare Workers, which runs in many data centres with no single server. `GET /api/health` is checked every 60 s by UptimeRobot; errors are reported to Sentry. Atomic deploys with instant rollback. |
| AD8 | **Reliability (recoverability).** RPO ≤ 24 h, RTO ≤ 1 h; backups kept for 30 days. | FR8. Progress history, Elo history and the heatmap are never lost. | The Scheduler (Cron Trigger, daily at 03:00) exports the database to R2 backup storage with 30-day retention. D1 point-in-time restore for recent mistakes. A written restore runbook. |
| AD9 | **Reliability (fault tolerance).** ≥ 99.9% of progress and notification events processed; a failed event is retried 3 times; 0 double-counted Elo points. | FR9. Elo, streaks and idle penalties are calculated automatically; the user receives Telegram reminders. | Cloudflare Queues with 3 retries and a dead-letter queue. Consumers are idempotent: each event has an `eventId`, saved in a processed-events table in the same transaction as the Elo update. |
| AD10 | **Maintainability (modifiability).** A new tree or a new scoring rule is added by changing 1 module in ≤ 1 working day; scoring logic has ≥ 80% unit-test coverage. | FR10. The admin creates a new skill tree with its own Elo, levels and rules (for example a +150 completion bonus). | Scoring rules are isolated in a separate module as pure functions behind a `ScoringStrategy` interface (Strategy pattern). Each tree names its rule set in configuration; the Rating service only calls the strategy. |
| AD11 | **Scalability (capacity).** Growth from 2 to 10,000 users without changing the architecture; ≤ 50 ms server CPU per request; $0 hosting up to 100,000 requests per day. | FR11. New learners (friends, classmates) can be added and join shared trees. | Stateless serverless API with horizontal auto-scaling. Shared state lives only in D1, KV and queues; read-heavy data is served from cache. |
:::

The table covers 6 different quality attributes: performance (AD1–AD3), security (AD4–AD6), availability (AD7), reliability (AD8, AD9), maintainability (AD10) and scalability (AD11).

# 3. Task 2. Explanation of decisions

### AD1. Leaderboard cache in KV (performance, p95 ≤ 300 ms)

**Why.** The Rating page is the start page of the system, so it is opened on almost every visit. Building the ranking needs the progress of every learner in every tree, plus Elo, level and today's activity. If this is calculated on each request, the work grows with the number of users and trees.
**How it achieves the number.** The Rating service writes a ready leaderboard snapshot to Workers KV after every Elo change. The API answers the Rating page with a single key read at the edge instead of many database queries and calculations. Because the expensive work is moved off the request path, the response time no longer depends on the number of users, which keeps p95 under 300 ms at 1,000 concurrent users. The 60-second TTL limits how stale a ranking can be.
**Alternatives.** Calculating the ranking on every request is the simplest option, but its cost grows with users and trees. A materialised table in D1 still needs a database round trip on every read. Redis would need a separate paid server, which does not fit the serverless platform.

### AD2. Optimistic UI and asynchronous Elo (performance, ≤ 100 ms / ≤ 2 s)

**Why.** Marking a module as done is the most frequent action in the system. One click triggers Elo points, streak and daily bonuses, a heatmap update and sometimes a level-up message. If all of this runs inside one request, the user waits for several writes before seeing the result.
**How it achieves the number.** The SPA shows the module as done and the expected points immediately from local state, without waiting for the network, so the UI reacts in under 100 ms. The API only stores the progress record and puts a `ModuleCompleted` event into the queue. The Rating service reads events in small batches and writes the new Elo within about a second, which meets the 2 s target. If the API rejects the action, the UI rolls back.
**Alternatives.** Synchronous calculation inside the API is simpler, but the latency adds up and a failure in notifications would fail the user's action. Calculating Elo only on the client is fast, but users could fake their points, which is unacceptable in a competitive ranking.

### AD3. Static SPA on CDN with code splitting (performance, FCP ≤ 1.5 s)

**Why.** Learners often open the tracker from a phone several times a day. The tree page has animations and many technology logos, so the JavaScript bundle tends to grow as new pages appear.
**How it achieves the number.** The built files are served from the CDN edge closest to the user, so the network round trip is short. Route-level code splitting loads only the application shell and the current page; Calendar, Rating and Settings are loaded when opened. This keeps the initial JavaScript under 200 KB gzip, which a 4G connection downloads in well under a second, leaving time for parsing and rendering within the 1.5 s FCP budget. Hashed files are cached for one year, so repeat visits download almost nothing.
**Alternatives.** Server-side rendering would need a running Node server and give little benefit, because all content is personal and behind a login. A single bundle is simpler, but every new page would make the first load slower.

### AD4. Password hashing, secure session cookie and login rate limit (security)

**Why.** An account contains personal progress and a place in the ranking. A stolen account would allow someone to change another learner's results, which breaks trust in the competition.
**How it achieves the number.** Passwords are stored only as PBKDF2-SHA256 hashes with 100,000 iterations and a unique salt, so the database holds 0 plaintext passwords and every guess is expensive. After 10 failed attempts from one IP, logins are blocked for 10 minutes, which limits online guessing to about 1,440 attempts per day. The session token is random, stored only as a hash, and sent in an HttpOnly cookie that JavaScript cannot read; Secure and SameSite=Strict protect it from interception and CSRF. The cookie expires after 7 days.
**Alternatives.** Argon2 and bcrypt are stronger against GPU attacks, but they are not available in the Workers WebCrypto API and would exceed the CPU limit. JWT in localStorage can be stolen by XSS and cannot be revoked on logout. Google OAuth adds an external dependency that a small closed group does not need.

### AD5. Server-side owner authorization (security, 0 cross-user leaks)

**Why.** The system mixes shared data (skills and deadlines visible to everyone in a tree) with personal data (personal skills and events visible only to the owner). Broken access control is the first item in the OWASP Top 10, so this boundary must be enforced reliably.
**How it achieves the number.** The API never trusts a user id from the request body or URL; it always takes it from the server-side session. The data access layer adds an owner filter to every query on personal data, so another user's records cannot be selected even by a crafted request. An integration test suite calls every personal-data endpoint as user B against user A's data and expects an empty result or 403. Running these tests on every change gives 100% endpoint coverage and keeps leaks at 0.
**Alternatives.** Hiding personal items only in the UI is trivial to bypass with a direct API call. A separate database for every user gives strong isolation, but it makes shared trees and the common ranking complex and multiplies migrations.

### AD6. HTTPS only, security headers and input validation (security, 100% TLS)

**Why.** Session cookies and progress data travel over the internet, often through public Wi-Fi at the university, and the SPA loads content created by other users (shared skills, event titles).
**How it achieves the number.** The edge gateway terminates TLS and redirects every HTTP request to HTTPS. HSTS with a one-year max-age tells the browser never to use plain HTTP for the domain again, so 100% of traffic is encrypted. Content-Security-Policy allows scripts only from our own origin, which blocks injected scripts, and X-Frame-Options DENY prevents clickjacking. The API rejects requests from other origins and validates every body against a schema. Together these headers give grade A on securityheaders.com.
**Alternatives.** TLS without HSTS still allows the first request to be downgraded by SSL stripping. A CORS allow-list was not needed, because the SPA and the API share one origin. A separate web application firewall product would add cost without covering more cases for our traffic.

### AD7. Stateless serverless API with health monitoring (availability, 99.9%)

**Why.** Learners record progress at any time, including late at night. Streak bonuses and idle penalties depend on daily activity, so downtime directly costs users points and is very visible.
**How it achieves the number.** The API keeps no state between requests and runs on Cloudflare Workers in many data centres. If one machine or location fails, requests are served by another, so there is no single point of failure. A deploy switches versions atomically and can be rolled back instantly, so updates cause no downtime. UptimeRobot calls `/api/health` every 60 seconds and Sentry reports errors, so a problem is detected within about two minutes. Fast detection and recovery keep total downtime within the 43 minutes per month allowed by 99.9%.
**Alternatives.** A single VPS with Node.js is simple, but it is a single point of failure and every restart during an update counts as downtime. Two servers behind a load balancer can reach 99.9%, but they cost money and need regular maintenance work from a student team.

### AD8. Daily backups to R2 and point-in-time restore (reliability, RPO ≤ 24 h, RTO ≤ 1 h)

**Why.** Progress history, Elo history and the heatmap are the main value of the system; losing them would erase months of motivation. Data can be lost through a platform failure, a bad migration or a mistaken delete.
**How it achieves the number.** The Scheduler runs every day at 03:00 and exports the whole database to R2 storage. Because a copy exists for every day, at most 24 hours of data can be lost (RPO). Dumps are kept for 30 days. For recent mistakes, D1 point-in-time restore returns the database to a moment before the error. A written runbook (create a database, import the dump, switch the binding) is short and rehearsed, so recovery fits within one hour (RTO).
**Alternatives.** Manual export by users depends on people remembering to do it. Real-time replication to a second database gives an RPO close to zero, but its complexity and cost are not justified for progress data, where losing at most one day is acceptable.

### AD9. Queues with retries, dead-letter queue and idempotent consumers (reliability)

**Why.** Elo, streaks, idle penalties and Telegram reminders are processed in the background, and the Telegram API can be temporarily unavailable. A lost event means a wrong Elo; a duplicated event means double points. Both are visible in a competitive ranking.
**How it achieves the number.** Events are written to Cloudflare Queues, which deliver every message at least once. If processing fails, the consumer retries up to 3 times with a delay; after that the message goes to a dead-letter queue for manual review, so no event is lost silently. Each event carries an `eventId`; the consumer saves it in a processed-events table in the same transaction as the Elo update, so a repeated delivery is ignored. This gives ≥ 99.9% processed events and 0 double-counted points.
**Alternatives.** Calling Telegram directly from the API would make a user action fail whenever Telegram is down. An exactly-once broker such as Kafka with transactions needs a server cluster, which is too heavy for this system.

### AD10. Pluggable scoring strategies (maintainability, 1 module, ≤ 1 day)

**Why.** Scoring rules are the core of the product and change often: bonus values, streak caps, idle penalties, the completion bonus and rules that differ between trees. This is also the part where a mistake is most visible to users.
**How it achieves the number.** All rules are pure functions behind a `ScoringStrategy` interface in a separate module. Each tree names its rule set in configuration, and the Rating service only calls the strategy. Adding a new tree or rule means one new strategy file and one configuration entry, without touching the API, database or UI, so it fits in one working day. Pure functions are easy to test without a database, which makes the 80% coverage target realistic and enforceable in CI.
**Alternatives.** Hard-coded if/else rules inside the Rating service are faster to write at first, but every change would touch the core and risk breaking other trees. A rule engine with a custom language editable in the UI is very flexible, but too complex for a two-person team.

### AD11. Stateless horizontal auto-scaling (scalability, 2 → 10,000 users)

**Why.** The system starts with a small group of learners, but it should be open to classmates and possibly a whole course without a redesign. The hosting budget is close to zero.
**How it achieves the number.** The API keeps no data in memory between requests; all shared state is in D1, KV and the queues. Because of this, the platform can start as many instances as needed automatically, and growth from 2 to 10,000 users does not require changing the architecture. Read-heavy data such as the leaderboard comes from the cache, which keeps server CPU per request under 50 ms. The free tier covers up to 100,000 requests per day, so hosting stays at $0 at the expected load.
**Alternatives.** A VPS that scales vertically needs manual resizing, costs money and still has a single point of failure. Kubernetes with autoscaling would work, but it is over-engineering for the size of this system and team.

# 4. Task 3. High-level architecture diagram (C4 Container)

The diagram is written in PlantUML (C4-PlantUML). Decision IDs from Task 1 are shown in square brackets on the elements where they are applied; the note in the top-right corner explains the IDs, and the legend in the bottom-right corner explains the element types.

![C4 Container diagram of Master Roadmap Tracker](c4-container.svg){.diagram}

**Main flows**

1. The learner opens the site through the edge gateway (HTTPS); the gateway serves the cached SPA bundle (AD3, AD6).
2. The SPA calls the API with JSON over HTTPS and a session cookie (AD4, AD5).
3. When a module is completed, the API stores the progress and publishes a `ModuleCompleted` event; the Rating service consumes it, updates Elo in D1 and refreshes the leaderboard in KV (AD1, AD2, AD9).
4. The Scheduler applies daily idle penalties, sends reminders through the notifications queue and stores daily backups in R2 (AD8, AD9).
5. The Notification service sends messages to the Telegram Bot API; monitoring checks `/api/health` every 60 seconds (AD7).
