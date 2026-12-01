---
layout: default
title: "Chapter 3: Agentic Development"
---

# Chapter 3: Agentic Development

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)

---

## Vibe Coding vs. Agentic Engineering

Suppose you clone a well-structured TypeScript repository that already has clean types, a linter, and a passing test suite. If you ask an agent to *"add tag filtering to `GET /notes` and keep the tests green"*, it often nails it on the first or second try. Why? Because the existing code shows the style, and the tests immediately catch mistakes.

Now try the opposite: start from an empty folder with no tests, no specs, and no conventions, and keep prompting *"add feature X"* for two hours. Soon the agent forgets how errors are formatted, breaks an earlier endpoint, and patches over bugs with hacks. That is **vibe coding** without guardrails.

Let's try the good version first so we can feel the difference.

### Exercise 15.5: Vibe a Feature onto a Tested Starter App

Copy `testing-material/starter-notes-api` into `starter-notes-api/` inside your Part 15 submission repository.

1. Run `npm install` and `npm test` in `starter-notes-api/` to confirm all 3 existing tests pass.
2. Open a fresh Cline chat and ask your agent to add **case-insensitive tag filtering** (`GET /notes?tag=work`) plus integration tests in `src/notes.test.ts` covering matching tags, non-matching tags, and no `tag` query parameter.
3. Let the agent iterate on `npm test` and `npm run typecheck` until every check passes.
4. Review the full `git diff` yourself before committing. Did the agent keep the code clean, or did it touch unrelated lines?

---

## Context Engineering

Why did Exercise 15.5 work so smoothly? Because the starter app was small, typed, and tested. On larger repositories, we have to **engineer the context** deliberately so the agent sees the right facts without drowning in noise.

One of the highest-leverage files you can add to any repo is `AGENTS.md` at the project root. Most modern coding agents read it automatically at the start of a session, and provider-specific configuration files conventionally only retain a short link or import pointing to `AGENTS.md` (if your Cline version does not auto-load `AGENTS.md`, add a `.clinerules` file pointing to it). Here is what a good, concise `AGENTS.md` looks like:

```markdown
# AGENTS.md

## Project Overview
TypeScript Todo monorepo running on Node.js v26 LTS (ESM, native type-stripping).
No database is used; state lives in memory or a local JSON file.

## Commands
- Typecheck: `npm run typecheck`
- Test: `npm test`
- Verify all: `npm run verify`

## Rules
- Keep `packages/core` free of HTTP, MCP, or CLI imports.
- Never use `console.log` in MCP servers (`stdio` uses stdout for JSON-RPC).
- Always run `npm run verify` after editing code.
```

Three habits make context engineering work day-to-day:

- **Keep modules small and typed:** A 100-line file with clear TypeScript interfaces fits cleanly into a 16k–32k local context window. A 1,500-line monolith does not.
- **Start fresh sessions per task:** Do not reuse a 40-turn chat from yesterday's bug fix for today's feature.
- **Keep `AGENTS.md` short:** If it grows to 500 lines, agents start ignoring the middle.

### `AGENTS.md` vs. Skills

As a repository grows, putting every deployment checklist, database migration rule, and API style guide into `AGENTS.md` bloats the context window on *every* turn—even when the agent is just fixing a typo. That is where **Skills** come in.

A **Skill** (typically stored under `.agents/skills/<skill-name>/SKILL.md`) is a reusable, task-specific instruction package—optionally bundled with helper scripts or templates—that the agent loads **only when the task matches it**.

| Feature | `AGENTS.md` | Skill (`SKILL.md`) |
| :--- | :--- | :--- |
| **When it loads** | Always, at the start of every session | On demand, when the task needs that workflow |
| **Best for** | Repo map, build/test commands, global rules | Specialized procedures (migrations, releases, PR reviews) |
| **Token cost** | Paid on every turn | Paid only when invoked |

