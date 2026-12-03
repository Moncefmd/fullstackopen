# Bloglist Legacy ("Bloglist, Two Years Later")

A brownfield **Full-Stack TypeScript** application (Express 5 + `node:sqlite` backend, shared Zod schemas, React 19 + Vite frontend, and Playwright E2E) based on Full Stack Open Parts 4–5, after two years of unguided coding-agent ("AI slop") additions with no `AGENTS.md`, no ESLint, and minimal test coverage.

This is the **single continuous application project** you work on across Part 15 (Chapters 2–4):
- **Chapter 2:** Audit the codebase, prove defects with failing regression tests, and repair them cleanly.
- **Chapter 3:** Sandbox the repo in a Dev Container, add `AGENTS.md`, ESLint, specs, Reading Lists, CI, Skills, and run automated evals.
- **Chapter 4:** Expose Bloglist to agents via MCP (`stdio` + Streamable HTTP), defend against indirect prompt injection, and build an agent-friendly `--json` CLI.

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
