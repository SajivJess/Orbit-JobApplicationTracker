# ORBIT — Project Documentation and Roadmap

**Version:** 2.0.0  
**Status date:** 23 October 2026  
**Current address:** http://127.0.0.1:4317  
**Project root:** `./` (Repository Root)

This document describes the application that exists today, its deployment, how to use and maintain it, and the next stages discussed for the project. Items labelled planned or proposed are not implemented features. No passwords or API keys are included in this document.

## 1. What ORBIT is

ORBIT is a personal job-search and application-tracking workspace with support for multiple independent users. It brings together job discovery, CSV imports, application decisions, notes, and cover-letter preparation.

Its central promise is continuity: importing a listing again should update its details without making you apply to a job you already handled. Applied, rejected and dismissed jobs retain their decisions when recognized on a later import.

The project began as a static website intended for Netlify. It now has a real backend and persistent databases, runs inside Docker, and can later move to a server. The name remains **ORBIT**.

The currently running frontend uses HTML, CSS and JavaScript. The backend uses Node.js and SQLite. React, FastAPI and PostgreSQL were discussed as possible technologies earlier, but they are not the stack implemented here.

## 2. Current delivery status

| Capability | Current status |
| --- | --- |
| Three job markets: India, Remote, Abroad | Implemented |
| Country preferences and search filters | Implemented |
| Signup, login and separate user workspaces | Implemented |
| Applied, saved, rejected and dismissed job tracking | Implemented |
| Persistent duplicate recognition | Implemented, subject to stable identifiers |
| CSV preview and import | Implemented |
| Manual job entry | Implemented |
| Job notes, dates, history and cover-letter storage | Implemented |
| Gemini discovery and cover-letter generation | Implemented; live provider test still pending |
| Up to ten encrypted Gemini credentials per user | Implemented |
| CSV export, JSON backup and merge restore | Implemented |
| Docker deployment in a local environment | Running and healthy |
| Automated checks | 17 tests passed in the Linux Docker build |
| Mobile screenshots | Captured from the running application at 390 × 844 CSS pixels |
| Public URL | Not active; automated tunnel startup was blocked |
| Custom domain | Not connected; hostname and DNS details still needed |
| Netlify frontend | Preparation helper included; not deployed or verified end to end |
| Email or phone ownership verification | Deferred; accounts are explicitly unverified |
| Email password recovery | Not implemented |
| LinkedIn automatic applications | Not implemented |
| Scheduled job collection | Not implemented |

## 3. Where everything is stored and running

| Item | Location or identifier |
| --- | --- |
| Source code, configuration and documentation | `./` |
| Portable project ZIP | `orbit-release.zip` |
| Docker Desktop application | `Docker Desktop / Docker Engine` |
| Docker CLI | `docker (on PATH)` |
| Docker CLI configuration | `~/.docker` |
| Docker virtual disk | `Docker WSL2 / volume storage` |
| Running container | `orbit-orbit-1` |
| Application image | `orbit-orbit:latest` |
| Persistent Docker volume | `orbit_orbit_data` |
| Data directory inside the container | `/data` |
| Original native database, retained after migration | `./data` |
| Documentation and mobile screenshots | `./docs` |

Docker runs a Linux environment through WSL 2 on this Windows laptop. ORBIT runs inside that environment. The web port is mapped to **127.0.0.1:4317**, so it is available on the laptop but is not currently exposed to the Internet.

The live databases are in the Docker volume. The original Windows `data` folder is a retained migration copy and does not automatically receive updates made in Docker. Do not replace the live volume with that older copy after users have started making changes.

Docker container filesystems and persistent volumes are managed cleanly inside the Docker volume (`orbit_data`).

## 4. Architecture and data flow

```text
Browser on laptop
    |
    | http://127.0.0.1:4317
    v
Docker container: orbit-orbit-1
    |
    +-- Frontend: HTML + CSS + JavaScript
    +-- Node.js HTTP API
    +-- Account authentication and sessions
    +-- Per-user job import and tracking
    +-- Per-user AI task queue
    |
    +-- /data/accounts.sqlite
    +-- /data/users/<user UUID>/orbit.sqlite
    +-- /data/users/<user UUID>/master.key
    +-- Database snapshots under backups/
    |
    +-- Optional outbound Gemini API requests

Persistent storage: Docker volume orbit_orbit_data
Physical storage: Docker virtual disk on E:
```

The frontend requests data from `/api/...` on the same origin. The server reads the session cookie, identifies the account, and selects that account's database. Job and settings requests do not take a client-selected user ID as their storage scope.

