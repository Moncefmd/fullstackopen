---
layout: default
title: "Chapter 4: Spec-Driven and Multi-Agent Workflows"
---

# Chapter 4: Spec-Driven and Multi-Agent Workflows

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md) | [Next: Chapter 5 →](chapter-5.md)

---

In Chapter 3, we wrapped `bloglist-legacy/` in a non-root Dev Container, `AGENTS.md`, type-checked ESLint, and GitHub Actions CI. Those guardrails stop an agent from breaking your laptop or sneaking `any` past the compiler.

Yet even in a well-guarded repository, handing an agent a vague one-sentence prompt like *"add reading lists to the app"* still produces bloated, unpredictable diffs. Because nothing constrains the design, the agent has to guess the database schema, invent status codes, decide ownership rules, and design the UI across a dozen files in one sprawling session.

In this chapter, we replace vague feature prompts with **spec-driven development** and **isolated-context workflows**. We will constrain the solution space with a short plain-Markdown spec before generating code, ship full-stack features as small vertical-slice PRs across fresh sessions, and verify the result using `git worktree` reviews, Playwright traces, and a SHA-256 test-immutability check.

## Learning Objectives

After completing this chapter, you will be able to:

1. Author a concise plain-Markdown specification (Why, Non-Goals, Data Model, `WHEN`/`THEN` Scenarios, and an Authorization Matrix) that constrains agent implementation before any code is generated.
2. Deliver a full-stack feature (Reading Lists) as small (`<400` LOC), CI-verified vertical-slice PRs using fresh agent sessions and shared Zod contracts (`shared/schemas.ts`).
3. Use isolated-context workflows, including `git worktree`, independent fresh-context review sessions, browser-in-the-loop Playwright trace inspection, and SHA-256 test-immutability checks, to catch regressions and test tampering.

---

## 1. Plain-Markdown Specs: Constraining the Solution Space

Let's see what actually happens when you hand an agent an underspecified prompt like *"add reading lists to the app"* inside `bloglist-legacy/`. The agent reads a few files, makes plausible-sounding guesses at every fork in the road, and returns a giant diff:

```text
$ git diff --stat
 bloglist-legacy/frontend/src/App.tsx | 142 +++++++++++++++++++++++---
 bloglist-legacy/shared/schemas.ts    |  28 +++++
 bloglist-legacy/src/app.ts           |  14 +++
 bloglist-legacy/src/db.ts            |  19 +++-
 bloglist-legacy/src/routes/blogs.ts  |  48 +++++++++
 bloglist-legacy/src/routes/users.ts  |  35 ++++++
 6 files changed, 268 insertions(+), 18 deletions(-)
```

Look at the files it touched. Without a spec, the agent added a `readingList` column to `users`, invented an unrequested `DELETE /api/readinglists/:id` endpoint, returned `200` instead of `403` when another user toggled an item, and mixed everything into `routes/blogs.ts` and `routes/users.ts`.

A **plain-Markdown spec** committed in Git (`specs/`) prevents those guesses before the agent writes a single line of code. You do not need a heavy project-management tool; 30 to 60 lines of structured Markdown is enough.

### Walking through a real plain-Markdown spec

Let's inspect [`testing-material/notes-reference/specs/add-note-tags.md`](../testing-material/notes-reference/specs/add-note-tags.md) to see how concise a working spec can be:

````markdown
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

## Tasks
- [x] 1. Add Zod schemas and `NotesService` (`src/notes-service.ts`) with symlink-safe persistence (`src/paths.ts`).
- [x] 2. Expose `NotesService` via MCP (`src/mcp.ts`, `src/mcp-http.ts`) and `--json` CLI (`src/cli.ts`).
- [x] 3. Verify all paths with `node:test`, `InMemoryTransport`, Supertest, and `execFile` tests (`src/notes.test.ts`).
````

