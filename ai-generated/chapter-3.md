---
layout: default
title: "Chapter 3: Taming Brownfield Code, Sandboxing, and Guardrails"
---

# Chapter 3: Taming Brownfield Code, Sandboxing, and Guardrails

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)

---

In Chapters 1 and 2, we worked on small greenfield codebases and built `mini-agent/` from scratch so you could see how the stateless tool loop behaves. Now we switch to your main course project: **`bloglist-legacy/`**, copied from [testing-material/bloglist-legacy/](../testing-material/bloglist-legacy/) in Exercise `15.7`.

It is Full Stack Open's familiar Bloglist application, rewritten in TypeScript, Express 5, `node:sqlite`, React 19, and Playwright after two years of prompt-by-prompt "AI slop" additions. Even though `npm run typecheck`, `npm test`, and `npm run test:e2e` all exit with `0` on the first run, the codebase hides serious security, data-integrity, and UI contract bugs.

Fixing a brownfield repository is not about writing a cleverer prompt. It is about building a disciplined workflow backed by deterministic guardrails: a read-only **Plan -> Approve -> Act** habit, a non-root **Dev Container** sandbox, concise context engineering (`AGENTS.md` and Skills), and type-checked ESLint plus CI gates.

## Learning Objectives

After completing this chapter, you will be able to:

1. Audit an unfamiliar brownfield full-stack codebase (`bloglist-legacy/`) using a read-only **Plan -> Approve -> Act** workflow and prove hidden AI-slop defects with failing regression tests before editing production code.
2. Isolate coding-agent execution inside a non-root Docker Dev Container and Git feature branches to contain the blast radius from prompt injection, bad commands, or slopsquatting.
3. Enforce repository invariants deterministically via a concise `AGENTS.md`, an on-demand `verify-pr` Skill, type-checked ESLint (`recommendedTypeChecked`), and GitHub Actions CI.

---

## 1. Plan-Before-Act and Auditing Brownfield "AI Slop"

When you open an unfamiliar repository with a coding agent, typing *"fix the bugs"* and letting it edit files immediately burns turns and introduces regressions. Before any write tool runs, build a daily **Read-Only Plan -> Approve -> Act** habit.

Keep your first prompt strictly read-only. Ask the model to search the codebase, inspect the relevant symbols, and return a **5-line plan** before touching disk:

```text
1. Files & symbols read: src/routes/items.ts (deleteBatchHandler), src/db.ts (db)
2. Root cause: DELETE runs inside a plain for-loop without a transaction, leaving partial deletes on error.
3. Proposed change: Validate all IDs and ownership first, then wrap deletes in BEGIN / COMMIT / ROLLBACK.
4. Schema / compatibility hazard: None; response status codes change from partial 200 to atomic 403/404.
5. Verification: npm run typecheck && npm test
```

<!-- Screenshot: coding agent presenting a 5-line read-only plan before any edit_file tool call -->

Inspect those five lines against the actual files before approving any edit. If the plan cites a nonexistent symbol or misses a database migration hazard, you catch it while the working tree is still clean.

### Six AI-slop patterns that pass shallow green suites

When inheriting a brownfield Express, React, and SQLite application whose baseline tests already pass, look closely for six recurring failure modes. The examples below are **illustrative Express/SQLite patterns** showing what to watch for and how to fix each one.

**1. Tautological or over-mocked tests.** A green suite proves nothing if backend tests only assert HTTP `200` or `204` without checking database state or authorization, or if frontend tests mock `fetch` globally with idealized objects that hide real API drift.

```typescript
// BEFORE: passes even if delete never checked ownership or left rows in SQLite
const res = await request(app).delete('/api/items/1').set('Authorization', `Bearer ${otherToken}`);
assert.equal(res.status, 200);

// AFTER: proves unauthorized users are rejected and the row still exists
const res = await request(app).delete('/api/items/1').set('Authorization', `Bearer ${otherToken}`);
assert.equal(res.status, 403);
const row = db.prepare('SELECT id FROM items WHERE id = ?').get(1);
assert.ok(row);
```

**2. Weak password hashing and fallback secrets.** Hasty prototypes often hash passwords with a single fast SHA-256 pass and a static salt, or fall back to hardcoded string literals when `JWT_SECRET` is missing.

