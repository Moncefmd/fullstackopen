---
layout: default
title: "Chapter 4: Spec-Driven and Multi-Agent Workflows"
---

# Chapter 4: Spec-Driven and Multi-Agent Workflows

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md) | [Next: Chapter 5 →](chapter-5.md)

---

In Chapter 3, we wrapped `bloglist-legacy/` in a non-root Dev Container, `AGENTS.md`, type-checked ESLint, and GitHub Actions CI. Those guardrails stop an agent from breaking your laptop or sneaking `any` past the compiler.

Yet even in a well-guarded repository, handing an agent a vague one-sentence prompt like *"add reading lists to the app"* still produces bloated, unpredictable diffs. The agent has to guess the database schema, invent status codes, decide ownership rules, and design the UI—often touching a dozen files in one sprawling session.

This chapter introduces **spec-driven development** and **isolated-context workflows**: constraining the solution space with a concise Markdown spec before generation, shipping full-stack features as small vertical-slice PRs, and using fresh-context reviews, `git worktree`, Playwright browser feedback, and SHA-256 test-immutability checks to keep quality high.

## Learning Objectives

After completing this chapter, you will be able to:

1. Author a concise plain-Markdown specification (Why, Non-Goals, Data Model, `WHEN`/`THEN` Scenarios, Authorization Matrix) that constrains agent implementation before any code is generated.
2. Deliver a full-stack feature (Reading Lists) as small (`<400` LOC), CI-verified vertical-slice PRs using fresh agent sessions and shared Zod contracts (`shared/schemas.ts`).
3. Use isolated-context workflows—`git worktree`, independent fresh-context review sessions, browser-in-the-loop Playwright verification, and SHA-256 test-immutability checks—to catch regressions and test tampering.

---

## 1. Plain-Markdown Specs: Constraining the Solution Space

When an engineering specification is missing, an AI agent fills every gap with plausible-sounding guesses. Those guesses compound across layers: a guessed column name in `src/db.ts` leads to a mismatched route response, which breaks `frontend/src/App.tsx`.

A **plain-Markdown spec** committed in Git (`specs/`) eliminates ambiguity before the agent touches code. You do not need a heavy project-management tool—30 to 60 lines of structured Markdown is enough.

Walk through [`testing-material/notes-reference/specs/add-note-tags.md`](../testing-material/notes-reference/specs/add-note-tags.md):

```markdown
# Spec: Note Tags & Dry-Run Deletion

## Why
Users and coding agents need to filter notes by exact tag and safely preview deletions without mutating stored data.

## Data Model
```ts
Note {
  id: string;
  content: string;       // non-empty trimmed string
  important: boolean;
  tags: string[];        // normalized lowercase, trimmed, deduplicated
  createdAt: string;     // ISO-8601 timestamp
}
```

## Scenarios

### Requirement: Exact case-insensitive tag filtering
- **WHEN** `list({ tag: "mcp" })` is called on notes tagged `["mcp", "cli"]` and `["mcp-http"]`
- **THEN** only the note with exact tag `"mcp"` is returned

### Requirement: Safe dry-run deletion
- **WHEN** `delete(id, { dryRun: true })` is called with an existing note ID
- **THEN** the service returns `{ deleted: false, dryRun: true, note }` without removing the note from storage
```

Notice how each section prevents a specific failure mode:
- **Why** keeps the agent focused on the user problem.
- **Non-Goals** state what the agent must *not* build (no public sharing, no unrequested `DELETE` endpoints, no edits to unrelated tables).
- **Data Model** locks down column names, constraints, and shared `shared/schemas.ts` contracts.
- **`WHEN` / `THEN` Scenarios + Authorization & Status Code Matrix** (`200`, `201`, `400`, `401`, `403`, `404`) map 1:1 to automated tests and prevent forgotten ownership checks.
- **Tasks** split delivery into sequential, reviewable slices.

> **Watch Out for On-Disk SQLite Migration Hazards:** In-memory `:memory:` tests always start blank, hiding migration bugs on real `.db` files. Editing an existing `CREATE TABLE IF NOT EXISTS` block is silently skipped by SQLite whenever that table already exists on disk. Adding a brand-new table (like `reading_lists`) with `CREATE TABLE IF NOT EXISTS` works cleanly on existing databases, whereas altering existing tables requires an explicit `ALTER TABLE` migration.

---

### Exercise 15.11: Plain-Markdown Spec for Full-Stack Reading Lists

