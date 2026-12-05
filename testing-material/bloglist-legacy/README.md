# Bloglist Legacy ("Bloglist, Two Years Later")

A brownfield **Full-Stack TypeScript** application (Express 5 + `node:sqlite` backend, pre-baked `BlogService` domain layer, shared Zod schemas, React 19 + Vite frontend, and Playwright E2E) based on Full Stack Open Parts 4–5, after two years of unguided coding-agent ("AI slop") additions with no `AGENTS.md` and minimal test coverage.

This is the **single continuous application project** you work on across Part 15 (Chapters 3–5):
- **Chapter 3:** Audit the codebase, prove the planted AI-slop defects with failing regression tests, repair them cleanly, and configure `AGENTS.md`, a reusable `verify-change` Skill, deterministic test-immutability guardrails (`guard-agent.ts`), the pre-installed `.devcontainer/devcontainer.json` and type-checked ESLint (`npm run verify`), and GitHub Actions CI (starting from `ci.example.yml`).
- **Chapter 4:** Author a spec from an ambiguous brief, deliver Bookmarks (`<300` LOC), and run a zero-history `review-diff.ts` reviewer agent.
- **Chapter 5:** Reuse `src/services/blog-service.ts` to expose Bloglist via MCP `stdio` (with indirect prompt-injection defenses), least-privilege boundaries, and an agent-ergonomic `--json` CLI tested with `execFile`.

## Project Structure

- `src/` — Express 5 + `node:sqlite` API server (`server.ts`, `app.ts`, `db.ts`, `services/blog-service.ts`, `routes/`, `utils/`)
- `shared/` — Shared Zod schemas and inferred TypeScript types (`schemas.ts`)
- `frontend/` — React 19 + Vite + Vitest frontend (`src/App.tsx`, `src/components/BlogCard.tsx`)
- `e2e/` — Playwright end-to-end tests (`bloglist.spec.ts`)
- `eslint.config.mjs` — Pre-installed type-checked ESLint (`recommendedTypeChecked`) configuration
- `.devcontainer/devcontainer.json` — Non-root `node:24-bookworm` Dev Container configuration
- `ci.example.yml` — Starter GitHub Actions CI workflow template for `mini-agent/` and `bloglist-legacy/`

## Running Locally

```bash
npm install
npm --prefix frontend install
npm run verify      # typecheck + lint + backend & frontend tests
npm run test:e2e    # Playwright E2E tests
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