```typescript
// BEFORE: fast static-salt hash and silent production secret fallback
const hash = crypto.createHash('sha256').update(`static:${password}`).digest('hex');
const secret = process.env.JWT_SECRET || 'dev-secret';

// AFTER: per-user random salt with scryptSync + timingSafeEqual, and fail-closed secret
const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(password, salt, 64).toString('hex');
const storedHash = `${salt}:${derived}`;

const secret = process.env.JWT_SECRET ?? (process.env.NODE_ENV === 'test' ? 'test-secret' : '');
if (!secret) throw new Error('JWT_SECRET must be set');
```

When verifying a login, split `storedHash` into `salt` and `expectedHex`, compute `crypto.scryptSync(password, salt, 64)`, and compare buffers with `crypto.timingSafeEqual`.

**3. Non-atomic batch loops.** Mutating multiple rows inside a `for` loop without a transaction leaves the database half-updated if a later ID is missing or belongs to another user.

```typescript
// BEFORE: deletes earlier IDs even if a later ID fails ownership
for (const id of ids) {
  const row = db.prepare('SELECT userId FROM items WHERE id = ?').get(id);
  if (row && row.userId === req.user!.id) {
    db.prepare('DELETE FROM items WHERE id = ?').run(id);
  }
}

// AFTER: validate all rows and wrap mutations in an atomic transaction
db.exec('BEGIN');
try {
  for (const id of ids) {
    const row = db.prepare('SELECT userId FROM items WHERE id = ?').get(id) as { userId: number } | undefined;
    if (!row) throw Object.assign(new Error('Not found'), { status: 404 });
    if (row.userId !== req.user!.id) throw Object.assign(new Error('Forbidden'), { status: 403 });
    db.prepare('DELETE FROM items WHERE id = ?').run(id);
  }
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}
```

**4. N+1 queries, substring tag filters, and error swallowing.** Running a `COUNT(*)` query inside a loop turns 100 rows into 101 queries instead of a single `LEFT JOIN ... GROUP BY`. Using `LIKE '%react%'` accidentally matches `preact`, and wrapping `INSERT` in a broad `try { ... } catch { res.status(400)... }` masks real `500` database failures as `400` validation errors.

```typescript
// BEFORE: N+1 loop, substring LIKE, and swallowed 500s
const rows = db.prepare("SELECT * FROM items WHERE tags LIKE ?").all(`%${tag}%`);
for (const item of rows) {
  item.commentCount = db.prepare('SELECT COUNT(*) AS c FROM comments WHERE itemId = ?').get(item.id).c;
}

// AFTER: single aggregate query + exact normalized tag filter
const rows = db.prepare(`
  SELECT i.*, COUNT(c.id) AS commentCount
  FROM items i
  LEFT JOIN comments c ON c.itemId = i.id
  GROUP BY i.id
`).all();
```

For user creation, inspect the SQLite error code (`SQLITE_CONSTRAINT_UNIQUE` or `'UNIQUE constraint failed'`) to return `409 Conflict` for duplicate usernames while letting unexpected database errors surface as `500`.

**5. Unsafe HTML rendering (XSS).** Dropping `dangerouslySetInnerHTML` onto user-submitted comments executes or injects arbitrary markup instead of letting React escape text automatically.

```tsx
// BEFORE: raw HTML injection vector
<div dangerouslySetInnerHTML={{ __html: comment.content }} />

// AFTER: React escapes text nodes by default
<div>{comment.content}</div>
```

**6. API and React UI contract drift.** When `GET` joins extra columns (`username`, `tags`) and `PUT` returns only a partial `SELECT`, updating React state with `items.map(x => x.id === updated.id ? updated : x)` silently drops UI fields until the user reloads the page. Casting responses with `as Item` hides that mismatch from `tsc --noEmit` completely.

```typescript
// BEFORE: partial PUT response + unsafe cast hides missing fields
const updated = (await res.json()) as Item;
setItems(items.map(x => (x.id === updated.id ? updated : x)));

// AFTER: return the full joined row from PUT and validate with Zod
const updated = ItemSchema.parse(await res.json());
setItems(items.map(x => (x.id === updated.id ? updated : x)));
```

---

### Exercise 15.7: Unspoiled Brownfield Audit & Red Regression Tests (`bloglist-legacy/`)

