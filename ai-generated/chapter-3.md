---
layout: default
title: "Chapter 3: Taming Brownfield Code, Sandboxing, and Guardrails"
---

# Chapter 3: Taming Brownfield Code, Sandboxing, and Guardrails

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)

---

In Chapters 1 and 2, you saw how coding agents work on small greenfield tasks and built `mini-agent/` to understand the stateless tool loop. Now we switch to your main course project: **`bloglist-legacy/`** (copied from [testing-material/bloglist-legacy/](../testing-material/bloglist-legacy/) in Exercise `15.7`). It is Full Stack Open's familiar Bloglist app, re-implemented in TypeScript + Express 5 + `node:sqlite` + React 19 + Playwright—after two years of unguided, prompt-by-prompt "AI slop" additions. Even though its baseline `typecheck`, `test`, and `test:e2e` checks pass on the first run, the codebase hides serious security, data-integrity, and UI contract bugs.

The fix is not a better prompt; it is a disciplined engineering workflow backed by hard guardrails: a **read-only plan-before-act audit**, an isolated **non-root sandbox**, concise **context engineering (`AGENTS.md` + Skills)**, and **type-checked ESLint + CI gates**.

## Learning Objectives

After completing this chapter, you will be able to:

1. Audit an unfamiliar brownfield full-stack codebase (`bloglist-legacy/`) using a read-only **Plan → Approve → Act** workflow and prove hidden AI-slop defects with failing regression tests before editing production code.
2. Isolate coding-agent execution inside a non-root Docker Dev Container and Git feature branches to limit blast radius from prompt injection, bad commands, or slopsquatting.
3. Enforce repository invariants deterministically via a concise `AGENTS.md`, an on-demand `verify-pr` Skill, type-checked ESLint (`recommendedTypeChecked`), and GitHub Actions CI.

---

## 1. Plan-Before-Act & Auditing Brownfield "AI Slop"

When you open an unfamiliar repository with a coding agent, typing *"fix the bugs"* and letting it edit files immediately burns turns and introduces regressions. Before any write tool runs, build a daily **Read-Only Plan → Approve → Act** habit.

Keep your first prompt strictly read-only. Ask the model to search the codebase, inspect the relevant symbols, and return a **5-line plan** before touching disk:

1. Exact files and symbols it read.
2. Observed root cause in the code.
3. Concrete change proposed across each layer.
4. Any **database, schema, or compatibility hazard** (for example, changing password hash formats on an existing `.db` file, or changing a shared API response shape).
5. Verification commands (`npm run typecheck`, `npm test`, Playwright).

Inspect those five lines against the actual files. If the plan cites a nonexistent symbol or misses a migration hazard, catch it before a single line changes.

### Six AI-Slop Patterns That Pass Shallow Green Suites

When inheriting a brownfield Express + React + SQLite codebase with green checks, look for these recurring failure modes (illustrated below on generic Express/SQLite patterns):

1. **Tautological or Over-Mocked Tests:** A green suite proves nothing if tests only assert HTTP `200`/`204` without checking database state or authorization, or mock `fetch` globally on the frontend with idealized objects that hide real API drift.
2. **Weak Password Hashing & Fallback Secrets:** Hasty prototypes often hash passwords with a single fast SHA-256 pass and a static salt instead of `crypto.scryptSync` + per-user random salt + `crypto.timingSafeEqual`, or fall back to hardcoded string literals when `JWT_SECRET` is missing in production.
3. **Non-Atomic Batch Loops:** Mutating multiple rows in a `for` loop without `BEGIN` / `COMMIT` / `ROLLBACK` leaves the database half-updated when an ID is missing or unauthorized:

```typescript
// ANTI-PATTERN: partial commits on failure or silent auth skip
for (const id of ids) {
  const row = db.prepare('SELECT userId FROM items WHERE id = ?').get(id);
  if (row && row.userId === req.user!.id) {
    db.prepare('DELETE FROM items WHERE id = ?').run(id);
  }
}
```