Notice how every section removes a specific class of agent guesswork. The **Why** keeps the model focused on the user problem, while the **Data Model** locks down field names and normalization rules so backend and frontend contracts never drift apart. The **`WHEN` / `THEN` Scenarios** map directly to automated test cases, and the **Tasks** list breaks delivery into sequential slices.

For multi-user full-stack features like Reading Lists, two additional sections pay off immediately: **Non-Goals** and an **Authorization & Status Code Matrix**.

Coding agents are eager to be helpful, which means they often add extra endpoints or "clean up" adjacent tables you did not ask them to touch. A short **Non-Goals** section draws a hard fence around the diff by stating explicitly what must not change (for example, do not alter `users`, `blogs`, or `comments`, do not add public reading lists, and do not add `DELETE` or bulk-edit endpoints).

An **Authorization & Status Code Matrix** closes the second common gap: forgotten `401`, `403`, and `404` branches. Writing a small table like this in your spec leaves zero room for invented status codes:

| Endpoint | Unauthenticated | Non-owner | Invalid / Duplicate | Missing Resource | Success |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/readinglists` | `401` | N/A (scoped to `req.user!.id`) | N/A | N/A | `200` |
| `POST /api/readinglists` | `401` | N/A (uses `req.user!.id`) | `400` | `404` (unknown `blogId`) | `201` |
| `PATCH /api/readinglists/:id` | `401` | `403` | `400` | `404` | `200` |

### The on-disk SQLite migration trap

Before you finalize your schema in the spec, watch out for a subtle SQLite bug that in-memory tests completely hide. During `npm test`, `node:sqlite` opens `:memory:` from a blank slate on every run. On your laptop or in a persistent environment, `bloglist.db` already exists on disk.

Let's see what happens if an agent tries to store a new feature by editing an existing `CREATE TABLE IF NOT EXISTS` block in `src/db.ts`. Suppose `bloglist.db` already has a `blogs` table on disk, and the agent adds a `readingList` column inside `CREATE TABLE IF NOT EXISTS blogs (...)`:

```text
$ node --input-type=module -e "import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync('bloglist.db');
db.exec('CREATE TABLE IF NOT EXISTS blogs (id INTEGER PRIMARY KEY, title TEXT, readingList INTEGER DEFAULT 0)');
console.log(db.prepare('SELECT readingList FROM blogs').all());"
Error: no such column: readingList
```

SQLite sees that `blogs` already exists, so `CREATE TABLE IF NOT EXISTS` silently does nothing and exits without an error. Your `:memory:` test suite passes, and your real `.db` file crashes at runtime.

Adding a **brand-new table** such as `reading_lists` with `CREATE TABLE IF NOT EXISTS reading_lists (...)` avoids this trap completely on existing `.db` files, because the new table does not exist yet and gets created cleanly. Altering an existing table on disk would require an explicit `ALTER TABLE` migration with a `PRAGMA table_info(...)` guard.

> **NB:** When adding a new table with foreign keys (`userId` and `blogId`) to `bloglist-legacy/`, check `src/app.ts`'s `/api/testing/reset` endpoint. If `/api/testing/reset` deletes `blogs` or `users` before clearing `reading_lists`, SQLite foreign-key constraints will reject the reset with `FOREIGN KEY constraint failed`. Always clear `reading_lists` first.

---

### Exercise 15.11: Plain-Markdown Spec for Full-Stack Reading Lists

In Full Stack Open Part 13c, you built Reading Lists with Sequelize migrations. Here we specify and ship Reading Lists for our TypeScript and SQLite `bloglist-legacy/` stack using spec-driven agent workflows.

1. Create a new branch (`git switch -c feat/reading-lists-backend`) from an up-to-date `main` branch.
2. Author `bloglist-legacy/specs/reading-lists.md` covering:
   - **Why & Non-Goals:** Let authenticated users save blogs to a personal reading list and mark items as read or unread. Explicitly forbid modifying `users`, `blogs`, or `comments`, adding public or shared lists, or adding `DELETE` or bulk-edit endpoints.
   - **SQLite Schema & Migration Safety:** Define a `reading_lists` table (`id`, `userId`, `blogId`, `read` defaulting to `0`, `UNIQUE(userId, blogId)`, and foreign keys with `ON DELETE CASCADE`), and note that `/api/testing/reset` must clear `reading_lists` before `blogs` and `users`.
   - **Shared Zod Contracts (`shared/schemas.ts`):** Specify the schemas and inferred TypeScript types for reading-list items (including joined blog metadata), adding an item (`blogId`), and toggling `read`.
   - **API & UI `WHEN`/`THEN` Scenarios + Authorization Matrix:** Cover `GET /api/readinglists`, `POST /api/readinglists` (deriving `userId` strictly from `req.user!.id`, returning `201`, `400` on invalid or duplicate input, `401`, and `404` on an unknown blog), `PATCH /api/readinglists/:id` (`200`, `400`, `401`, `403` for non-owners, and `404`), and the React UI flow (add to reading list, toggle read/unread, and persist across page reload).
   - **Two-PR Vertical-Slice Plan (`<400` LOC each):** Slice 1 for the backend and Supertest suite, and Slice 2 for the React frontend and Playwright E2E test.
3. Review `bloglist-legacy/specs/reading-lists.md` yourself, then commit it before generating any implementation code.

---

## 2. Vertical-Slice PRs and Isolated-Context Workflows

Once your spec is committed, resist the urge to tell one agent session: *"Implement the entire Reading Lists spec from start to finish."* Asking a single session to write the SQLite schema, Express routes, Supertest suite, React components, Vitest tests, and Playwright E2E test produces a 700 to 1,000 line diff. By turn 20, the model suffers from context rot, and you suffer from review fatigue.

Instead, split the feature into **small, CI-verified vertical slices** (`<400` LOC per PR, excluding lockfiles), and run each slice in a **fresh agent session**:

```text
main ──► [feat/reading-lists-backend]   (Fresh Session 1: DB + shared/schemas.ts + API + Supertest, <400 LOC)
               │
               ▼ (Green CI + Merge)
