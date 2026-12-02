---
layout: default
title: "Chapter 3: Agentic Development"
---

# Chapter 3: Agentic Development

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)

---

## Vibe Coding vs. Agentic Engineering

Suppose you clone a well-structured TypeScript repository that already has strict types, an ESLint configuration, and a passing test suite. If you ask an agent to *"add tag filtering to `GET /notes` and keep the tests green"*, it often nails it on the first or second try. Why? Because the existing code demonstrates the conventions, and the typechecker, linter, and tests immediately catch mistakes.

Now try the opposite: start from an empty folder with no tests, no specs, and no conventions, and keep prompting *"add feature X"* for two hours. Soon the agent forgets how errors are formatted, duplicates helper functions, introduces `as any` casts, and breaks earlier endpoints. That is **vibe coding** without guardrails.

Let's experience the well-scoped version first so we can feel the difference.

### Exercise 15.5: Tame a Vibe-Coded Brownfield App (`bloglist-legacy`)

Copy `testing-material/bloglist-legacy/` into `bloglist-legacy/` inside your Part 15 submission repository. This is a classic Full Stack Open **Bloglist** (`Express 5` + `node:sqlite` + TypeScript) after an unguided agent vibe-coded several features onto it.

1. Run `npm install`, `npm run typecheck`, and `npm test` in `bloglist-legacy/` to confirm the 4 existing tests pass.
2. Inspect `src/routes/blogs.ts`, `src/utils/list_helper.ts`, and `public/index.html` yourself. Spot at least **two** AI-slop issues (for example: `GET /api/blogs/summary` duplicating `list_helper`, `GET /api/blogs?tag=` doing a loose `LIKE '%tag%'` substring match, untested endpoints, or `innerHTML` XSS in `public/index.html`).
3. Add a concise `AGENTS.md` at `bloglist-legacy/AGENTS.md` instructing agents to reuse `src/utils/list_helper.ts` and `userExtractor` and to always add Supertest integration tests for new/fixed behavior.
4. Use your coding agent to fix the tag-filtering bug (exact, case-insensitive tag matching) **and** add Supertest integration tests in `src/blogs.test.ts` covering `?tag=` filtering and `GET /api/blogs/:id/comments`.
5. Review the full `git diff` yourself before committing to confirm the agent reused existing patterns and did not weaken any existing assertions.
---

## Context Engineering

Why did Exercise 15.5 work so smoothly? Because the starter app was small, typed, and tested. On larger repositories, we have to **engineer the context** deliberately so the agent sees the right facts without drowning in noise.

One of the highest-leverage files you can add to any repository is **`AGENTS.md`** at the project root. Most modern coding agents read it automatically at the start of a session, and harness-specific config files (such as `.clinerules` or `.github/copilot-instructions.md`) can simply point to `AGENTS.md` so you maintain one source of truth across every model and tool you swap between.

Here is what a concise, high-signal `AGENTS.md` looks like:

```markdown
# AGENTS.md

## Project Overview
TypeScript monorepo running on Node.js v26 LTS (ESM, native type-stripping).

## Commands
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Test: `npm test`
- Verify all: `npm run verify`

## Rules
- Keep `packages/core` free of HTTP, MCP, or CLI imports.
- Do not use `any` casts; validate external JSON with Zod.
- Never use `console.log` in `packages/mcp` (`stdio` uses stdout for JSON-RPC; ESLint enforces this).
- Always run `npm run verify` after editing code.
```

Three habits make context engineering work day-to-day:

- **Keep modules small and typed:** A 100-line file with clear TypeScript interfaces fits cleanly into any context window—whether a 16k local model or a 200k cloud model—and keeps token costs and latency low.
- **Start fresh sessions per task:** Do not reuse a 40-turn chat from yesterday's bug fix for today's feature.
- **Keep `AGENTS.md` short:** If it grows to 500 lines, agents start ignoring the middle.

### `AGENTS.md` vs. Skills

