# 🛰️ ORBIT — Self-Hosted Job Search & Application Workspace

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-24%2B%20(Zero%20npm%20Deps)-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![SQLite](https://img.shields.io/badge/Database-Built--in%20node%3Asqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose%20Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)

**Zero-dependency self-hosted job tracking workspace with multi-account isolation, persistent duplicate-safe CSV imports, and optional Gemini job discovery & cover letters.**

</div>

---

## Quick Start

### Option A: Docker Compose (Recommended)
Requires Docker Desktop / Docker Engine with Compose:

```sh
git clone https://github.com/SajivJess/Orbit.git
cd Orbit
docker compose up -d --build
```

Open **http://127.0.0.1:4317** and select **Create an account**. Persistent SQLite databases live in the `orbit_data` named Docker volume (no personal accounts or keys are bundled).

### Option B: Native Node.js 24+
Because ORBIT uses Node's built-in `node:sqlite`, **no `npm install` is needed**:

```sh
git clone https://github.com/SajivJess/Orbit.git
cd Orbit
node server.mjs
```

On Windows PowerShell, you can also run `.\Start-ORBIT.ps1` and `.\Stop-ORBIT.ps1`.

---

## Key Features

- **Three Job Markets:** **Jobs in India** (onsite/hybrid), **Remote Jobs** (with residency restriction tags), and **Jobs Abroad**, ranked by your ordered country preferences (e.g., `Germany, USA, UK`).
- **Duplicate-Safe CSV Import & Backup:** Upload or paste CSVs using [orbit-import-template.csv](orbit-import-template.csv) and [CSV-FORMAT.md](CSV-FORMAT.md). Re-importing an existing job URL or `source + company + job_id` updates public fields while preserving your applied status, dismissal flags, star, notes, dates, and cover letter.
- **Full Application Lifecycle:** Track roles across `Saved`, `Ready to apply`, `Applied`, `Assessment`, `Interview`, `Offer`, `Rejected`, `Withdrawn`, and flagged `Not interested` reasons (`Not interested`, `Wrong listing`, `Listing unavailable`).
- **Per-User Isolation & Security:** Separate `data/users/<uuid>/orbit.sqlite` + AES-256-GCM encryption (`master.key`), salted `scrypt` passwords, HttpOnly cookies, CSRF tokens, Origin checks, and IP rate limits.
- **Optional Gemini Discovery & Cover Letters:** Configure up to 10 encrypted Gemini keys per user in **Account & settings** (keys rotate within the active Google Cloud project, 6-hour search cache, PDF cover-letter export via bundled jsPDF). Everything except AI features works offline with zero API keys.
- **Portable Backups:** Export/restore JSON backups (preserving application decisions) or per-user CSV spreadsheets, plus automatic daily SQLite snapshots.

---

## Documentation & Architecture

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

## Domain Setup, Docker & Optional Netlify Proxy

### Docker Management
```sh
docker compose up --build -d
docker compose logs --tail=50 orbit
docker compose down   # Keeps persistent orbit_data volume (do NOT add -v)
```

To migrate an existing stopped `/data` directory into a fresh empty Docker volume:
```sh
cat scripts/migrate-docker-data.mjs | docker compose run --rm --no-deps -T -v "/path/to/data:/migration:ro" orbit node --input-type=module -
```

### Custom Domain / Reverse Proxy
- **Docker:** Copy `.env.example` to `.env`, set `ORBIT_PUBLIC_ORIGIN=https://orbit.your-domain.com`, and recreate the container (`docker compose up -d`).
- **Native Node:** Run `node scripts/set-domain.mjs https://orbit.your-domain.com` and restart ORBIT behind your reverse proxy or Cloudflare Tunnel.
- **Optional Netlify Frontend Proxy:** Run `node scripts/prepare-netlify.mjs https://api.your-domain.com` to generate a static `netlify-site/` bundle forwarding `/api/*` requests to your backend.

---

## Running Tests

```sh
node --test tests/*.test.mjs
```

All **17 tests** cover per-user DB isolation, password/session/CSRF/Origin security, private-file blocking, persistent re-import decisions, CSV parsing, transactional restore, grounded AI filtering, project quota handling, and clean shutdown (using temporary `.test-data/` directories).

---

## Scope & Compliance Notes

- Email/phone verification and email password recovery are not implemented in this pilot release (documented in [docs/ORBIT-Project-Documentation.md](docs/ORBIT-Project-Documentation.md)).
- LinkedIn auto-apply is intentionally excluded; ORBIT prepares cover letters and opens application URLs while keeping submission manual in compliance with LinkedIn's automation policies.

## Contributing & License

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Released under the [MIT License](LICENSE).