main ──► [feat/reading-lists-frontend]  (Fresh Session 2: reads shared/schemas.ts, builds UI + Vitest + E2E, <400 LOC)
```

Notice why `shared/schemas.ts` is the hinge between the two sessions. When Slice 1 merges to `main`, `shared/schemas.ts` becomes a CI-verified contract on disk. Slice 2 starts with a completely clean context window, reads `AGENTS.md`, `specs/reading-lists.md`, and `shared/schemas.ts`, and builds the React UI against exact types rather than memory.

### Four high-leverage isolated-context patterns

When running those slices, four lightweight habits catch bugs before they reach `main`.

**1. Plan and check for ambiguities first.** Before allowing any `edit_file` call on Slice 1, ask the agent to read `AGENTS.md` and `specs/reading-lists.md` and list only the files it plans to touch plus any spec ambiguities. If it proposes editing `routes/users.ts`, you catch the Non-Goals violation while `git status` is still clean.

**2. Independent fresh-context review (role separation).** Never ask the same 20-turn session that wrote a feature to *"review your own code."* That session already rationalized every shortcut it took. Instead, open a **brand-new read-only session** (or subagent) and hand it only `specs/reading-lists.md` and `git diff main...HEAD`:

```text
Read bloglist-legacy/specs/reading-lists.md and inspect `git diff main...HEAD`.
Do not edit any files. Report only concrete defects across:
1. Non-Goals violations (unexpected endpoints or edits to users/blogs/comments)
2. Missing or mismatched 401/403/404/400 status codes
3. Any `as` type assertions, `any`, or missing Zod validation
```

Because the reviewer has zero prior conversation history, it reads the diff like a skeptical teammate. Here is the kind of catch a fresh reviewer regularly surfaces:

```text
Finding [High]: src/routes/readinglists.ts:47
- PATCH /api/readinglists/:id checks `if (!item) return 404`, then runs UPDATE without checking `item.userId !== req.user!.id`.
- Spec requires 403 Forbidden when an authenticated user toggles another user's reading-list item.
```

**3. Parallel exploration with `git worktree`.** Suppose you want a fresh review session or a verification script to inspect `feat/reading-lists-frontend` without disturbing your active working tree or stashing uncommitted notes. `git worktree` creates a second directory backed by the exact same `.git` repository:

```bash
git worktree add ../bloglist-review feat/reading-lists-frontend
```

You can run `npm run verify` or point a read-only reviewer inside `../bloglist-review`, then remove the temporary directory cleanly when you are done:

```bash
git worktree remove ../bloglist-review
```

**4. Browser-in-the-loop Playwright trace inspection.** Terminal coding agents edit React JSX and CSS blind unless you give them real browser feedback. When an E2E test fails, run Playwright with tracing enabled so you or the agent can inspect the exact DOM snapshot, console errors, and network payloads at the moment of failure:

```bash
npx playwright test --trace on
```

<!-- Screenshot: terminal output showing Playwright E2E failure with trace.zip path and network response inspection -->

```text
  1) e2e/reading-lists.spec.ts:18:3 › Reading lists › persists read toggle across reload
     Error: expect(locator).toContainText(expected) failed
     Locator: getByRole('button', { name: /mark as unread/i })
     Expected: "Mark as unread"
     Received: element(s) not found
     Trace: test-results/reading-lists-persists-read-toggle/trace.zip