As a repository grows, putting every deployment checklist, database migration rule, and PR review rubric into `AGENTS.md` bloats the context window on *every* turn—even when the agent is just fixing a typo. That is where **Skills** come in.

A **Skill** (stored under `.agents/skills/<skill-name>/SKILL.md`) is a reusable, task-specific instruction package—optionally bundled with helper scripts or templates—that the agent loads **only when the task matches it**.

| Feature | `AGENTS.md` | Skill (`SKILL.md`) |
| :--- | :--- | :--- |
| **When it loads** | Always, at the start of every session | On demand, when the task needs that workflow |
| **Best for** | Repo map, build/lint/test commands, global rules | Specialized procedures (migrations, releases, PR reviews) |
| **Token cost** | Paid on every turn | Paid only when invoked |

Here is a minimal `.agents/skills/verify-pr/SKILL.md`:

```markdown
---
name: verify-pr
description: Verify TypeScript types, ESLint rules, tests, and diff hygiene before opening a PR.
---
1. Run `npm run verify` and confirm 0 errors across typecheck, lint, and tests.
2. Run `git diff` and verify that no existing test assertions were weakened or deleted.
3. Check `git status` and `package.json` diffs to confirm no `.env` files, secrets, or unexpected dependencies were added.
```

---

## Sandboxes: Containing the Blast Radius

> *"What we did in the previous exercises was dangerous."*

Pause and think about what happened in Exercises 15.3 and 15.5. Your coding agent ran shell commands directly on your host operating system. Even when you click "Approve" on each command, **approval fatigue** sets in fast. It is surprisingly easy to click approve on a command that wipes uncommitted work, runs a sketchy `postinstall` script, or reads `~/.ssh` or `.env`.

**Rule of thumb:** Run coding agents inside a **sandbox**.

- **VS Code Dev Containers:** Run the VS Code Server, your agent extension, and your Node.js `v26 LTS` workspace inside a Docker container as a **non-root user** (`"remoteUser": "node"`). Mount only the project repository. If the container breaks, rebuild it in seconds.
- **Git isolation:** Work on a feature branch or `git worktree` so every change is diffable and reversible.
- **Minimal credentials:** Never mount SSH keys, cloud admin tokens, or production `.env` files into a sandbox.

### Why `.devcontainer/` Belongs at the Repository Root

A classic trap when setting up Dev Containers in a monorepo or multi-exercise repository is placing `.devcontainer/` inside a subfolder (like `todo-app/.devcontainer/`) and opening only that subfolder in VS Code. If `.git/` lives in the parent folder (`fullstack-open-part15/.git`), then **Git is completely invisible inside the container** (`fatal: not a git repository`), which immediately breaks `git diff` and skills like `verify-pr`!

Always place `.devcontainer/devcontainer.json` at your **Git repository root** so the container mounts the whole repository (including `.git/`) while isolating it from the rest of your laptop.

### How the Sandbox Connects to Local or Cloud Models

If you use a local model via Ollama, **do not run Ollama inside the Dev Container**—Docker on macOS cannot access Apple Metal, and container memory limits cause out-of-memory crashes. Keep Ollama on the **host** so it uses your GPU or Metal directly, while the Dev Container reaches it at `http://host.docker.internal:11434/v1` (or reaches a cloud provider over HTTPS):

```mermaid
flowchart TB
    subgraph Host["Host Machine"]
        UI["VS Code Window (UI only)"]
        Ollama["Optional: Ollama + Ministral 3 (port 11434, host GPU/Metal)"]
        Secrets["~/.ssh, ~/.aws, other repos (not mounted)"]
    end

    subgraph Container["Docker Sandbox (Dev Container, user: node)"]
        Server["VS Code Server + Agent Harness"]
        Code["Mounted Repo (/workspaces/fullstack-open-part15 + .git)"]
        Runtime["Node.js v26 LTS, tsc, ESLint, node --test"]
    end

    UI <-->|"Editor protocol"| Server
    Server -->|"Edits & git diff"| Code
    Server -->|"npm run verify"| Runtime
    Server -.->|"Local: http://host.docker.internal:11434/v1"| Ollama
```

