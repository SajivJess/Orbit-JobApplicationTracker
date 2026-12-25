# 🛰️ ORBIT — Self-Hosted Job Search & Application Workspace

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-24%2B%20(Zero%20npm%20Deps)-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![SQLite](https://img.shields.io/badge/Database-Built--in%20node%3Asqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose%20Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)

**Zero-dependency self-hosted job tracking workspace with multi-account isolation, duplicate-safe CSV imports, and optional Gemini job discovery & cover letters.**

</div>

---

## Purpose & What Problem It Solves

Job seekers tracking openings across multiple boards (regional, remote, and international roles) quickly run into messy spreadsheets and privacy risks:

1. **Re-Import Amnesia:** Re-scraping or importing new CSV job lists normally creates duplicates or overwrites whether you already **applied** to, **saved**, or **dismissed** a role.
2. **Broken Metadata Across Markets:** Remote jobs often hide strict country residency limits, and spreadsheets mix visa-sponsored roles with local openings.
3. **Cloud Lock-In & Key Leaks:** Hosted SaaS trackers require sharing personal resumes, notes, and API credentials on third-party servers.

**ORBIT** solves all three by giving you a **self-hosted, multi-user workspace with zero runtime npm dependencies**: every user gets an isolated SQLite database and encrypted credential store, smart URL + requisition-ID deduplication preserves your past decisions forever, and optional Gemini integration adds grounded job search and PDF cover-letter drafting.

---

## Key Features

- **Three Dedicated Job Markets:** **Jobs in India** (onsite/hybrid), **Remote Jobs** (with residency restriction labels), and **Jobs Abroad**, ranked automatically by your preferred countries.
- **Persistent Duplicate-Safe CSV Imports:** Upload or paste CSVs via [orbit-import-template.csv](orbit-import-template.csv) ([CSV-FORMAT.md](CSV-FORMAT.md)). Re-importing an existing job URL or `source + company + job_id` updates public fields while preserving your status, star, notes, dates, and cover letter.
- **Full Application Pipeline:** Track opportunities across `Saved`, `Ready to apply`, `Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`, `Withdrawn`, and flagged `Not interested` reasons (`Not interested`, `Wrong listing`, `Listing unavailable`).
- **Per-User Isolation & Security:** Separate `data/users/<uuid>/orbit.sqlite` + AES-256-GCM credential encryption (`master.key`), salted `scrypt` password hashing, HttpOnly cookies, CSRF tokens, Origin checks, and IP rate limits.
- **Optional Gemini Discovery & PDF Cover Letters:** Store up to 10 encrypted Gemini keys per user in **Account & settings** (keys rotate within the active Google Cloud project, 6-hour search cache, client-side jsPDF cover-letter export). Tracking & CSV workflows run 100% offline without any API key.
- **Portable JSON/CSV Backups:** Export/restore full decision backups or CSV spreadsheets, plus automatic daily SQLite snapshots.

---

## Prerequisites & Step-by-Step Installation

Choose **either** Docker Compose **or** native Node.js (no database setup or `npm install` required).

### Option A: Docker Compose (Recommended)
**Prerequisites:** Docker Desktop (Windows/macOS) or Docker Engine + Compose (Linux).

```sh
# 1. Clone the repository
git clone https://github.com/SajivJess/Orbit.git
cd Orbit

# 2. Optional: configure domain/CORS (needed only if hosting behind a custom HTTPS domain)
cp .env.example .env

# 3. Build, run all 17 tests inside the build container, and start ORBIT
docker compose up -d --build
```
Open **http://127.0.0.1:4317**. Persistent SQLite databases live in the `orbit_data` Docker volume.

### Option B: Native Node.js 24+ (Zero Dependencies)
**Prerequisites:** Node.js **24.0.0+** *(uses Node's built-in `node:sqlite`)*.

```sh
# 1. Clone the repository
git clone https://github.com/SajivJess/Orbit.git
cd Orbit

# 2. Start directly (no npm install required)
node server.mjs
```
On Windows PowerShell, you can also start/stop in the background with:
```powershell
.\Start-ORBIT.ps1
.\Stop-ORBIT.ps1
```
Open **http://127.0.0.1:4317**. *(On Node 22.x for local development/testing only, pass `node --experimental-sqlite server.mjs`.)*

---

## Step-by-Step: How to Use ORBIT

1. **Create Your Account:**
   - Open **http://127.0.0.1:4317** and click **Create an account** (fresh installations contain no pre-seeded accounts).
   - Enter your details and a password (10–200 characters).
2. **Set Country & Role Preferences:**
   - Click **Edit preferences ↗** near the top of your workspace to rank target countries (e.g., `Germany, USA, UK`) and target graduation year.
3. **Add or Import Jobs:**
   - **CSV Bulk Import (Works Offline):** Click **↑ Import CSV**, download the standard template ([orbit-import-template.csv](orbit-import-template.csv)), paste or upload your file, click **Preview import** to inspect duplicates/preserved statuses, and click **Import valid rows**.
   - **Manual Entry:** Click **＋ Add a job** to enter a single role with its `source`, `job_id`, work mode, visa support, and apply URL.
   - **AI Discovery (Optional):** Open **Account & settings** → **Gemini connection**, add your Google Cloud project ID + Gemini API key, then click **✦ Discover jobs** to run grounded web searches.
4. **Track Applications & Generate Cover Letters:**
   - Switch between **Jobs in India**, **Remote Jobs**, and **Jobs Abroad**, and filter by track (`ADAS`, `Full Stack`, `ML`), country, or visa status.
   - Click **Applied** after submitting, add private interview notes/dates, flag unsuitable roles into **Not interested** (so future imports don't resurface them), or click **Cover letter** → **Generate draft** / **Download PDF** (fill your **Application profile** in **Account & settings** first).
5. **Back Up Your Data:**
   - Use **Download backup ↗** for a portable JSON export of decisions/notes/letters, or **↓ Export CSV** for spreadsheets.

---

## Architecture & Project Structure

- [Project Documentation & Roadmap](docs/ORBIT-Project-Documentation.md) (plus standalone [HTML version](docs/ORBIT-Project-Documentation.html) with [mobile screenshots](docs/screenshots/))
- [CSV Format Guide](CSV-FORMAT.md) & [Template](orbit-import-template.csv)

```text
Orbit/
├── server.mjs                    # Zero-dep Node.js HTTP server & static handler
├── src/
│   ├── auth.mjs                  # Salted scrypt auth, CSRF, sessions, AES-256-GCM secrets
│   ├── database.mjs              # Built-in node:sqlite schemas & daily snapshot helper
│   ├── jobs.mjs                  # Normalization, dedup aliases, CSV & backup transactions
│   └── ai.mjs                    # Gemini grounded search, queue & quota management
├── public/                       # Vanilla HTML/CSS/JS SPA + local jsPDF
├── scripts/                      # Docker migration, Netlify proxy & domain helpers
├── tests/                        # 17 automated integration/security/unit tests
├── Dockerfile & compose.yaml     # Hardened non-root read-only container setup
├── Start-ORBIT.ps1 / Stop-ORBIT.ps1
├── LICENSE                       # MIT License
└── CONTRIBUTING.md               # Contribution & test workflow
```

---

## Running Tests, Docker Management & Custom Domains

### Automated Tests
```sh
node --test tests/*.test.mjs
```
All **17 tests** verify per-user DB isolation, password/session/CSRF/Origin security, private-file blocking, persistent re-import decisions, CSV parsing, transactional restore, grounded AI filtering, project quota handling, and clean shutdown.

### Docker Operations & Custom Domains
- Stop while keeping your database volume: `docker compose down` *(never pass `-v` unless intentionally wiping data)*.
- Custom HTTPS domain (Docker): set `ORBIT_PUBLIC_ORIGIN=https://orbit.your-domain.com` in `.env` and run `docker compose up -d`.
- Custom HTTPS domain (Native Node): run `node scripts/set-domain.mjs https://orbit.your-domain.com` and restart ORBIT behind your reverse proxy or tunnel.
- Optional Netlify frontend proxy: run `node scripts/prepare-netlify.mjs https://api.your-domain.com` to build a static `netlify-site/` proxy bundle.

---

## Scope & Compliance Notes

- Email/phone verification and email password recovery are not implemented in this pilot release.
- LinkedIn auto-apply is intentionally excluded; ORBIT prepares cover letters and opens application links while keeping submission manual in compliance with LinkedIn's automation policies.

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Released under the [MIT License](LICENSE).