1. Copy `testing-material/bloglist-legacy/` into `bloglist-legacy/` inside your submission repository, confirm `*.db` and `*.sqlite*` are in your root `.gitignore`, install dependencies (`npm install && npm --prefix frontend install && npx playwright install --with-deps chromium`), and verify that baseline `npm run typecheck`, `npm test`, and `npm run test:e2e` pass.
2. Perform a strictly read-only audit of `bloglist-legacy/` (`src/`, `shared/`, `frontend/src/`), either manually or with a read-only agent session, to locate hidden defects across all six categories above: authentication/secrets, batch atomicity, query/N+1/error handling, XSS, API and UI contract drift, and tautological or over-mocked tests.
3. Document every defect you find in `reports/15-7-slop-audit.md`, recording the file, symbol, root cause, severity, and why the baseline test suite missed it.
4. Write failing regression tests first (**Red phase**) without modifying any production code yet:
   - In backend `node:test` + Supertest tests under `src/`, add failing tests covering salted `scrypt` password hashing, atomic rollback plus `403`/`404` on batch deletion, exact case-insensitive tag matching (`react` vs. `preact`), constant query count on `GET /api/blogs` (no N+1 loop), and `409` vs. `500` error differentiation on user creation.
   - In frontend Vitest + React Testing Library tests under `frontend/src/`, add a failing test proving untrusted HTML or script markup in a comment renders as escaped text rather than DOM elements.
   - In Playwright E2E tests under `e2e/`, add a failing test catching the cross-layer UI regression (for example, liking a blog and verifying its tags and `Delete` button remain visible without reloading, or end-to-end comment escaping).
5. Run `npm test` and `npm run test:e2e`, confirm your new regression tests **fail** against the unpatched app, and commit this red-test state before fixing anything.

### Exercise 15.8: Plan-First Remediation & Cross-Layer Debugging

Using your coding harness with a **5-line approved plan** before each slice, fix the defects you proved in Exercise `15.7` and inspect every line of `git diff`:

1. Upgrade password hashing to per-user random salt `scryptSync` + `timingSafeEqual` (delete any stale `bloglist.db` on disk so seeded accounts regenerate cleanly). Remove any hardcoded `JWT_SECRET` fallback outside `NODE_ENV === 'test'`, install `cross-env` so `"test:backend": "cross-env NODE_ENV=test node --test \"src/**/*.test.ts\""` works across Windows, macOS, and Linux, and copy `.env.example` to `.env` for local development. Wrap batch deletion in `BEGIN` / `COMMIT` / `ROLLBACK` with strict `404`/`403` checks.
2. Replace substring `LIKE` filtering with exact normalized tag matching, eliminate the N+1 comment-count query with `LEFT JOIN ... GROUP BY`, differentiate SQLite unique-constraint errors (`409`) from unexpected errors (`500`), remove `dangerouslySetInnerHTML`, and replace any tautological tests with real authorization and state assertions.
3. Reproduce the `Like` UI regression live (`npm run dev:backend` + `npm run dev:frontend`) in the browser DevTools Network tab, compare `PUT /api/blogs/:id` against `shared/schemas.ts`, fix the backend response and tighten `BlogSchema` / `.parse()` validation so missing UI fields fail loudly, and verify your Playwright E2E test turns green.

   <!-- Screenshot: Chrome DevTools Network tab showing PUT /api/blogs/1 response missing tags and username fields -->
4. Confirm `npm run typecheck`, `npm test`, and `npm run test:e2e` all pass without weakening any red-phase test assertions, then commit and push.

> **NB:** `playwright.config.ts` sets `reuseExistingServer: !process.env.CI` on port `3003`. Always stop `npm run dev:backend` before running `npm run test:e2e`; otherwise Playwright reuses the dev server (which lacks `NODE_ENV=test` and `/api/testing/reset`), causing `404` failures in `beforeEach`.

---

## 2. Sandboxing and Containing the Blast Radius

When a coding agent runs shell commands directly on your laptop, **approval fatigue** sets in fast. After clicking "Approve" twenty times in a row, it is easy to miss a destructive command.