In Full Stack Open Part 13c, you built Reading Lists with Sequelize migrations; here we specify and ship Reading Lists for our TypeScript + SQLite `bloglist-legacy/` stack using spec-driven agent workflows.

On a new branch (`git switch -c feat/reading-lists-backend`), author `bloglist-legacy/specs/reading-lists.md` covering:

1. **Why & Non-Goals:** Let authenticated users save blogs to a personal reading list and mark items read/unread. Explicitly forbid altering `users`, `blogs`, or `comments`, adding public/shared lists, or adding `DELETE`/bulk-edit endpoints.
2. **SQLite Schema & Migration Safety:** Define a `reading_lists` table (`id`, `userId`, `blogId`, `read` defaulting to `0`, `UNIQUE(userId, blogId)`, foreign keys with `ON DELETE CASCADE`) and note that `/api/testing/reset` must clear `reading_lists` before `blogs` and `users`.
3. **Shared Zod Contracts (`shared/schemas.ts`):** Specify schemas and types for reading-list items (including joined blog metadata), adding an item (`blogId`), and toggling `read`.
4. **API & UI `WHEN`/`THEN` Scenarios + Authorization Matrix:** Cover `GET /api/readinglists`, `POST /api/readinglists` (deriving `userId` strictly from `req.user!.id`, returning `201`, `400` on invalid/duplicate, `401`, `404` on unknown blog), `PATCH /api/readinglists/:id` (`200`, `400`, `401`, `403` non-owner, `404`), and the React UI flow (add to reading list, toggle read/unread, persist across reload).
5. **Two-PR Vertical-Slice Plan (`<400` LOC each):** Slice 1 (Backend) and Slice 2 (Frontend + Playwright E2E).

Commit `bloglist-legacy/specs/reading-lists.md` before generating code.

---

## 2. Vertical-Slice PRs & Multi-Agent / Isolated-Context Workflows

Asking one agent session to build the database table, Express routes, React UI, Vitest tests, and Playwright E2E tests in one shot produces a 700–1,000 line diff—triggering context rot for the model and review fatigue for you.

Instead, deliver features as **small, CI-verified vertical slices** (`<400` LOC per PR, excluding lockfiles), each executed in a **fresh agent session**:

- **Slice 1 (Backend):** Reads `AGENTS.md` and `specs/reading-lists.md`, implements `reading_lists`, `shared/schemas.ts` contracts, Express routes, and Supertest tests, then merges after green CI.
- **Slice 2 (Frontend + E2E):** Pulls `main`, starts a **fresh session** using `shared/schemas.ts` as the verified contract, and builds the React UI, Vitest tests, and Playwright E2E tests.

### Four High-Leverage Multi-Context Patterns

1. **Plan & ambiguity check first:** Before editing, ask the agent to read `AGENTS.md` and `specs/reading-lists.md` and list files to touch plus any spec ambiguities.
2. **Independent fresh-context review (role separation):** Never ask the same 20-turn session that wrote a feature to "review your own code." Open a **fresh read-only session** (or subagent) with only `specs/reading-lists.md` and `git diff main...HEAD`, and ask it to check for Non-Goals violations, missing `401`/`403` branches, and `as` type casts. Fresh context catches blind spots the author session rationalized away.
3. **`git worktree` for parallel exploration:** When comparing two designs or running a review/verification script without disturbing your working tree, create an isolated checkout sharing the same `.git` history:
   ```bash
   git worktree add ../bloglist-review feat/reading-lists-frontend
   ```
4. **Browser-in-the-loop Playwright verification:** Terminal agents edit React DOM/CSS blind unless you give them real browser feedback. Pointing the agent at Playwright traces/screenshots (`npx playwright test --trace on`) or a browser/Playwright MCP tool closes the UI verification loop.

---

### Exercise 15.12: Reading Lists — Backend Vertical Slice PR

Working on `feat/reading-lists-backend` with `specs/reading-lists.md` committed, prompt your agent to implement **only Slice 1**:

1. Add `reading_lists` to `src/db.ts` and clear it in `/api/testing/reset` (`src/app.ts`) before `blogs` and `users`.
2. Add the Reading Lists Zod schemas and inferred types to `shared/schemas.ts`, implement `src/routes/readinglists.ts` (`GET /`, `POST /`, `PATCH /:id` protected by `userExtractor`, converting SQLite `0`/`1` `read` values to `boolean`), and mount `/api/readinglists` in `src/app.ts`.
3. Add Supertest integration tests in `src/readinglists.test.ts` covering `200`, `201`, `400`, `401`, `403`, `404`, and spoofed `userId` rejection.
4. Keep `git diff --stat main...HEAD` under **400 LOC** (excluding lockfiles), run `npm run verify` and your `verify-pr` Skill, open a PR, and merge once GitHub Actions CI is green.