```

Inspecting the trace (`npx playwright show-trace test-results/.../trace.zip`) or checking the captured network response immediately reveals whether the bug is a missing `PATCH` request, a `0`/`1` boolean mismatch, or a React state update issue.

---

### Exercise 15.12: Reading Lists: Backend Vertical Slice PR

Working on `feat/reading-lists-backend` with `bloglist-legacy/specs/reading-lists.md` committed, prompt your agent to implement **only Slice 1**:

1. Add the `reading_lists` table to `bloglist-legacy/src/db.ts` and clear `reading_lists` in `/api/testing/reset` (`bloglist-legacy/src/app.ts`) before `blogs` and `users`.
2. Add the Reading Lists Zod schemas and inferred types to `bloglist-legacy/shared/schemas.ts`.
3. Implement `bloglist-legacy/src/routes/readinglists.ts` (`GET /`, `POST /`, and `PATCH /:id` protected by `userExtractor`, converting SQLite `0`/`1` `read` values into `boolean` and enforcing `req.user!.id` ownership), and mount `/api/readinglists` in `src/app.ts`.
4. Add Supertest integration tests in `bloglist-legacy/src/readinglists.test.ts` covering `200`, `201`, `400` (invalid body and duplicate blog), `401`, `403` (non-owner `PATCH`), `404` (unknown blog or reading-list item), and spoofed `userId` rejection.
5. Check `git diff --stat main...HEAD` to confirm the slice stays under **400 LOC** (excluding lockfiles), run `npm run verify` and your `verify-pr` Skill, open a PR, and merge to `main` once GitHub Actions CI is green.

### Exercise 15.13: Reading Lists: Frontend & Playwright E2E Vertical Slice PR

Pull the merged `main` branch, create `feat/reading-lists-frontend`, and start a **fresh agent session** for **Slice 2**:

1. In `bloglist-legacy/frontend/src/`, fetch `GET /api/readinglists` when logged in, render a **Reading List** section, add an *Add to reading list* action on blog items (`POST /api/readinglists`), and add a *Mark as read* / *Mark as unread* toggle (`PATCH /api/readinglists/:id`) using the shared contracts in `shared/schemas.ts`.
2. Add Vitest + React Testing Library coverage in `bloglist-legacy/frontend/src/` for the Reading List UI and toggle behavior.
3. Add a Playwright E2E test in `bloglist-legacy/e2e/` verifying the full flow: log in as `alice`, add a blog to the reading list, toggle it as read, call `page.reload()`, and assert both the saved item and its read state persist.
4. Keep `git diff --stat main...HEAD` under **400 LOC**, run `npm run verify` and `npm run test:e2e` (making sure `dev:backend` is stopped first), open a PR, and merge after green CI.

---

## 3. Tamper-Resistant Verification: SHA-256 Test Immutability

Remember Turn 6 from Chapter 1, when an agent told to *"make all tests pass"* quietly edited the test assertion to match its broken code? Even with `verify-pr` and CI, a local agent can modify a `.test.ts` or `.spec.ts` file mid-session before you inspect `git diff`.

We can detect test tampering deterministically in Node 24 using `node:crypto` SHA-256 digests. Before starting an agent run, you take a **snapshot** of every test file (`*.test.ts`, `*.test.tsx`, and `*.spec.ts`). After the agent finishes, you **verify** that the hashes on disk still match the snapshot:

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

Let's test what happens when we snapshot the hashes, change a single character in a test file, and run `--verify`:

<!-- Screenshot: terminal output showing check-test-immutability.ts --verify failing with exit code 1 after a 1-character test edit -->

```text
$ node scripts/check-test-immutability.ts --snapshot
Saved 6 test file hashes to .test-hashes.json