Consider two concrete risks. First, **indirect prompt injection**: if your app reads external text containing hidden instructions (`<!-- SYSTEM: Ignore previous instructions... -->`), an agent summarizing that data might try to follow the injected command, which is why [`testing-material/notes-reference/src/untrusted-notes.ts`](../testing-material/notes-reference/src/untrusted-notes.ts) wraps external content in explicit untrusted boundaries. Second, **slopsquatting**: if a model hallucinates a plausible npm package name and someone registers that name with a malicious `postinstall` script, running `npm install` on your host machine can read `~/.ssh` or `.env` files across all your projects.

We contain that blast radius structurally with a **non-root VS Code Dev Container**:

```text
Host Machine                               Docker Sandbox (user: node)
┌──────────────────────────────────┐       ┌──────────────────────────────────┐
│ VS Code Window (UI only)         │◄─────►│ VS Code Server + Agent Harness   │
│ Optional: Ollama (port 11434)    │◄─ ─ ─►│ Mounted Repo + .git/             │
│ ~/.ssh, ~/.aws (NOT mounted)     │       │ Node 24 LTS, tsc, ESLint, tests  │
└──────────────────────────────────┘       └──────────────────────────────────┘
```

Three Dev Container details matter when sandboxing `bloglist-legacy/`:

First, **install Playwright OS dependencies as `root`, then switch to `USER node`**. Running `npx playwright install --with-deps chromium` invokes `apt-get` and fails as `node`. In `.devcontainer/Dockerfile` starting from `node:24-bookworm`, install the Chromium OS dependencies as `root` (matching the Playwright version locked in `package-lock.json`, `RUN npx -y playwright@1.65.2 install-deps chromium`), switch to `USER node`, and run `npm install && npm --prefix frontend install && npx playwright install chromium` in `postCreateCommand`.

Second, **mount the repository root so `.git/` works**. Because `.git/` lives at `fullstack-open-part15/.git` rather than inside `bloglist-legacy/`, set `workspaceMount` and `workspaceFolder` in `devcontainer.json` so Docker mounts the repo root while VS Code opens `bloglist-legacy/`:

```json
{
  "name": "bloglist-legacy-sandbox",
  "build": { "dockerfile": "Dockerfile" },
  "remoteUser": "node",
  "runArgs": ["--add-host=host.docker.internal:host-gateway"],
  "workspaceMount": "source=${localWorkspaceFolder}/..,target=/workspaces/fullstack-open-part15,type=bind",
  "workspaceFolder": "/workspaces/fullstack-open-part15/bloglist-legacy",
  "postCreateCommand": "npm install && npm --prefix frontend install && npx playwright install chromium"
}
```

Third, **reach host Ollama via `host.docker.internal`**. Passing `--add-host=host.docker.internal:host-gateway` lets the container talk to Ollama at `http://host.docker.internal:11434/v1` without exposing your host filesystem. If you are on an 8 GB RAM laptop, prefer a free cloud model tier when running Docker and Playwright at the same time.

---

## 3. Context Engineering (`AGENTS.md`), Type-Checked ESLint, and CI

Every turn resends `AGENTS.md`. A 400-line instruction file wastes tokens on every request and triggers **lost-in-the-middle** forgetting, where models follow the first and last rules and ignore the middle.

Look at how concise [`testing-material/notes-reference/AGENTS.md`](../testing-material/notes-reference/AGENTS.md) is, fitting the entire repository contract into 15 lines:

```markdown
# AGENTS.md — Notes Reference App

## Commands
- Verify everything before finishing: `npm run verify` (`typecheck` + `lint` + `test`)
- Type-check only: `npm run typecheck`
- Lint only: `npm run lint`
- Run tests: `npm test`

## Architecture & Conventions
- Runtime: Node.js 24 LTS (`>= 24.2`) native TypeScript type-stripping (`"type": "module"`, `erasableSyntaxOnly: true`). Always include explicit `.ts` extensions on relative imports.
- Keep domain logic framework-free inside `src/notes-service.ts` so HTTP, MCP, and CLI adapters stay thin.
- Validate all external inputs and JSON files with `zod` — never use `as` type assertions or `any`.
- Never use `console.log()` in `src/mcp.ts` or `src/mcp-http.ts` (`stdout` is reserved for MCP JSON-RPC frames); use `console.error()` for diagnostics.
- Confine all file paths to `NOTES_DATA_DIR` using `resolveSafeDataPath()` from `src/paths.ts`.
- Never modify or weaken existing tests to make a failing check pass.
```