### Exercise 15.13: Reading Lists — Frontend & Playwright E2E Vertical Slice PR

Pull `main`, create `feat/reading-lists-frontend`, and start a **fresh agent session** for **Slice 2**:

1. In `frontend/src/`, fetch `GET /api/readinglists` when logged in, render a **Reading List** section, add an *Add to reading list* action on blog cards (`POST /api/readinglists`), and add a *Mark as read* / *Mark as unread* toggle (`PATCH /api/readinglists/:id`) using the shared contracts from `shared/schemas.ts`.
2. Add Vitest + Testing Library coverage in `frontend/src/` and a Playwright E2E test in `e2e/` verifying: log in as `alice` → add a blog → mark as read → `page.reload()` → assert item and read state persist.
3. Keep the diff under **400 LOC**, run `npm run verify` and `npm run test:e2e` (with `dev:backend` stopped), open a PR, and merge after green CI.

---

## 3. Tamper-Resistant Verification: SHA-256 Test Immutability

Even with CI, a local agent told *"make tests pass"* can edit a failing `.test.ts` file before you inspect `git diff`. You can detect **test tampering** deterministically in TypeScript by hashing every test file (`*.test.ts`, `*.test.tsx`, `e2e/*.spec.ts`) with `node:crypto` SHA-256 before an agent run and comparing digests afterward:

```typescript
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function hashTestFiles(dir: string): Map<string, string> {
  const hashes = new Map<string, string>();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const [k, v] of hashTestFiles(fullPath)) hashes.set(k, v);
    } else if (/(\.test\.[jt]sx?|\.spec\.ts)$/.test(entry.name)) {
      hashes.set(fullPath, createHash('sha256').update(readFileSync(fullPath)).digest('hex'));
    }
  }
  return hashes;
}
```

If any digest changes—or a test file is added or removed without authorization—the check exits non-zero immediately.

---

### Exercise 15.14: Fresh-Context Review & SHA-256 Test-Immutability Guard

1. **Fresh-context review (`reports/15-14-fresh-review.md`):** Create a temporary `git worktree` (or open a brand-new read-only agent session with zero prior chat history), give it only `bloglist-legacy/specs/reading-lists.md` and the combined Reading Lists diff (`git diff`), and ask it to audit for Non-Goals violations, missing auth checks, or `as` casts. Record any findings (and fixes, if needed) in `reports/15-14-fresh-review.md`, then clean up any temporary worktree (`git worktree remove ...`).
2. **SHA-256 test-immutability script (`bloglist-legacy/scripts/check-test-immutability.ts`):** Add `"scripts/**/*.ts"` to `bloglist-legacy/tsconfig.json` and build a standalone Node 24 CLI script supporting:
   - `--snapshot`: writes a JSON manifest of SHA-256 hashes for all `*.test.ts`, `*.test.tsx`, and `e2e/*.spec.ts` files (for example, to `.test-hashes.json`—add it to `.gitignore`).
   - `--verify`: compares current test-file hashes against the saved snapshot and exits non-zero with a clear diff list if any test file was modified, added, or deleted.
3. Prove it works: run `--snapshot`, temporarily modify one character in a test file, run `--verify` and confirm it fails non-zero, then restore the file (`git restore`) and confirm `--verify` + `npm run verify` pass. Commit and push.

---

## Chapter Summary

1. **Plain-Markdown specifications (`15.11`):** You authored `bloglist-legacy/specs/reading-lists.md` with Why, Non-Goals, SQLite migration safety, shared Zod contracts, `WHEN`/`THEN` scenarios, and an Authorization Matrix before generating code.
2. **Vertical-slice PR delivery (`15.12`–`15.13`):** You shipped Reading Lists as two `<400` LOC CI-verified PRs (backend first, then frontend + Playwright E2E) using fresh agent sessions and `shared/schemas.ts` as the cross-layer contract.
3. **Isolated-context review & tamper-resistant checks (`15.14`):** You used a fresh-context read-only review (with `git worktree`) to audit your diff against the spec and built `scripts/check-test-immutability.ts` to catch test-file tampering deterministically via SHA-256.

---

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md) | [Next: Chapter 5 →](chapter-5.md)