Tracking and CSV import work without Gemini. AI is an optional network service used only when an AI task is requested. The application does not need an external database service.

## 5. Job markets and preferences

### Jobs in India

Contains non-remote listings whose country includes India. This includes onsite and hybrid roles. A listing marked Unknown work mode is classified using its country, so the user should review incomplete location information.

### Remote Jobs — India and abroad

Contains listings explicitly marked Remote, regardless of the employer's country. The `remote_eligibility` field records restrictions such as India only, UK residents only, or worldwide when supported by the listing. Remote work does not establish that every user is eligible.

### Jobs Abroad

Contains non-remote listings outside India. Country preferences rank the results. Visa information is displayed separately.

### Country preferences

Users can specify an ordered list such as `Germany, USA, UK`. The preference list changes ordering and is included in AI search instructions. It does not hide other countries. Use the country filter to narrow a search.

The current role tracks are **ADAS**, **Full Stack**, and **ML**, retained from the original app. Broader or user-defined role categories are a possible future extension.

## 6. Application tracking and rejection handling

Within each market, the interface offers Discover, Saved, Applications, Not interested, and All history views.

| Stored status | Meaning |
| --- | --- |
| New | Newly imported or explicitly restored; eligible for Discover |
| Saved | A role to revisit |
| Ready to apply | Prepared for application |
| Applied | Application submitted by the user |
| Assessment | Assessment stage |
| Interview | Interview stage |
| Offer | Offer received |
| Rejected | Application rejected |
| Withdrawn | Application withdrawn |
| Not interested | Dismissed or flagged listing |

The **Applied** checkbox changes the status after you submit an application. ORBIT does not detect submission automatically. The status dropdown supports the other stages.

The flag control offers three reasons:

- **Not interested:** the role is unsuitable or unwanted.
- **Wrong listing:** the imported information or listing is incorrect.
- **Listing unavailable:** the vacancy is closed or its link is no longer usable.

All three move the record into Not interested. The record is retained so a later import can recognize it. An explicit Restore action returns it to New. Rejected and Withdrawn application statuses also remain out of Discover.

Users can save private notes, application dates, follow-up dates and cover letters. An event history records imports and tracked edits such as status changes. Follow-up dates are stored; reminder notifications are not implemented. A star acts as a bookmark, and starred jobs can appear in Saved even when their status has changed.

## 7. How duplicate prevention works

Every recognized listing receives an internal UUID. ORBIT stores hashed identity aliases derived from:

1. Its canonical application URL.
2. Its source, company and requisition/job ID, when an ID is supplied.

URL normalization removes fragments, common tracking parameters and superficial URL differences. LinkedIn job-view links are normalized around their numeric job ID. Meaningful requisition query parameters are preserved.

If an incoming identity matches an existing record, ORBIT updates public listing details while keeping the user's status, dismissal reason, star, private notes, application dates and cover letter. Older URL aliases are retained when a stable job ID connects an updated URL to the same record.

Example:

```text
Day 1: Import job ABC-101 -> New
Day 2: Mark it Applied -> Applications
Day 7: Import ABC-101 again with updated salary -> Still Applied
Day 8: Import a dismissed job again -> Still Not interested
```

Conflicting identifiers that point to different existing records cause the import transaction to fail instead of silently combining records. A similar company/title/location/country combination without an exact identity match can receive a possible-duplicate flag.

**Limit:** if both the URL and stable identifiers change, automatic identity is uncertain. Similarity warnings require review; ORBIT does not guarantee perfect recognition across unrelated job boards. Keep source names and requisition IDs consistent across scrapes.

## 8. CSV input format

Use UTF-8 CSV with this header:

```csv
source,job_id,company,title,category,work_mode,remote_eligibility,location,country,salary,visa_support,resume,apply_url,posted_date,deadline,notes
```

| Field | Rules |
| --- | --- |
| source | Stable employer or board name; defaults to import |
| job_id | Requisition ID; strongly recommended |
| company | Required |
| title | Required |
| category | Required: ADAS, Full Stack, or ML |
| work_mode | Remote, Hybrid, Onsite, or Unknown |
| remote_eligibility | Residency restrictions; do not assume worldwide |
| location | City, region or Remote |
| country | Required for non-remote listings |
| salary | Free text with currency and period; unknown is acceptable |
| visa_support | Confirmed, Conditional, Unknown, or No |
| resume | Resume-version label, not an uploaded resume file |
| apply_url | Required individual HTTP(S) job URL |
| posted_date | YYYY-MM-DD or blank |
| deadline | YYYY-MM-DD or blank |
| notes | Requirements and evidence details |