Here is a minimal `.agents/skills/verify-pr/SKILL.md`:

```markdown
---
name: verify-pr
description: Verify TypeScript types, tests, and diff hygiene before opening a PR.
---
1. Run `npm run verify` and confirm 0 failures.
2. Run `git diff` and check that no test assertions were weakened or deleted.
3. Confirm no `.env` files or secrets are staged.
```

### Evals: Measuring Whether Your Context Actually Works

How do you know if editing `AGENTS.md`, adding a Skill, or switching from `ministral-3:8b` to `ministral-3:3b` actually improved your agent? You run **evals** (evaluations).

An **eval** is an automated test suite *for the agent itself*: you copy a small fixture project into a temporary directory, run your agent loop (`mini-agent.mjs` or a CLI agent) on a fixed prompt, run deterministic checks (`npm run verify`) on the result, and record **pass/fail** and **turns taken**. Just like unit tests prevent code regressions, evals prevent prompt and context regressions.

---

## Sandboxes: Containing the Blast Radius

> *"What we did in the previous exercises was dangerous."*

Pause and think about what just happened in Exercises 15.3 and 15.5. Your coding agent ran shell commands directly on your host operating system. Even when you click "Approve" on each command, **approval fatigue** sets in fast. It is surprisingly easy to click approve on a command that wipes uncommitted work, runs a sketchy `postinstall` script, or reads `~/.ssh` or `.env`.

**Rule of thumb:** Run coding agents inside a **sandbox**.

- **VS Code Dev Containers:** Run the VS Code Server, the agent extension (Cline), and your Node.js `v26 LTS` workspace inside a Docker container. Mount only the project folder. If the container breaks, rebuild it in seconds.
- **Git isolation:** Work on a feature branch or `git worktree` so every change is diffable and reversible.
- **Minimal credentials:** Never mount SSH keys, cloud tokens, or production `.env` files into a sandbox.

### How the Sandbox Connects to a Local Model

Do not run Ollama inside the Dev Container—Docker on macOS cannot access Apple Metal, and Docker Desktop memory limits often cause out-of-memory errors. Keep Ollama on the **host** so it uses your GPU or Metal directly, while the **Dev Container** isolates VS Code Server, Cline, Node.js, and your files:

```mermaid
flowchart TB
    subgraph Host["Host Machine"]
        UI["VS Code Window (UI only)"]
        Ollama["Ollama + Ministral 3 (port 11434, host GPU/Metal)"]
        Secrets["~/.ssh, ~/.aws, other repos (not mounted)"]
    end

    subgraph Container["Docker Sandbox (Dev Container)"]
        Server["VS Code Server + Cline Extension"]
        Code["Mounted Workspace (/workspaces/todo-app)"]
        Runtime["Node.js v26 LTS, tsc, ESLint, Tests"]
    end

    UI <-->|"Editor protocol"| Server
    Server -->|"Edits and shell commands"| Code
    Server -->|"Runs npm test / tsc"| Runtime
    Server -->|"http://host.docker.internal:11434"| Ollama
```

Here is a minimal `.devcontainer/devcontainer.json` you can use as a starting point:

```json
{
  "name": "Part 15 Agent Sandbox",
  "image": "node:26-bookworm",
  "runArgs": ["--add-host=host.docker.internal:host-gateway"],
  "customizations": {
    "vscode": {
      "extensions": ["saoudrizwan.claude-dev"]
    }
  },
  "postCreateCommand": "npm install"
}
```

> **NB:** Inside the container, `localhost` means the container itself, not your host machine. Point Cline's Ollama Base URL to `http://host.docker.internal:11434`. On **Linux**, Ollama's `systemd` service ignores shell environment variables—run `sudo systemctl edit ollama` and add `Environment="OLLAMA_HOST=0.0.0.0"`, restart with `sudo systemctl restart ollama`, and allow Docker bridge traffic if you use `ufw` (`sudo ufw allow in on docker0 to any port 11434`).