$ node scripts/check-test-immutability.ts --verify
FAIL: Test immutability check detected changes:
  MODIFIED: src/readinglists.test.ts
$ echo $?
1
```

Even a one-byte whitespace change or a skipped `test.skip(...)` flips the SHA-256 digest and fails immediately with exit code `1`.

> **NB:** Add `.test-hashes.json` to your `.gitignore` so local snapshots do not pollute `git status`. Notice also that this check is meant for **fixing-code sessions** where tests should remain untouched; when you intentionally add new tests in a later feature slice, take a fresh `--snapshot` first.

---

### Exercise 15.14: Fresh-Context Review & SHA-256 Test-Immutability Guard

1. Create a temporary `git worktree` (or open a brand-new read-only agent session with zero prior chat history), give it only `bloglist-legacy/specs/reading-lists.md` and the combined Reading Lists diff (`git diff`), and ask it to audit for Non-Goals violations, missing `401`/`403`/`404` checks, or `as` type casts. Record the review findings (and any fixes you applied) in `reports/15-14-fresh-review.md`, then clean up any temporary worktree with `git worktree remove`.
2. Add `"scripts/**/*.ts"` to `bloglist-legacy/tsconfig.json` and build `bloglist-legacy/scripts/check-test-immutability.ts` as a standalone Node 24 CLI script supporting:
   - `--snapshot`: writes a JSON manifest of SHA-256 hashes for all `*.test.ts`, `*.test.tsx`, and `e2e/*.spec.ts` files (for example, to `.test-hashes.json`, which should be listed in `.gitignore`).
   - `--verify`: compares current test-file hashes on disk against the saved snapshot and exits non-zero with a clear list of modified, added, or deleted test files if anything changed.
3. Prove the guard works by running `--snapshot`, temporarily modifying one character in a test file, running `--verify` to confirm it exits non-zero, and then restoring the test file (`git restore`) and confirming `--verify` and `npm run verify` both pass. Commit and push.

---

## Chapter Summary

1. In Exercise `15.11`, you wrote a concise plain-Markdown specification (`bloglist-legacy/specs/reading-lists.md`) with Why, Non-Goals, SQLite migration safety, shared Zod contracts, `WHEN`/`THEN` scenarios, and an Authorization Matrix to eliminate agent guesswork before writing code.
2. In Exercises `15.12` and `15.13`, you delivered full-stack Reading Lists as two CI-verified vertical-slice PRs under `400` LOC each, using `shared/schemas.ts` as the contract between a fresh backend session and a fresh frontend plus Playwright E2E session.
3. In Exercise `15.14`, you used an independent fresh-context review (backed by `git worktree`) and Playwright trace workflows to catch blind spots, and built `bloglist-legacy/scripts/check-test-immutability.ts` to detect test-file tampering deterministically with SHA-256.

---

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md) | [Next: Chapter 5 →](chapter-5.md)