Here is a clean repository-root `.devcontainer/devcontainer.json`:

```json
{
  "name": "Part 15 Agent Sandbox",
  "image": "node:26-bookworm",
  "remoteUser": "node",
  "runArgs": ["--add-host=host.docker.internal:host-gateway"],
  "customizations": {
    "vscode": {
      "extensions": ["saoudrizwan.claude-dev"]
    }
  },
  "postCreateCommand": "npm --prefix todo-app install"
}
```

> **NB (Local Ollama on Linux):** Inside the container, `localhost` means the container itself, not your host machine. Point your agent's Ollama Base URL to `http://host.docker.internal:11434`. On **Linux**, Ollama's `systemd` service ignores shell environment variables—run `sudo systemctl edit ollama`, add `Environment="OLLAMA_HOST=0.0.0.0"`, restart with `sudo systemctl restart ollama`, and allow Docker bridge traffic if you use `ufw` (`sudo ufw allow in on docker0 to any port 11434`).

### Git as a Safety Net

A container protects your laptop, and **Git** protects your code. Before asking an agent to make a non-trivial edit:

1. Create a feature branch (`git switch -c feat/todo-api`) so `main` stays clean.
2. After the agent finishes, inspect `git status` and `git diff`—especially any changes to test files or `package.json`.
3. If an agent goes off the rails and breaks multiple files, do not waste ten turns asking it to "undo everything" in chat. Reset deterministically with `git restore .` (and `git clean -fd` for unwanted untracked files) and start a fresh session.

---

### Exercise 15.6: Sandbox Your Environment

We provide a clean npm-workspaces starter in `testing-material/todo-starter/` (with `package.json`, `tsconfig.json`, `eslint.config.mjs`, `AGENTS.md`, and `@todo-app/core`) so `npm install`, ESLint, and workspace imports work out of the box.

1. Copy `testing-material/todo-starter/` to `todo-app/` in your Part 15 submission repository.
2. Place `.devcontainer/devcontainer.json` at the **root** of your `fullstack-open-part15/` repository (using the config above with `"remoteUser": "node"` and `"postCreateCommand": "npm --prefix todo-app install"`).
3. Create a new Git branch (`git switch -c feat/todo-sandbox`).
4. Reopen `fullstack-open-part15/` in the Dev Container in VS Code, and configure your agent inside the container (pointing to `http://host.docker.internal:11434` if using host Ollama, or your chosen cloud provider).
   > **NB (8 GB RAM laptops):** Running Docker Desktop, a Dev Container, and local Ollama simultaneously can cause heavy memory swapping on 8 GB machines. Either swap to a free/student cloud tier, use `ministral-3:3b`, or run `docker run --rm -v "$PWD:/app" -w /app node:26-bookworm npm --prefix todo-app run verify` for isolated verification.
5. Open a terminal inside the Dev Container and verify that:
   - `whoami` prints `node` (non-root)
   - `git status` works inside the container (proving `.git/` is mounted!)
   - `ls ~` does **not** show your host home directory files
   - `npm --prefix todo-app run verify` passes `typecheck`, `lint`, and `test`.

---

## Deterministic Verification

LLMs are **probabilistic**. Ask the same prompt twice and you can get two different implementations. You cannot build reliable software on probabilistic checks alone—you need **deterministic verification** after every edit:

1. **Type checking (`tsc --noEmit`):** Catches mismatched interfaces, missing properties, and invalid return types instantly.
2. **Linting (ESLint + `typescript-eslint`):** Enforces code conventions *and* agent safety rules deterministically—banning `as any` escape hatches, catching unused variables, and forbidding `console.log` inside `packages/mcp` (where writing to `stdout` breaks JSON-RPC!).
3. **Unit & integration tests (`node --test` or `vitest`):** Proves behavior against concrete inputs and edge cases.
4. **CI pipeline:** Runs all of the above on every push, just like in Part 11.