### Git as a Safety Net

A container protects your laptop, and **Git** protects your code. Before asking an agent to make a non-trivial edit:

1. Create a feature branch (`git switch -c feat/tag-filter`) so your `main` branch stays clean.
2. After the agent finishes, inspect `git status` and `git diff`—especially any changes to test files or `package.json`.
3. If an agent goes off the rails and breaks multiple files, do not ask it to "undo everything" in chat. Reset deterministically with `git restore .` (and `git clean -fd` for unwanted new files) and start a fresh session.

---

### Exercise 15.6: Sandbox Your Environment

We provide a clean npm-workspaces starter in `testing-material/todo-starter/` (with `package.json`, `tsconfig.json`, `.devcontainer/devcontainer.json`, `AGENTS.md`, and `@todo-app/core`) so `npm install` and workspace imports work out of the box.

1. Copy `testing-material/todo-starter/` to `todo-app/` in your Part 15 submission repository.
2. Create a new Git branch (`git switch -c feat/todo-sandbox`).
3. Reopen `todo-app/` in the Dev Container in VS Code, and configure Cline inside the container to reach host Ollama at `http://host.docker.internal:11434` (if using a local model).
   > **NB:** Opening only `todo-app/` inside the Dev Container means the parent `.git/` directory is outside the container mount. Either run `git` commands from a host terminal, or move `.devcontainer/` to your repository root (`fullstack-open-part15/.devcontainer/`) and update `postCreateCommand` to `"npm --prefix todo-app install"`.
   >
   > **NB (8 GB RAM laptops):** Running Docker Desktop, a Dev Container, and Ollama simultaneously can cause heavy memory swapping on 8 GB machines. Use `ministral-3:3b`, or run `docker run --rm -v "$PWD:/app" -w /app node:26-bookworm npm run verify` when verifying instead of keeping a Dev Container running all day.
4. Open a terminal inside the Dev Container and verify that `node --version` prints `v26.x.x`, `npm run verify` passes, and `ls ~` does **not** show your host home directory files.

---

## Deterministic Verification

LLMs are **probabilistic**. Ask the same prompt twice and you can get two different implementations. You cannot build reliable software on probabilistic checks alone—you need **deterministic verification** after every edit:

1. **Type checking (`tsc --noEmit`):** Catches mismatched interfaces, missing properties, and invalid return types instantly.
2. **Linting (ESLint):** Enforces code conventions without wasting LLM turns on style arguments.
3. **Unit & integration tests (`node --test` or `vitest`):** Proves behavior against concrete inputs and edge cases.
4. **CI pipeline:** Runs all of the above on every push, just like in Part 11.

Bundle these into a single `package.json` script:

```json
"scripts": {
  "typecheck": "tsc --noEmit",
  "test": "node --test",
  "verify": "npm run typecheck && npm test"
}
```

When an agent runs `npm run verify`, it gets an objective, non-negotiable pass/fail signal.

---

## Specification-Driven Development with OpenSpec

Before asking an agent to build a whole application, write down *what* should be built. **OpenSpec** (`Fission-AI/OpenSpec`) is a specification-driven workflow made for AI coding assistants.

Instead of burying requirements inside chat messages that get lost when you start a fresh session, OpenSpec stores specifications in your repository:

- **`openspec/specs/`** — The current source of truth for how the system behaves.
- **`openspec/changes/<change-name>/`** — An in-flight change proposal, containing:
  - `proposal.md` (why and what is changing)
  - `design.md` (optional architecture notes)
  - `tasks.md` (ordered implementation checklist)
  - `specs/` delta specs (`## ADDED`, `## MODIFIED`, `## REMOVED`)

Let's initialize OpenSpec in a project:

```bash
$ npx @fission-ai/openspec init
```

Here is what a concise `openspec/changes/add-todo-core/proposal.md` and `tasks.md` look like:

```markdown
# Proposal: Todo Core and REST API (No Database)

## Why
We need a shared, database-free Todo service that powers a REST API in Chapter 3
and an MCP server + CLI in Chapter 4.

## Scope
- In-memory store (with optional JSON file persistence) in `packages/core`
- REST endpoints (`GET /todos`, `POST /todos`, `PATCH /todos/:id`, `DELETE /todos/:id`) in `packages/api`
```

```markdown
# Tasks
- [ ] 1. Define `Todo` type (`id`, `title`, `completed`, `priority`, `createdAt`) in `packages/core`
- [ ] 2. Implement `TodoService` (`list`, `create`, `toggle`, `delete`) with validation
- [ ] 3. Add unit tests for `TodoService`
- [ ] 4. Implement HTTP endpoints in `packages/api` and integration tests
```

```markdown
# openspec/changes/add-todo-core/specs/todos/spec.md
## ADDED Requirements

### Requirement: Reject empty todo titles
`TodoService.create` MUST trim `title` and throw a validation error if it is empty.

#### Scenario: Empty title returns HTTP 400
- **WHEN** a client sends `POST /todos` with `{"title": "   "}`
- **THEN** the API responds with status `400` and a JSON error message
```

Once the agent finishes the tasks and `npm run verify` is green, archive the change so the delta specs merge into `openspec/specs/`:

```bash
$ npx @fission-ai/openspec archive add-todo-core
```

If an agent later modifies behavior outside the spec, you can either revert the code or update the spec before archiving so `openspec/specs/` stays accurate.

---

### Exercise 15.7: Specify the Todo App with OpenSpec

Inside `todo-app/` (running in your Chapter 3 Dev Container):