4. **N+1 Queries, Substring Tag Filters & Error Swallowing:** Running a `COUNT(*)` query inside a `for` loop turns 100 rows into 101 queries instead of a single `LEFT JOIN ... GROUP BY`. Using `LIKE '%react%'` matches `preact`. Wrapping `INSERT` in `try { ... } catch { res.status(400)... }` masks real `500` database failures as `400` validation errors.
5. **Unsafe HTML Rendering (XSS):** Dropping `dangerouslySetInnerHTML` onto user-submitted comments executes or injects arbitrary markup instead of letting React's `{comment.content}` interpolation escape text automatically.
6. **API ↔ React UI Contract Drift:** When `GET` joins user/tag columns and `PUT` returns only a partial `SELECT`, updating React state with `items.map(x => x.id === updated.id ? updated : x)` silently drops UI fields (`tags`, `username`) until reload—while `as` type assertions silence TypeScript at compile time.

---

### Exercise 15.7: Unspoiled Brownfield Audit & Red Regression Tests (`bloglist-legacy/`)

1. **Set up `bloglist-legacy/` and verify the baseline:** Copy `testing-material/bloglist-legacy/` into `bloglist-legacy/` inside your submission repository, ensure `*.db` and `*.sqlite*` are in your root `.gitignore`, install dependencies (`npm install && npm --prefix frontend install && npx playwright install --with-deps chromium`), and confirm baseline `npm run typecheck`, `npm test`, and `npm run test:e2e` pass.
2. **Locate the defects (read-only audit):** Inspect `bloglist-legacy/` (`src/`, `shared/`, `frontend/src/`)—manually or with a read-only agent session—to uncover hidden defects across all six categories above (auth/secrets, batch atomicity, query/N+1/error handling, XSS, API↔UI contract drift, and tautological/over-mocked tests).
3. **Write the audit report:** Document each defect you located in `reports/15-7-slop-audit.md` (file, symbol, root cause, severity, and why the baseline suite missed it).
4. **Write failing regression tests first (Red phase)**—do **not** modify production code yet:
   - **Backend (`node:test` + Supertest in `src/`):** Add failing tests covering salted `scrypt` password hashing, atomic rollback + `403`/`404` on batch deletion, exact case-insensitive tag matching (`react` vs. `preact`), constant query count on `GET /api/blogs` (no N+1 loop), and `409` vs. `500` error differentiation on user creation.
   - **Frontend (Vitest + RTL in `frontend/src/`):** Add a failing test proving untrusted HTML/script markup in a comment renders as escaped text rather than DOM elements.
   - **Playwright E2E (`e2e/`):** Add a failing E2E test catching the cross-layer UI regression (for example, liking a blog and verifying its tags and `Delete` button remain visible without reloading, or end-to-end comment escaping).
5. Run `npm test` and `npm run test:e2e`, confirm your new regression tests **fail** against the unpatched app, and commit this red-test state before fixing anything.

### Exercise 15.8: Plan-First Remediation & Cross-Layer Debugging

Using your coding harness with a **5-line approved plan** before each slice, fix the defects you proved in Exercise `15.7` and inspect every line of `git diff`:

1. **Auth, secrets & atomicity:** Upgrade password hashing to per-user random salt `scryptSync` + `timingSafeEqual` (delete any stale `bloglist.db` on disk so seeded accounts regenerate cleanly). Remove any hardcoded `JWT_SECRET` fallback outside `NODE_ENV === 'test'` (install `cross-env` so `"test:backend": "cross-env NODE_ENV=test node --test \"src/**/*.test.ts\""` works on Windows, macOS, and Linux, and copy `.env.example` to `.env` for local dev). Wrap batch deletion in `BEGIN` / `COMMIT` / `ROLLBACK` with strict `404`/`403` checks.
2. **Queries, error handling, XSS & tautological tests:** Replace substring `LIKE` filtering with exact normalized tag matching, eliminate the N+1 comment-count query with `LEFT JOIN ... GROUP BY`, differentiate SQLite unique-constraint errors (`409`) from unexpected errors (`500`), remove `dangerouslySetInnerHTML`, and replace any tautological tests with real authorization/state assertions.
3. **Hybrid cross-layer contract debugging:** Reproduce the `Like` UI regression live (`npm run dev:backend` + `npm run dev:frontend`) in browser DevTools Network tab, compare `PUT /api/blogs/:id` against `shared/schemas.ts`, fix the backend response + tighten `BlogSchema` / `.parse()` validation so missing UI fields fail loudly, and verify your Playwright E2E test turns green.
   > **NB (Playwright `reuseExistingServer`):** `playwright.config.ts` sets `reuseExistingServer: !process.env.CI` on port `3003`. Always stop `npm run dev:backend` before running `npm run test:e2e`; otherwise Playwright reuses the dev server (which lacks `NODE_ENV=test` and `/api/testing/reset`), causing `404` failures in `beforeEach`.