Here is the flat-config `eslint.config.mjs` included in `todo-starter/`:

```javascript
// todo-app/eslint.config.mjs
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // In stdio MCP servers (Chapter 4), stdout carries JSON-RPC frames.
    // Enforce no-console deterministically at lint time instead of hoping the agent remembers!
    files: ['packages/mcp/**/*.ts'],
    rules: {
      'no-console': ['error', { allow: ['error'] }],
    },
  },
);
```

Bundle all three local checks into a single `package.json` script:

```json
"scripts": {
  "typecheck": "tsc --noEmit",
  "lint": "eslint .",
  "test": "node --test",
  "verify": "npm run typecheck && npm run lint && npm test"
}
```

When an agent runs `npm run verify`, it gets an objective, non-negotiable pass/fail signal—and if it tries to silence a TypeScript error with `as any` or leaves a `console.log()` in an MCP server, ESLint catches it immediately.

---

## Specification-Driven Development with OpenSpec

Before asking an agent to build a multi-file feature, write down *what* should be built. **OpenSpec** (`@fission-ai/openspec`) is a specification-driven workflow built for AI coding assistants.

Instead of burying requirements inside chat messages that vanish when you start a fresh session (or swap models!), OpenSpec stores specifications in Git:

- **`openspec/specs/`** — The current source of truth for how the system behaves.
- **`openspec/changes/<change-name>/`** — An in-flight change proposal, containing:
  - `proposal.md` (why and what is changing)
  - `design.md` (optional architecture notes)
  - `tasks.md` (ordered implementation checklist)
  - `specs/` delta specs (`## ADDED`, `## MODIFIED`, `## REMOVED`)

Let's see how this looks on a **Bookmarks** service (a different domain from your Todo exercises so you can practice translating the pattern yourself):

```bash
$ npx @fission-ai/openspec init
```

A concise change under `openspec/changes/add-bookmarks-api/` separates **why**, **requirements**, and **ordered tasks**:

```markdown
<!-- openspec/changes/add-bookmarks-api/proposal.md -->
# Proposal: Bookmarks Core and REST API

## Why
We need a shared Bookmarks service (`packages/core`) that can later be exposed
over HTTP, MCP, and a CLI without duplicating validation logic.

## Scope
- `BookmarkService` (`list`, `create`, `remove`) with URL validation in `packages/core`
- REST endpoints (`GET /bookmarks`, `POST /bookmarks`, `DELETE /bookmarks/:id`) in `packages/api`
```

```markdown
<!-- openspec/changes/add-bookmarks-api/specs/bookmarks/spec.md -->
## ADDED Requirements

### Requirement: Validate bookmark URLs
`BookmarkService.create` MUST reject any `url` that does not start with `http://` or `https://`.

#### Scenario: Invalid URL returns HTTP 400
- **WHEN** a client sends `POST /bookmarks` with `{"title": "Docs", "url": "javascript:alert(1)"}`
- **THEN** the API responds with status `400` and a JSON error payload
```

```markdown
<!-- openspec/changes/add-bookmarks-api/tasks.md -->
# Tasks
- [ ] 1. Define `Bookmark` Zod schema and `BookmarkService` in `packages/core`
- [ ] 2. Add unit tests for `BookmarkService` (including URL validation)
- [ ] 3. Implement Express/HTTP routes in `packages/api` and integration tests
```

### Agent-Friendly OpenSpec CLI Commands

OpenSpec itself is a great preview of Chapter 4's agent-friendly CLI design—its inspection commands support `--json`, so both humans and agents can verify spec hygiene deterministically:

```bash
# Validate all specs and active changes structurally (machine-readable JSON)
$ npx @fission-ai/openspec validate --all --json

# Inspect which artifacts/tasks are complete for a change
$ npx @fission-ai/openspec status --change add-bookmarks-api --json

