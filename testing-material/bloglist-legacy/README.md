# Bloglist Legacy ("Bloglist, Two Years Later")

A brownfield **Full-Stack TypeScript** application (Express 5 + `node:sqlite` backend, shared Zod schemas, React 19 + Vite frontend, and Playwright E2E) based on Full Stack Open Parts 4–5, after two years of unguided coding-agent ("AI slop") additions with no `AGENTS.md`, no ESLint, and minimal test coverage.

This is the **single continuous application project** you work on across Part 15 (Chapters 3–5):
- **Chapter 3:** Audit the codebase, prove defects with failing regression tests, repair them cleanly, and lock down the repo with a non-root Dev Container, `AGENTS.md`, type-checked ESLint, a reusable `verify-pr` Skill, and GitHub Actions CI.
- **Chapter 4:** Write a plain-Markdown spec, deliver full-stack Reading Lists as vertical-slice PRs, and run a fresh-context review plus SHA-256 test-immutability guard.
- **Chapter 5:** Extract a framework-free `BlogService`, expose Bloglist via MCP `stdio` (with indirect prompt-injection capability gates) and an agent-ergonomic `--json` CLI tested with `execFile`.

## Project Structure

- `src/` — Express 5 + `node:sqlite` API server (`server.ts`, `app.ts`, `db.ts`, `routes/`, `utils/`)
- `shared/` — Shared Zod schemas and inferred TypeScript types (`schemas.ts`)
- `frontend/` — React 19 + Vite + Vitest frontend (`src/App.tsx`, `src/components/BlogCard.tsx`)
- `e2e/` — Playwright end-to-end tests (`bloglist.spec.ts`)

## Running Locally

```bash
npm install
npm --prefix frontend install
npm run typecheck
npm test
npm run test:e2e
```

Development servers (backend on `3003`, Vite frontend on `5173` proxying `/api`):

```bash
npm run dev:backend
npm run dev:frontend
```

Production build & serve:

```bash
npm run build
npm start   # http://localhost:3003
```

Seeded demo users:
- `alice` / `sekret`
- `bob` / `builder`