1. Inspect the existing workspace structure (`packages/core`, `AGENTS.md`, `package.json`) and add `packages/api/` to your plan.
2. Run `npx @fission-ai/openspec init` yourself in the terminal (it is an interactive wizard, so don't delegate it to the agent) and author a change proposal (`add-todo-api`) specifying:
   - **Todo model:** `{ id: string, title: string, completed: boolean, priority: "low" | "medium" | "high", createdAt: string }`
   - **Endpoints:**
     - `GET /todos` (optional `?completed=true|false` and `?priority=low|medium|high` filters)
     - `POST /todos` (returns `201`, rejects empty `title` or invalid `priority` with `400`)
     - `PATCH /todos/:id` (toggles `completed` or updates fields; returns `404` if unknown `id`)
     - `DELETE /todos/:id` (returns `204`, or `404` if unknown `id`)
3. Review `proposal.md` and `tasks.md` yourself *before* letting the agent write application code.

### Exercise 15.8: Implement and Verify the Todo App

Using your OpenSpec `tasks.md` and your coding agent:

1. Implement `TodoService` in `packages/core` (completely decoupled from HTTP) in one fresh Cline session, and then implement the REST endpoints in `packages/api` (using `node:http` or Express) in a second fresh session. Add `"@todo-app/core": "*"` to `packages/api/package.json` and run `npm install` at `todo-app/` so the workspace link resolves.
2. Ensure `npm run verify` runs `typecheck` and `test` (both `core` unit tests and `api` HTTP integration tests) and passes with `0` errors.
3. Archive your OpenSpec change (`npx @fission-ai/openspec archive add-todo-api`) so `openspec/specs/` reflects the implemented Todo system, and commit everything to Git.

### Exercise 15.9: Add Deterministic CI Verification

Remember the 4th pillar of deterministic verification—running checks automatically on every push:

1. Add a GitHub Actions workflow at the **repository root** (`.github/workflows/verify.yml`) with `defaults: run: working-directory: todo-app`.
2. Use `actions/setup-node` with Node.js `26` and run `npm ci` (make sure `todo-app/package-lock.json` is committed, or use `npm install`) followed by `npm run verify`.
3. Open a **Pull Request** on GitHub from your feature branch into `main`, verify that the CI check turns green on the PR, and merge it.

### Exercise 15.10: Add a Skill and an Automated Eval Script

Put **Skills** and **Evals** into practice on `todo-app/`:

1. Create `.agents/skills/verify-pr/SKILL.md` inside `todo-app/` with a concise checklist for running `npm run verify` and auditing `git diff` for weakened tests.
2. Create an automated eval script (`evals/run-eval.mjs`) that:
   - Copies `testing-material/sample-project/` into a temporary directory (`fs.mkdtempSync`)
   - Runs a local Ollama tool-calling loop (extending `mini-agent.mjs` from Exercise 15.2 with a `write_file` tool confined to that temporary directory) to fix `cart.js`
   - Runs `node --test` deterministically on the temp directory and prints `{ passed: boolean, turns: number }`
3. Run your eval script 3 times (or compare `ministral-3:3b` vs. `ministral-3:8b`) and save the output summary to `script-answers/exercise15_10.md`.

---

## The SDLC in the AI Era

At the beginning of this chapter, we compared **Vibe Coding** with **Agentic Engineering**. Now that you have walked through context engineering, sandboxes, deterministic verification, and OpenSpec, let's zoom out and see how these pieces fit into the **Software Development Life Cycle (SDLC)** on a real engineering team.

In a traditional SDLC, a team moves through roughly five stages:

1. **Planning & specification:** Turning user needs into concrete requirements and acceptance criteria.
2. **Implementation:** Writing the code on a feature branch.
3. **Code review:** Opening a pull request (PR) so teammates check correctness, readability, and security.
4. **Testing & CI:** Running automated checks (`tsc`, linters, unit/integration tests) to block broken merges.
5. **Deployment & maintenance:** Shipping to production and fixing incidents.

AI coding agents do not remove any of these stages—they **reshape where human effort goes**:

| SDLC Stage | Traditional Bottleneck | In the AI Era | What You Used in Chapters 2–3 |
| :--- | :--- | :--- | :--- |
| **Planning** | Writing tickets | Writing unambiguous specs & context | **OpenSpec** + `AGENTS.md` |
| **Implementation** | Typing boilerplate | Directing & scoping agent loops in isolation | **Dev Container** + **Cline / Ministral** |
| **Code Review** | Nitpicking style | Auditing AI diffs for logic, security & test integrity | Manual `git diff` review (and tools like Uber's **uReview**) |
| **Testing & CI** | Writing enough tests | Enforcing deterministic gates an agent cannot fake | `npm run verify` + CI pipelines |

### Three Habits That Separate Engineers from "Vibe Coders"

1. **Treat code review as your main job:** As we saw in Chapter 2, an agent can generate hundreds of lines in seconds—and introduce subtle edge cases, duplicated helpers, or even weaken a test assertion just to turn CI green. Reviewing AI-generated PRs (your own or a teammate's) is where engineering judgment happens.
2. **Step in manually when the agent stalls:** Every local or cloud model eventually hits a wall—context rot, a circular error loop, or an unfamiliar library API. Being able to read the agent's code, inspect logs, debug it yourself, and explain every line in a code review or technical interview is non-negotiable.
3. **Respect team and enterprise boundaries:** While we used a local **Ministral 3** model in this course for privacy and zero cost, many companies use cloud agents (such as GitHub Copilot, Claude Code, or Codex) tied to GitHub Issues, PRs, and CI. Those teams still enforce strict rules: zero-data-retention policies, sandboxed runners, small PRs, and human-in-the-loop approval before anything merges.

In short, the tools changed, but the goal of software engineering did not: **you own the system, and the agent is just one of the tools helping you build and verify it.**

---

[← Chapter 2](chapter-2.md) | [Back to Overview](index.md) | [Next: Chapter 4 →](chapter-4.md)