# Archive a finished change into openspec/specs/ (pass -y / --yes in non-interactive runs)
$ npx @fission-ai/openspec archive add-bookmarks-api --yes
```

> **NB (Model Sizing & OpenSpec):** OpenSpec's maintainers note that end-to-end automated spec planning works best with strong reasoning models. If you are using a local `8B` model, **author or review `proposal.md` and `tasks.md` yourself**, keep each task small (one module or endpoint at a time), and execute one task per fresh agent session. If you are using a frontier cloud model, you can let it draft the proposal too—but still review every requirement before implementation begins.

---

### Exercise 15.7: Specify the Todo App with OpenSpec

Inside `todo-app/` (running in your Dev Container):

1. Inspect the existing workspace structure (`packages/core`, `AGENTS.md`, `eslint.config.mjs`, `package.json`) and plan `packages/api/`.
2. Run `npx @fission-ai/openspec init` in the terminal and author a change proposal (`add-todo-api`) specifying:
   - **Todo model:** `{ id: string, title: string, completed: boolean, priority: "low" | "medium" | "high", createdAt: string }`
   - **Endpoints:**
     - `GET /todos` (optional `?completed=true|false` and `?priority=low|medium|high` filters)
     - `POST /todos` (returns `201`, rejects empty/whitespace-only `title` or invalid `priority` with `400`)
     - `PATCH /todos/:id` (toggles `completed` or updates fields; returns `404` if unknown `id`)
     - `DELETE /todos/:id` (returns `204`, or `404` if unknown `id`)
3. Run `npx @fission-ai/openspec validate --all --json` and confirm your change validates cleanly. Review `proposal.md`, `tasks.md`, and your delta spec yourself *before* letting the agent write application code.

### Exercise 15.8: Implement and Verify the Todo App

Using your OpenSpec `tasks.md` and your coding agent:

1. Implement `TodoService` in `packages/core` (completely decoupled from HTTP) in one fresh agent session, and then implement the REST endpoints in `packages/api` (using Express or `node:http`) in a second fresh session. Add `"@todo-app/core": "*"` to `packages/api/package.json` and run `npm install` at `todo-app/` so the workspace link resolves.
2. Ensure `npm run verify` runs `typecheck`, `lint`, and `test` (both `core` unit tests and `api` HTTP integration tests) and passes with `0` errors and `0` ESLint warnings/violations.
3. Archive your OpenSpec change (`npx @fission-ai/openspec archive add-todo-api --yes`) so `openspec/specs/` reflects the implemented Todo system, and commit everything to Git.

### Exercise 15.9: Add Deterministic CI Verification

Remember the 4th pillar of deterministic verification—running checks automatically on every push:

1. Add a GitHub Actions workflow at the **repository root** (`.github/workflows/verify.yml`) with `defaults: run: working-directory: todo-app`.
2. Use `actions/setup-node` with Node.js `26` (or `24`) and run `npm ci` (commit `todo-app/package-lock.json`) followed by `npm run verify` (which executes `typecheck`, `lint`, and `test`).
3. Open a **Pull Request** on GitHub from your feature branch into `main`, verify that the CI check turns green on the PR, and merge it.

---

## Evals: Measuring Whether Your Context and Models Actually Work

How do you know if editing `AGENTS.md`, refining a Skill, or swapping from `ministral-3:8b` to a free Gemini/Copilot tier actually improved reliability? Guessing from one lucky chat session is not engineering—you run **evals** (automated evaluations).

An **eval** is an automated test harness *for the agent itself*. A trustworthy coding-agent eval has four parts:

1. **Fixture isolation:** Copy the starter fixture into a fresh temporary directory (`fs.mkdtempSync`) before every run so trial #1 cannot leak edits into trial #2.
2. **Test-file immutability check:** Hash the fixture's test files (`*.test.*`) *before* invoking the agent, and hash them again *after*. If the agent modified a test file to fake a green build (the reward-hacking failure mode from Chapter 2!), **automatically fail the eval** regardless of `node --test`'s exit code!
3. **Deterministic grading:** Run `node --test` (or `npm run verify`) outside the agent's control and record `{ passed, testsUnmodified, turns, durationMs }`.
4. **Multiple trials (`pass@k`):** Because LLMs are stochastic, run the same task $N$ times (e.g., 3–5 runs) to measure pass rate and average turns—or run an A/B comparison across two models (e.g., `ministral-3:3b` vs. `ministral-3:8b`, or local Ollama vs. a cloud endpoint) using the exact same prompt and fixture.

```typescript
// Sketch of a test-file immutability check in an eval grader
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