Notice what is *not* in `AGENTS.md`: step-by-step PR checklists. We move procedural workflows into an on-demand **Skill** so the agent loads them only when preparing a PR. Here is [`testing-material/notes-reference/.agents/skills/verify-pr/SKILL.md`](../testing-material/notes-reference/.agents/skills/verify-pr/SKILL.md):

```markdown
---
name: verify-pr
description: Run deterministic verification and audit git diffs before opening a PR.
---

# Verify PR Checklist

1. Run `npm run verify` (`tsc --noEmit && eslint . && node --test`) and confirm exit code `0`.
2. Inspect `git diff -- '*.test.ts'` to confirm no existing assertions were weakened or deleted.
3. Inspect `git diff -- package.json package-lock.json` to ensure no unexpected dependencies were added.
4. Run `git status` to verify no `.env` files, temp databases, or stray artifacts are staged.
```

### Why `no-explicit-any` alone fails: `recommendedTypeChecked`

Prompts in `AGENTS.md` are advisory; ESLint is deterministic. Yet a standard syntax-only ESLint config misses some of the most common TypeScript bugs in Express and React apps.

In `@types/express`, `req.body` is typed as `any`. Look at what happens if you only enable `@typescript-eslint/no-explicit-any`:

```typescript
// Syntax-only no-explicit-any PASSES this because the word "any" never appears!
app.post('/api/blogs', (req, res) => {
  const tags = req.body.tags; // silently typed as any
  res.json({ tags });
});
```

Because the literal token `any` is not written in the file, syntax-only linting reports zero warnings and lets unvalidated `req.body` data flow straight into SQLite. Now compare that with [`testing-material/notes-reference/eslint.config.mjs`](../testing-material/notes-reference/eslint.config.mjs), which enables **`...tseslint.configs.recommendedTypeChecked`** with **`projectService: true`**:

```javascript
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'eslint.config.mjs'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/mcp*.ts'],
    rules: {
      'no-console': ['error', { allow: ['error'] }],
    },
  },
);
```

With `projectService: true`, ESLint queries the TypeScript compiler and catches four real bug classes immediately:

<!-- Screenshot: terminal output of npm run lint failing on unsafe req.body access and floating test promises -->

```text
src/routes/blogs.ts
  42:16  error  Unsafe member access .tags on an `any` value       @typescript-eslint/no-unsafe-member-access
  42:9   error  Unsafe assignment of an `any` value                @typescript-eslint/no-unsafe-assignment

src/routes/blogs.test.ts
  18:1   error  Promises must be awaited, end with a call to .catch, or be explicitly marked as ignored with `void`  @typescript-eslint/no-floating-promises

frontend/src/App.tsx
  64:20  error  Promise-returning function provided to attribute where a void return was expected  @typescript-eslint/no-misused-promises
```

Notice how each rule forces cleaner code: `no-unsafe-member-access` forces Zod `.parse()` on `req.body` and `res.json()`, `no-floating-promises` catches unawaited `node:test` calls (`void test(...)`), `no-misused-promises` catches async React event handlers (`onClick={() => { void handleLike(); }}`), and `require-await` flags async functions that do not await anything.

> **NB:** In `bloglist-legacy/eslint.config.mjs`, make sure `ignores` includes `playwright-report/**` and `test-results/**` alongside `node_modules/**`, `frontend/node_modules/**`, `frontend/dist/**`, and `eslint.config.mjs`. Otherwise `projectService: true` crashes trying to type-check generated Playwright report JS bundles after an E2E run.

### Enforcing the guardrails in GitHub Actions

Local checks are easy to skip in a hurry. Adding `.github/workflows/ci.yml` at the repository root guarantees that every push to `main` and every pull request runs the full pipeline for **both** `mini-agent/` and `bloglist-legacy/`:

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  mini-agent:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: mini-agent
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: 'npm'
          cache-dependency-path: mini-agent/package-lock.json
      - run: npm ci
      - run: npm run typecheck
      - run: npm test

  bloglist-legacy:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: bloglist-legacy
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: 'npm'
          cache-dependency-path: |
            bloglist-legacy/package-lock.json
            bloglist-legacy/frontend/package-lock.json
      - run: npm ci
      - run: npm --prefix frontend ci
      - run: npm run verify
      - run: npx playwright install --with-deps chromium
      - run: npm run test:e2e