Optional `evidence_url` and `verification` columns are supported. Quote fields containing commas or line breaks; double embedded quotation marks. The parser supports quoted multiline text and a UTF-8 byte-order mark.

Import workflow:

1. Download the template or use `orbit-import-template.csv` in the project root.
2. Fill it with real listings or export a collector's results in the same format.
3. Open Import CSV and upload or paste the content.
4. Preview added/updated records, preserved decisions, possible duplicates and invalid rows.
5. Select Import valid rows.

The limit is 5,000 jobs per import. The UI limits upload files to 6 MB; the server limits JSON request bodies to 8 MB. CSV status fields do not overwrite existing application decisions. Use an ORBIT JSON backup to transfer saved application states.

See [CSV-FORMAT.md](../CSV-FORMAT.md) for illustrative rows and a reusable collector prompt.

## 9. Accounts and separation between users

Signup collects full name, email, international phone number, password, college/office and location. Email and phone identifiers must be unique. Login accepts an email or phone number; the retained original account also supports its username.

Passwords must contain 10–200 characters and are stored as salted scrypt hashes. Sessions use random tokens, with token hashes stored in the account database. Cookies are HttpOnly and SameSite=Lax, expire after 12 hours, and receive Secure when accessed through the configured HTTPS public hostname. Write requests require an allowed Origin and a CSRF token.

Account edits require the current password. Password changes invalidate that user's sessions. Login has a failed-attempt limit and signup has an hourly attempt limit. These currently use the connecting IP, so users behind a tunnel can share the proxy's limit; a trusted-proxy client-IP strategy is needed before wider rollout.

Each account has its own jobs, private notes, application profile, preferences, task queue, search cache and saved API credentials. Requests are scoped by the authenticated session. The browser also discards stale responses from a previous account after a session switch.

**Deferred:** email verification, SMS verification, email password reset, MFA, account deletion and administrative account management. Email and phone currently identify an account but do not prove ownership. The existing username account can complete its profile in Account & settings.

This is application-level separation. The laptop/server administrator can access the underlying database files. SQLite data is not encrypted at rest. It is not a separate operating-system sandbox for each user.

## 10. Gemini integration

### Discovery

The Discover jobs form supports market, keywords, country filter, track, visa preference, posting-date window, graduation/target year, result count and a fresh-search option.

The backend requests Google Search grounding, parses a JSON list of leads, validates fields and filters results before importing them. It requires grounding sources and an evidence URL on accepted jobs, and excludes unknown or out-of-window posting dates. The server enforces market, country, category, visa-value and date filters. Some suitability judgments remain dependent on the model and need human review.

Each request adds at most 25 candidates before filtering. It may return fewer or zero. This is a search for leads, not an exhaustive feed of all openings. Sources and search suggestions are displayed for review. A source link does not prove that an individual opening is still available or that visa eligibility is correct.

Successful identical searches are cached for six hours. Fresh search bypasses that cache. One AI task runs at a time per account, with a maximum of five queued/running tasks. A request has a two-minute timeout. Tasks interrupted by restart are marked failed when the account context is reopened; queued work resumes when that account is accessed.

### Credentials and quota handling

Each user may store up to ten credentials, labelled with their actual Google Cloud project IDs. Keys are encrypted with AES-256-GCM in that user's database; the local encryption key is stored in the user's data directory. The frontend receives only masked credential summaries.