4. Confirm `npm run typecheck`, `npm test`, and `npm run test:e2e` all pass without weakening any red-phase test assertions, then commit and push.

---

## 2. Sandboxing & Containing the Blast Radius

When a coding agent runs shell commands directly on your laptop, **approval fatigue** sets in fast. Look at [`testing-material/notes-reference/src/untrusted-notes.ts`](../testing-material/notes-reference/src/untrusted-notes.ts), which guards against external text containing **indirect prompt injection** (`<!-- SYSTEM: Ignore previous instructions... -->`), or consider **slopsquatting** (an agent hallucinating an npm package name with a malicious `postinstall` script). On a host machine, one bad subprocess can read `~/.ssh` or `.env` files across all your repositories.

We contain that blast radius structurally with a **non-root VS Code Dev Container**:

```text
Host Machine                               Docker Sandbox (user: node)
┌──────────────────────────────────┐       ┌──────────────────────────────────┐
│ VS Code Window (UI only)         │◄─────►│ VS Code Server + Agent Harness   │
│ Optional: Ollama (port 11434)    │◄─ ─ ─►│ Mounted Repo + .git/             │
│ ~/.ssh, ~/.aws (NOT mounted)     │       │ Node 24 LTS, tsc, ESLint, tests  │
└──────────────────────────────────┘       └──────────────────────────────────┘
```

Key Dev Container settings for `bloglist-legacy/`:
- **Non-root `USER node` + Playwright OS deps:** `npx playwright install --with-deps chromium` invokes `apt-get` and fails as `node`. Install OS deps as `root` in `.devcontainer/Dockerfile` (`RUN npx -y playwright@1.65.2 install-deps chromium`, matching `package-lock.json`), switch to `USER node`, and run `npm install && npm --prefix frontend install && npx playwright install chromium` in `postCreateCommand`.
- **Subdirectory `.git/` mount:** Because `.git/` lives at the repo root (`fullstack-open-part15/.git`), set `workspaceMount` and `workspaceFolder` in `devcontainer.json` so VS Code mounts the repo root while opening `bloglist-legacy/`.
- **Host Ollama access:** Pass `"runArgs": ["--add-host=host.docker.internal:host-gateway"]` and point local models at `http://host.docker.internal:11434`. *(On 8 GB RAM laptops, prefer a free cloud tier when running Docker + Playwright simultaneously.)*

---

## 3. Context Engineering (`AGENTS.md`), Type-Checked ESLint & CI

Every turn resends `AGENTS.md`. A 400-line instruction file wastes tokens and triggers **lost-in-the-middle** forgetting. Contrast that with the concise 15-line [`testing-material/notes-reference/AGENTS.md`](../testing-material/notes-reference/AGENTS.md), which names exact verification commands (`npm run verify`), Node 24 `.ts` import rules, module boundaries, and the rule against weakening tests.

To keep `AGENTS.md` lean, move procedural checklists (like pre-PR verification) into an on-demand **Skill** (`.agents/skills/verify-pr/SKILL.md`, modeled on [`testing-material/notes-reference/.agents/skills/verify-pr/SKILL.md`](../testing-material/notes-reference/.agents/skills/verify-pr/SKILL.md)) so the agent loads it only when preparing a PR.

### Why `no-explicit-any` Alone Fails: `recommendedTypeChecked`

In `@types/express`, `req.body` is typed as `any`. Syntax-only `@typescript-eslint/no-explicit-any` passes `const tags = req.body.tags` with zero warnings because the keyword `any` never appears. Enabling **`...tseslint.configs.recommendedTypeChecked`** with **`projectService: true`** (as in [`testing-material/notes-reference/eslint.config.mjs`](../testing-material/notes-reference/eslint.config.mjs)) hooks ESLint into TypeScript's type checker, immediately catching:
- `@typescript-eslint/no-unsafe-member-access` / `no-unsafe-assignment` on unvalidated `req.body` and `res.json()` calls (forcing Zod validation from `shared/schemas.ts`),
- `@typescript-eslint/no-floating-promises` in `node:test` (`void test(...)`),
- `@typescript-eslint/no-misused-promises` on async React event handlers (`onSubmit`, `onClick`), and
- `@typescript-eslint/require-await` on async functions without `await`.