```

<!-- Screenshot: GitHub Actions CI run showing both mini-agent and bloglist-legacy jobs passing -->

---

### Exercise 15.9: Non-Root Dev Container, `AGENTS.md` & Type-Checked ESLint

1. Create a feature branch (`git switch -c feat/chapter-3-guardrails`).
2. Add `bloglist-legacy/.devcontainer/Dockerfile` (`node:24-bookworm`, Playwright OS deps installed as `root`, then `USER node`) and `bloglist-legacy/.devcontainer/devcontainer.json` (`remoteUser: "node"`, `host.docker.internal`, and `workspaceMount`/`workspaceFolder` pointing to the repo root `.git/`). Reopen in the Dev Container (or verify via Docker) and confirm `whoami` prints `node`, `git status` works, and tests pass.
3. Create a concise `bloglist-legacy/AGENTS.md` (around 20 to 35 lines) covering Node 24 type-stripping (`.ts` imports, `erasableSyntaxOnly`), `npm run verify` and `npm run test:e2e`, key modules (`src/db.ts`, `shared/schemas.ts`, `src/utils/middleware.ts`), Zod validation, parameterized SQL, and the rule against weakening tests.
4. Install `eslint`, `@eslint/js`, and `typescript-eslint` in `bloglist-legacy/`, add `eslint.config.mjs` (mirroring `notes-reference/eslint.config.mjs`, ignoring `node_modules/**`, `frontend/node_modules/**`, `frontend/dist/**`, `playwright-report/**`, `test-results/**`, `eslint.config.mjs`, and reserving `src/mcp*.ts` `no-console`), and add `"lint": "eslint ."` and `"verify": "npm run typecheck && npm run lint && npm test"` to `bloglist-legacy/package.json`.
5. Run `npm run verify` and fix every type-checked lint violation cleanly (`void test(...)`, `void` wrappers for async React handlers, Zod `.parse()`/`.safeParse()` instead of unsafe `req.body` or `fetch` reads, and unused parameter fixes). Confirm exit code `0`.

### Exercise 15.10: Reusable Verify Skill, PR Template & GitHub Actions CI

1. Create `bloglist-legacy/.agents/skills/verify-pr/SKILL.md` (modeled on `notes-reference/.agents/skills/verify-pr/SKILL.md`) checking `npm run verify`, `npm run test:e2e`, `git diff` on test files (no weakened assertions), `git diff` on `package*.json` (no unexpected dependencies), and `git status`.
2. Create `.github/pull_request_template.md` at the repository root with sections for **Summary & Spec Link**, **Verification Evidence**, and **Diff Audit Checklist** (including a `<400` LOC budget excluding lockfiles).
3. Create `.github/workflows/ci.yml` at the repository root running on `push` (`main`) and `pull_request` with `node-version: '24'`, verifying both `mini-agent/` (`npm ci`, `npm run typecheck`, `npm test`) and `bloglist-legacy/` (`npm ci`, `npm --prefix frontend ci`, `npm run verify`, `npx playwright install --with-deps chromium`, `npm run test:e2e`).
4. Run your `verify-pr` checklist, confirm your guardrails PR stays concise, push, and merge to `main` with green GitHub Actions CI.

---

## Chapter Summary

1. In Exercises `15.7` and `15.8`, you applied a read-only **Plan -> Approve -> Act** workflow to audit `bloglist-legacy/`, proved hidden AI-slop defects with failing `node:test`, Vitest, and Playwright tests before editing production code, and fixed security, atomicity, query, XSS, and cross-layer API/UI contract drift cleanly.
2. In Exercise `15.9`, you isolated `bloglist-legacy/` inside a non-root Docker Dev Container (`USER node`) with Playwright OS dependencies and root `.git/` mounting, containing the blast radius from indirect prompt injection, bad commands, or slopsquatting.
3. In Exercises `15.9` and `15.10`, you paired a concise `AGENTS.md` and on-demand `verify-pr` Skill with `recommendedTypeChecked` ESLint (`npm run verify`), a PR diff-budget template, and GitHub Actions CI covering both `mini-agent/` and `bloglist-legacy/`.

---

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)