Normal requests rotate keys inside the active project. A quota response pauses every key in that project rather than switching to another project automatically. Adding keys from one project does not multiply its quota: [Google applies Gemini rate limits per project, not per API key](https://ai.google.dev/gemini-api/docs/rate-limits).

The model is configurable, with `gemini-2.5-flash` as the current default. Live generation requires a fresh valid credential and a model supporting the requested tools. No live paid/API test has been completed in this implementation session; automated tests use mocked responses.

The exposed key in the original static site was not copied. It should be revoked separately in the provider account. Never put a new key in frontend source or the release ZIP.

### Cover letters

Users save their applicant facts, skills, education and writing preferences, then request a draft for a selected job. The prompt instructs Gemini to use supplied facts and avoid invented achievements. The user can edit, save and download the draft as PDF.

This is drafting assistance, not a factual guarantee. Review the letter before submission. The current PDF uses a built-in Latin font; non-Latin scripts may not render correctly. Resume upload, parsing, ATS scoring and resume rewriting are not implemented.

Invoking AI sends the relevant profile, job and search details to Google. Ordinary tracking and CSV actions stay in the local application.

## 11. Database and backend reference

| Database/table | Purpose |
| --- | --- |
| accounts.sqlite / users | Account identifiers, profile fields, password hashes and verification flag |
| accounts.sqlite / sessions | Hashed session tokens, user binding, CSRF tokens and expiry |
| accounts.sqlite / login_attempts, signup_attempts | Authentication rate limits |
| Per-user orbit.sqlite / jobs | Listing data and application state |
| Per-user orbit.sqlite / aliases | Persistent deduplication identities |
| Per-user orbit.sqlite / history | Job event entries |
| Per-user orbit.sqlite / settings | Profile, preferences, encrypted keys and AI options |
| Per-user orbit.sqlite / tasks | AI queue and task results |
| Per-user orbit.sqlite / cache | Cached discovery responses |

SQLite uses WAL mode, foreign-key enforcement and a busy timeout. Imports and restores use transactions. JSON restore validates records and rolls back the whole operation on invalid or conflicting identifiers. Existing decisions win when merging into an account that already knows a job.

| Endpoint | Purpose |
| --- | --- |
| GET /api/health | Public health response |
| POST /api/signup, /api/login | Create an account or sign in |
| GET /api/session | Check the current session |
| POST /api/logout | End the session |
| POST /api/account, /api/password | Edit account details or change password |
| GET /api/jobs | List the authenticated user's jobs |
| POST /api/jobs | Add or update an imported listing |
| PATCH /api/jobs/:id | Change tracking state, notes, dates or letter |
| GET /api/jobs/:id/history | Read job events |
| POST /api/import | Preview or commit CSV/JSON job rows |
| GET /api/template | Download CSV header template |
| GET /api/export/csv | Export the user's jobs |
| GET /api/export/backup | Export a portable JSON backup |
| POST /api/restore | Merge a JSON backup |
| GET /api/settings | Read private account settings |
| POST /api/settings | Update profile, preferences or AI settings |
| GET /api/tasks | Read recent AI tasks |
| POST /api/tasks | Queue search or cover-letter work |

Private routes require authentication. Write routes also require CSRF and Origin validation. Static files are served from an explicit allowlist; database, configuration and backend source paths are not exposed as static downloads.

## 12. Source-code map

| File or directory | Responsibility |
| --- | --- |
| server.mjs | HTTP server, routes, session enforcement and per-user contexts |
| src/auth.mjs | Accounts, passwords, sessions and credential encryption |
| src/database.mjs | SQLite schemas, settings and snapshot helper |
| src/jobs.mjs | Validation, CSV, identities, imports and tracking updates |
| src/ai.mjs | Gemini requests, queue, caching and quota behavior |
| public/index.html | Page and dialog structure |
| public/style.css | Desktop and mobile layout |
| public/app.js | UI behavior and API requests |
| public/jspdf.umd.min.js | Local PDF-generation library |
| Dockerfile | Test/build stage and non-root runtime image |
| compose.yaml | Container, local port mapping and persistent volume |
| scripts/migrate-docker-data.mjs | Copy a stopped database into an empty volume |
| scripts/prepare-netlify.mjs | Generate static frontend files and API proxy rules |
| scripts/set-domain.mjs | Set the public origin for a native Node installation |
| Start-ORBIT.ps1 / Stop-ORBIT.ps1 | Alternative native Node launch/stop helpers |
| tests/ | Jobs, authentication, isolation, AI and stale-response tests |

The Node backend has no npm package dependencies. The Docker image pins a Node 24 runtime. Database files, logs, environment secrets and test data are excluded from the portable source package.

## 13. Running and maintaining the Docker deployment

Open a terminal in the repository root (`docker` must be on your PATH).

```powershell
docker compose ps
docker compose logs --tail=50 orbit
docker compose stop
docker compose start
```

To build and apply source changes:

```powershell
docker compose up --build -d --wait
```

Docker must be running first. Editing local source files does not modify an already-built Docker image; rebuild to apply code changes. `restart: unless-stopped` restarts ORBIT when Docker's engine starts, except when the container was explicitly stopped. Docker Desktop startup and laptop sleep still affect availability.

The container runs as the non-root node user, uses a read-only application filesystem, drops capabilities and has a writable persistent data volume. Its built-in health check requests `/api/health`.

`docker compose down` removes the container and network but retains the named volume. Adding `--volumes` or `-v` removes persistent data and is not part of the normal shutdown procedure.

Do not start the native Node copy at the same time on port 4317. The native launcher detects an already-serving ORBIT instance and avoids starting another one.

## 14. Backup, restore and migration

### Per-user exports

- CSV exports are suitable for spreadsheets and review.
- JSON backups preserve job identities, tracking state, private notes and cover letters; they also contain the exported applicant profile.
- JSON backups omit API keys, account passwords, sessions, preferences, event-history rows and AI tasks.
- The current restore code merges jobs and preserves existing decisions. It restores the profile only when the destination profile is empty; a newly signed-up account already has a basic profile, so review/copy profile fields separately when needed.

### Automatic snapshots

Each database gets a first-access snapshot for the day, with hourly checks. A snapshot already present for that date is not continuously rewritten. Account and per-user snapshots are separate files and are not a coordinated point-in-time backup of the whole installation. They do not include master keys.

### Full installation backup

For the running Docker deployment, stop ORBIT, copy `/data` from the stopped container to a **new private folder**, then restart it:

```powershell
docker compose stop
docker cp orbit-orbit-1:/data /path/to/orbit-private-backup
docker compose start
```

Choose a fresh destination name each time. Protect the backup: it contains account records, job data and keys that can decrypt saved API credentials. Do not publish it or include it in the source ZIP.

### Move to a future server

1. Copy the source package to a server with Docker and Compose.
2. Take and securely transfer a full stopped-data backup if accounts/history must move.
3. Build the image.
4. Mount the backup read-only at `/migration` and run the migration helper against an empty volume.
5. Configure the server's HTTPS public origin.
6. Start Compose and verify health, login, account separation and imported history.

A fresh deployment without migrated data starts with no default account. Users sign up normally. The Dockerfile packages the software; it does not embed private databases or secrets. Persistent data must be backed up and migrated separately.

## 15. Public access, domain and Netlify

The app is currently local. Two automated attempts to start a temporary public tunnel were rejected by the execution approval system with “blocked by policy.” No more specific reason was provided and no public URL was created. This was not a failure of the ORBIT container.

The intended temporary route is HTTPS tunnel -> host localhost port -> ORBIT. For a stable public address, the intended route uses the user's domain and a named tunnel or reverse proxy. Host and Origin allowlists must match the actual address so authentication and Secure cookies work correctly.

For the active Docker deployment, domain configuration belongs in Compose's `.env` through `ORBIT_PUBLIC_ORIGIN`, followed by container recreation. `scripts/set-domain.mjs` edits the old/native Windows data configuration and does not update the running Docker volume.

Netlify remains an optional frontend deployment. The preparation helper creates static assets and `/api/*` proxy rules. The laptop still runs the backend and database. The actual backend hostname and allowed frontend origin must be configured, and login/cookie behavior must be tested through the deployed proxy. No Netlify deployment or custom-domain connection has been completed.

## 16. What has been verified

- Docker Desktop and WSL 2 are running; the ORBIT container reports healthy.
- The local HTML page and health API return successful responses.
- The existing account survived migration from native Node storage into the Docker volume.
- All 17 automated tests passed in the Linux Docker build.
- Tests cover user separation, private-file blocking, CSRF/Origin checks, password/session behavior, reimported decisions, dismissal reasons, CSV parsing, transactional rollback, stale frontend responses, AI result filtering, quota cooldown and shutdown.
- Earlier UI checks covered signup, CSV preview/import, market navigation and dismissal.
- Current mobile capture verified login, the empty dashboard, signup layout and the discovery dialog at 390 × 844. No browser error/warning entries were reported during that capture.

These are responsive browser screenshots, not a physical-phone certification. Long names, large datasets, every phone size, accessibility with assistive technology, production load, live email delivery, public proxy login and live Gemini searches still need dedicated verification.

## 17. Mobile UI screenshots

The account currently has zero jobs. The screenshots show the real empty state; no fictional openings were added for presentation.

### Login

![ORBIT mobile login](screenshots/mobile-login.jpg)

### Dashboard — first screen

![ORBIT mobile dashboard](screenshots/mobile-dashboard-top.jpg)

### Full dashboard

![ORBIT full mobile dashboard](screenshots/mobile-dashboard.jpg)

### Signup

![ORBIT mobile signup](screenshots/mobile-signup.jpg)

### Discovery form — visible first screen

![ORBIT mobile discovery controls](screenshots/mobile-discovery.jpg)

The discovery dialog scrolls internally to its remaining controls and submit button. Mobile improvements such as a more compact account menu, easier access to export/backup controls and testing with populated job cards remain worthwhile follow-up work.

## 18. Planned next steps from our discussion

### Phase 1 — Make the current app usable remotely

**Work:** establish a permitted public access route, receive the domain/DNS details, configure the public origin, and test login from a separate device. Preserve the existing authentication controls.

**Done when:** the real public URL opens, signup/login/logout work through HTTPS, private APIs remain protected, and the reconnect/restart behavior is documented. A stable domain should not depend on copying a new temporary URL after each tunnel restart.

### Phase 2 — Activate and validate live AI

**Work:** add a fresh Gemini credential in Settings, confirm its project and model, run small India/remote/abroad searches, inspect job evidence and verify that known applied/dismissed jobs stay suppressed.

**Done when:** successful live search and cover-letter tasks are demonstrated, quota failures are understandable, and results are reviewed for real availability, residency restrictions and sponsorship claims. No assumption that ten keys provide ten times the quota.

### Phase 3 — Complete verification and recovery

Email verification was explicitly deferred. Implement verification links or codes, expiry and single-use handling, resend limits, email-change verification and password recovery. Choose an email provider and configure its domain records. Decide separately whether phone verification is required.

**Done when:** users can prove email ownership and recover access without an administrator manually editing databases. Unverified accounts must have clearly defined behavior. A broader launch also needs an account deletion/export policy and a review of proxy-aware rate limits.

### Phase 4 — Application assistance

LinkedIn auto-apply was requested for discussion, but it is not part of the running app. ORBIT currently opens application links, helps draft letters, and records the status the user selects.

Any future supported form-filling integration needs a defined source, supported field types, resume/document handling and a final user review step. It should not claim that submitting arbitrary LinkedIn applications is already supported. LinkedIn [prohibits unauthorized third-party automation on its website](https://www.linkedin.com/help/linkedin/answer/a1341543).

**Done when:** a permitted workflow can prepare a supported application, explain unknown fields, present a reviewable result and record the user's confirmed outcome. Fully automatic submission across all sites is not a committed capability.

### Phase 5 — Move to a dedicated server when ready

Deploy the same Docker application on a server, migrate the complete data volume securely, connect the stable domain, and add backup/restore operations and uptime monitoring. Revisit SQLite and per-user connections if measured scale requires a database change; PostgreSQL is a possible future choice, not a current dependency.

**Done when:** the service no longer depends in a local environment remaining awake, backups can be restored successfully, and concurrent-user behavior is measured. Docker portability alone does not complete production operations.

## 19. Proposed improvements, not yet committed

| Proposal | What it would simplify | Important dependency |
| --- | --- | --- |
| Scheduled authorized job feeds | Fewer repeated manual imports | Source terms, job IDs, scheduler and source failure handling |
| More role categories and saved searches | Better fit beyond the original three tracks | User-editable taxonomy and filter design |
| Profile-to-job matching with explanations | Faster shortlisting | Structured skills/experience and reviewable matching reasons |
| Resume upload and version management | Easier preparation for each role | Private file storage, parser and document checks |
| Follow-up reminders | Fewer missed dates | Notification preferences, delivery service and scheduler |
| Application email import | Less manual status entry | Explicit mailbox connection and data-minimization choices |
| Listing freshness checks | Fewer dead application links | Permitted source checks and reliable availability signals |
| Mobile navigation and accessibility pass | Easier everyday phone use | Testing with real data, small screens and assistive tools |
| User-controlled data deletion | Clear account lifecycle | Retention policy and duplicate-history implications |
| Operational monitoring and restore drills | More reliable hosting | Server deployment, alerting and private backup storage |
| Admin tools, billing and product analytics | Future commercial operation | Separate product decisions; not needed for current personal use |

No dates or spending commitments have been assigned to these proposals.

## 20. Immediate handoff checklist

1. Use ORBIT locally now and complete the applicant profile.
2. Import a small real CSV and confirm that applied/dismissed decisions survive a repeat import.
3. Add a fresh Gemini key in Settings when ready; do not send it in a shared document.
4. Provide the desired hostname and DNS provider for the domain stage.
5. Resolve the public tunnel execution restriction or arrange an approved deployment route.
6. Choose the verification email service before implementing email verification/recovery.
7. Keep the full Docker data backup separate from the source ZIP.

**Related files:** [Setup guide](../README.md), [CSV format](../CSV-FORMAT.md), [CSV template](../orbit-import-template.csv), [Docker configuration](../compose.yaml).
