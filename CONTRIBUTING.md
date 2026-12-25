# Contributing to ORBIT

Thank you for contributing to **ORBIT**! Keep changes clean, dependency-free, and tested before opening a pull request.

## Prerequisites

- **Node.js 24+** *(built-in `node:sqlite` — zero `npm install` needed!)*
- Or **Docker Desktop / Docker Engine** with Docker Compose

## Running Locally & Testing

1. Fork and clone the repository:
   ```sh
   git clone https://github.com/SajivJess/Orbit.git
   cd Orbit
   ```
2. Run the automated test suite:
   ```sh
   node --test tests/*.test.mjs
   ```
   *(If developing on Node 22.x before upgrading to Node 24+, run with `node --experimental-sqlite --test tests/*.test.mjs`.)*
3. Start the server locally:
   ```sh
   node server.mjs
   # or with Docker:
   docker compose up --build -d
   ```

## Guidelines

- **Zero runtime npm dependencies:** Keep the core application using built-in Node.js modules so anyone can clone and boot cleanly.
- **No secrets or personal data:** Never commit `.env`, `data/`, `*.sqlite`, or `master.key`.
- **Keep docs updated:** Update `README.md`, `CSV-FORMAT.md`, or `docs/ORBIT-Project-Documentation.md` when behavior changes.