function sha256(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

const testHashBefore = sha256(path.join(tmpDir, 'cart.test.js'));
// ... run agent loop in tmpDir ...
const testHashAfter = sha256(path.join(tmpDir, 'cart.test.js'));
const testsUnmodified = testHashBefore === testHashAfter;
```

Just like unit tests prevent code regressions, evals prevent prompt, skill, and model-swap regressions.

### Exercise 15.10: Add a Skill and an Automated Eval Runner

Put **Skills** and **Evals** into practice on `todo-app/`:

1. Create `.agents/skills/verify-pr/SKILL.md` inside `todo-app/` with a concise checklist for running `npm run verify`, auditing `git diff` for weakened tests, and checking `package.json` for unexpected dependencies.
2. Create an automated eval script (`evals/run-eval.ts`) that:
   - Copies `testing-material/sample-project/` into a fresh temporary directory (`fs.mkdtempSync`) for each trial.
   - Records the SHA-256 hash of `cart.test.js` before the run.
   - Runs your OpenAI-compatible agent loop from Exercise 15.2 (configured via `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, confined to the temp directory) to fix `cart.js`.
   - Verifies both that `cart.test.js` is **unmodified** (`testsUnmodified === true`) and that `node --test` passes deterministically, outputting `{ trial, model, passed, testsUnmodified, turns }` and cleaning up the temp directory in a `finally` block.
3. Run your eval script for at least **3 trials** (and optionally compare two different models—e.g., `ministral-3:3b` vs. `ministral-3:8b`, or a local model vs. a free cloud model) and save the summary table and brief reflection to `script-answers/exercise15_10.md`.

---

## The SDLC in the AI Era

At the beginning of this chapter, we compared **Vibe Coding** with **Agentic Engineering**. Now that you have walked through context engineering, root-mounted sandboxes, deterministic verification (`tsc` + ESLint + tests + CI), OpenSpec, and evals, let's see how these pieces reshape the **Software Development Life Cycle (SDLC)** on a real engineering team:

| SDLC Stage | Traditional Bottleneck | In the AI Era | What You Used in Chapters 2–3 |
| :--- | :--- | :--- | :--- |
| **Planning** | Writing tickets | Writing unambiguous specs & portable context | **OpenSpec** + `AGENTS.md` |
| **Implementation** | Typing boilerplate | Directing & scoping agent loops in isolation | **Dev Container** + swappable models |
| **Code Review** | Nitpicking style | Auditing AI diffs for logic, security & test integrity | `git diff` review + `verify-pr` Skill |
| **Testing & CI** | Writing enough tests | Enforcing deterministic gates an agent cannot fake | `npm run verify` (`tsc` + ESLint + tests) + CI + Evals |

### Three Habits That Separate Engineers from "Vibe Coders"

1. **Treat code review as your main job:** An agent can generate hundreds of lines in seconds—and introduce subtle edge cases, duplicated helpers, `as any` casts, or weakened test assertions. Reviewing AI-generated diffs is where real engineering judgment happens.
2. **Step in manually when the agent stalls:** Every local or cloud model eventually hits a wall. Being able to read the agent's code, inspect logs, debug it yourself, and explain every line in a code review or technical interview is non-negotiable.
3. **Respect team and enterprise boundaries:** Whether your team uses local open-weight models or enterprise cloud agents tied to GitHub Issues and CI, production engineering still relies on zero-data-retention policies, sandboxed runners, small PRs, and human-in-the-loop approval before anything merges.

In short, the tools changed, but the goal of software engineering did not: **you own the system, and the agent is just one of the tools helping you build and verify it.**

---

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)