Also include `playwright-report/**` and `test-results/**` in ESLint `ignores`—otherwise `projectService: true` crashes trying to type-check generated Playwright report JS bundles after E2E runs.

---

### Exercise 15.9: Non-Root Dev Container, `AGENTS.md` & Type-Checked ESLint

1. Create a feature branch (`git switch -c feat/chapter-3-guardrails`).
2. Add `bloglist-legacy/.devcontainer/Dockerfile` (`node:24-bookworm`, Playwright deps as `root`, `USER node`) and `bloglist-legacy/.devcontainer/devcontainer.json` (`remoteUser: "node"`, `host.docker.internal`, `workspaceMount`/`workspaceFolder` pointing to the repo root `.git/`). Reopen in the Dev Container (or verify via Docker) and confirm `whoami` is `node`, `git status` works, and tests pass.
3. Create a concise `bloglist-legacy/AGENTS.md` (~20–35 lines) covering Node 24 type-stripping (`.ts` imports, `erasableSyntaxOnly`), `npm run verify` / `npm run test:e2e`, key modules (`src/db.ts`, `shared/schemas.ts`, `src/utils/middleware.ts`), Zod validation, parameterized SQL, and no test weakening.
4. Install `eslint`, `@eslint/js`, and `typescript-eslint` in `bloglist-legacy/`, add `eslint.config.mjs` (mirroring `notes-reference/eslint.config.mjs`, ignoring `node_modules/**`, `frontend/node_modules/**`, `frontend/dist/**`, `playwright-report/**`, `test-results/**`, `eslint.config.mjs`, and reserving `src/mcp*.ts` `no-console`), and add `"lint": "eslint ."` and `"verify": "npm run typecheck && npm run lint && npm test"` to `bloglist-legacy/package.json`.
5. Run `npm run verify` and fix every type-checked lint violation cleanly (`void test(...)`, `void` wrappers for async React handlers in `App.tsx` and `BlogCard.tsx`, Zod `.parse()`/`.safeParse()` instead of unsafe `req.body` / `fetch` reads, unused parameter fixes). Confirm exit code `0`.

### Exercise 15.10: Reusable Verify Skill, PR Template & GitHub Actions CI

1. Create `bloglist-legacy/.agents/skills/verify-pr/SKILL.md` (modeled on `notes-reference/.agents/skills/verify-pr/SKILL.md`) checking `npm run verify`, `npm run test:e2e`, `git diff` on test files (no weakened assertions), `git diff` on `package*.json` (no unexpected dependencies), and `git status`.
2. Create `.github/pull_request_template.md` at the repository root with sections for **Summary & Spec Link**, **Verification Evidence**, and **Diff Audit Checklist** (`<400` LOC budget excluding lockfiles).
3. Create `.github/workflows/ci.yml` at the repository root running on `push` (`main`) and `pull_request` with `node-version: '24'`, verifying **both**:
   - `mini-agent/`: `npm ci`, `npm run typecheck`, `npm test`
   - `bloglist-legacy/`: `npm ci`, `npm --prefix frontend ci`, `npm run verify`, `npx playwright install --with-deps chromium`, `npm run test:e2e`
4. Run your `verify-pr` checklist, confirm your guardrails PR stays concise, push, and merge to `main` with green GitHub Actions CI.

---

## Chapter Summary

1. **Read-only brownfield auditing and regression testing (`15.7`–`15.8`):** You applied the **Plan → Approve → Act** habit to locate hidden AI-slop defects in `bloglist-legacy/`, proved every bug with failing `node:test`, Vitest, and Playwright tests before editing production code, and fixed security, query, XSS, and cross-layer API↔UI contract drift cleanly.
2. **Sandboxed agent execution (`15.9`):** You isolated `bloglist-legacy/` inside a non-root Docker Dev Container (`USER node`) with Playwright OS dependencies and root `.git/` mounting, containing blast radius from prompt injection or bad commands.
3. **Deterministic guardrails in context, static analysis, and CI (`15.9`–`15.10`):** You paired a concise `AGENTS.md` and on-demand `verify-pr` Skill with `recommendedTypeChecked` ESLint (`npm run verify`) and GitHub Actions CI across both `mini-agent/` and `bloglist-legacy/`.

---

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)
