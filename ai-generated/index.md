# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In Part 1d, we also took a brief look at using language models as a "copilot" while remembering Brian Kernighan's debugging law: *if you cannot understand the code you wrote, you cannot debug it*.

In this part, we move from inline autocomplete to **AI coding agents**—systems that read repositories, edit multiple files, and iterate on compiler and test errors—and study how to integrate them into a disciplined software engineering workflow without sacrificing code quality, security, or ownership.

Across five focused chapters, you will work through **three progressive stages** inside a single submission repository (`fullstack-open-part15/`):

| Project | Origin | Responsibility Across Part 15 |
| :--- | :--- | :--- |
| **`vibe-lab/`** | Vibe-coded from scratch (Chapter 1) | **Getting Started & Vibing (`15.1`–`15.3`):** Configure your local or free/student coding agent, verify `/v1` model swapping, vibe-code a micro-app, and uncover edge-case bugs with `node:test`. |
| **`mini-agent/`** | Built from scratch by you (Chapters 1–2) | **Under the Hood (`15.1`, `15.4`–`15.6`):** Build a minimal TypeScript coding agent with workspace-confined `search_files` / `read_file`, safe `edit_file`, bounded `run_tests`, and `maxTurns`, then run it live to fix a failing test fixture. |
| **`bloglist-legacy/`** | Copied from `testing-material/bloglist-legacy/` (`15.7`) | **Taming Brownfield Code & Developing For Agents (Chapters 3–5):** Audit and repair AI-slop defects (`15.7`–`15.8`), sandbox with Dev Containers, `AGENTS.md`, ESLint & CI (`15.9`–`15.10`), ship spec-driven Reading Lists with fresh-context review & SHA-256 test immutability (`15.11`–`15.14`), and expose `BlogService` via MCP `stdio`, capability gates, and a `--json` CLI (`15.15`–`15.18`). |

> **Note on the prose reference app:** [`testing-material/notes-reference/`](../testing-material/notes-reference/README.md) contains the final, runnable state of the lightweight **Notes** walkthrough app (`AGENTS.md`, plain-Markdown spec, Skill, type-checked ESLint, symlink-safe Zod persistence, MCP `stdio` + Streamable HTTP, and `--json` CLI) used for teaching examples. It is a read-only reference—your own exercises live inside `vibe-lab/`, `mini-agent/`, and `bloglist-legacy/`.

### Prerequisites and Submissions

Before starting, you should be comfortable with **React** (Parts 1–2 & 5), **Node.js / Express** (Part 0 & Part 3; Part 15 uses **Node.js 24 LTS `>= 24.2`**), **automated testing** with `node:test`, **Vitest / React Testing Library**, and **Playwright E2E** (Parts 4–5), **TypeScript** (Part 9), **Docker** (Part 12), and **relational schemas** (Part 13).

You do **not** need a paid subscription to complete this part. Every exercise works with free/student cloud tiers (GitHub Student Developer Pack, Google AI Studio / Gemini CLI, OpenAI / Codex CLI, Anthropic / Claude) **or** 100% locally on your own machine using Ollama + Ministral 3—and you can switch models between exercises without changing your workflow.

All **18 exercises (`15.1`–`15.18`)** in this part are required and submitted to a **single GitHub repository** (for example, `fullstack-open-part15`):

```text
fullstack-open-part15/
├── .gitignore                      # Ex 15.1, 15.7 (ignores node_modules/, .env*, *.db, *.sqlite*, playwright-report/, test-results/)
├── .github/
│   ├── pull_request_template.md    # Ex 15.10 (Structured PR & diff budget checklist)
│   └── workflows/
│       └── ci.yml                  # Ex 15.10 (GitHub Actions CI for mini-agent/ & bloglist-legacy/)
├── vibe-lab/                       # Chapter 1: Rapid vibe-coding & edge-case audit (Ex 15.2–15.3)
├── mini-agent/                     # Chapters 1–2: Minimal coding agent harness
│   ├── fixtures/buggy-math/        # Ex 15.6 (Live closed-loop bug-fix target)
│   ├── src/
│   │   ├── check-llm.ts            # Ex 15.1 (model endpoint & per-turn usage check)
│   │   ├── tools.ts                # Ex 15.4–15.5 (search_files, read_file, edit_file, run_tests, confinement)
│   │   ├── agent.ts                # Ex 15.4–15.5 (stateless loop, normalized messages, maxTurns)
│   │   └── agent.test.ts           # Ex 15.5 (tools, error recovery & budget unit tests)
│   ├── package.json
│   └── tsconfig.json
├── bloglist-legacy/                # Chapters 3–5: Brownfield Full-Stack Bloglist app
│   ├── .devcontainer/              # Ex 15.9 (non-root Dev Container + Playwright deps)
│   ├── .agents/skills/             # Ex 15.10 (reusable verify-pr skill)
│   ├── AGENTS.md                   # Ex 15.9 (concise repo conventions & verification rules)
│   ├── eslint.config.mjs           # Ex 15.9 (type-checked ESLint incl. no-console for MCP)
│   ├── specs/                      # Ex 15.11 (plain-Markdown spec for Reading Lists)
│   ├── scripts/                    # Ex 15.14 (SHA-256 test-immutability check)
│   ├── shared/
│   │   └── schemas.ts              # Shared Zod schemas & inferred TypeScript types
│   ├── src/
│   │   ├── db.ts                   # Ex 15.8, 15.12 (SQLite schema & reading_lists)
│   │   ├── services/               # Ex 15.15 (framework-free BlogService core)
│   │   ├── routes/                 # Ex 15.8, 15.12, 15.15 (blogs, readinglists)
│   │   ├── utils/                  # Ex 15.8, 15.17 (middleware, comments-reader & policy gate)
│   │   ├── mcp.ts                  # Ex 15.16–15.17 (MCP SDK v2 stdio server)
│   │   ├── cli.ts                  # Ex 15.18 (agent-ergonomic --json CLI with --dry-run)
│   │   └── cli.test.ts             # Ex 15.18 (execFile subprocess contract tests)
│   ├── frontend/                   # React 19 + Vite + Vitest/RTL UI (Ex 15.7–15.8, 15.13)
│   ├── e2e/                        # Playwright E2E tests (Ex 15.7–15.8, 15.13)
│   ├── playwright.config.ts
│   ├── package.json
│   └── tsconfig.json
└── reports/                        # Concise lab reports
    ├── 15-1-endpoint-check.md      # Ex 15.1 (model endpoint & context window verification)
    ├── 15-6-mini-agent-loop.md     # Ex 15.6 (live closed-loop mini-agent trace)
    ├── 15-7-slop-audit.md          # Ex 15.7 (unspoiled AI-slop audit findings)
    └── 15-14-fresh-review.md       # Ex 15.14 (fresh-context spec/diff audit)
```

### Exercise Summary (`15.1`–`15.18`)

| Chapter | Exercise | Title | Target |
| :--- | :--- | :--- | :--- |
| **Ch 1 (`15a`)** | `15.1` | Coding Agent Setup & Model Endpoint Check | `mini-agent/`, root `.gitignore`, `reports/15-1-endpoint-check.md` |
| **Ch 1 (`15a`)** | `15.2` | Vibe-Code a Standalone Micro-App | `vibe-lab/` |
| **Ch 1 (`15a`)** | `15.3` | Audit the Vibe-Coded Diff & Catch Edge Cases | `vibe-lab/src/app.test.ts`, `vibe-lab/README.md` |
| **Ch 2 (`15b`)** | `15.4` | Minimal Read-Only Agent Loop | `mini-agent/src/tools.ts`, `agent.ts` |
| **Ch 2 (`15b`)** | `15.5` | Safe `edit_file`, Bounded `run_tests` & Unit Tests | `mini-agent/src/tools.ts`, `agent.ts`, `agent.test.ts` |
| **Ch 2 (`15b`)** | `15.6` | Live Closed-Loop Bug Fix with `mini-agent` | `mini-agent/fixtures/buggy-math/`, `reports/15-6-mini-agent-loop.md` |
| **Ch 3 (`15c`)** | `15.7` | Unspoiled Brownfield Audit & Red Regression Tests | `bloglist-legacy/`, `reports/15-7-slop-audit.md` |
| **Ch 3 (`15c`)** | `15.8` | Plan-First Remediation & Cross-Layer Debugging | `bloglist-legacy/` |
| **Ch 3 (`15c`)** | `15.9` | Non-Root Dev Container, `AGENTS.md` & Type-Checked ESLint | `bloglist-legacy/.devcontainer/`, `AGENTS.md`, `eslint.config.mjs` |
| **Ch 3 (`15c`)** | `15.10` | Reusable Verify Skill, PR Template & GitHub Actions CI | `bloglist-legacy/.agents/skills/`, `.github/` |
| **Ch 4 (`15d`)** | `15.11` | Plain-Markdown Spec for Full-Stack Reading Lists | `bloglist-legacy/specs/reading-lists.md` |
| **Ch 4 (`15d`)** | `15.12` | Reading Lists — Backend Vertical Slice PR | `bloglist-legacy/` |
| **Ch 4 (`15d`)** | `15.13` | Reading Lists — Frontend & Playwright E2E Vertical Slice PR | `bloglist-legacy/` |
| **Ch 4 (`15d`)** | `15.14` | Fresh-Context Review & SHA-256 Test-Immutability Guard | `bloglist-legacy/scripts/`, `reports/15-14-fresh-review.md` |
| **Ch 5 (`15e`)** | `15.15` | Extracting a Framework-Free `BlogService` Domain Core | `bloglist-legacy/src/services/` |
| **Ch 5 (`15e`)** | `15.16` | Bloglist `stdio` MCP SDK v2 Server | `bloglist-legacy/src/mcp.ts`, `mcp.test.ts` |
| **Ch 5 (`15e`)** | `15.17` | Untrusted Data Envelopes & Deterministic Capability Gate | `bloglist-legacy/src/utils/comments-reader.ts`, `mcp.ts` |
| **Ch 5 (`15e`)** | `15.18` | Agent-Ergonomic `--json` CLI, `execFile` Tests & Tradeoff Note | `bloglist-legacy/src/cli.ts`, `cli.test.ts`, `README.md` |

## Chapters

<style>
  .card-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 20px;
    margin: 25px 0;
  }
  .card {
    border: 1px solid #e1e4e8;
    border-radius: 8px;
    padding: 24px;
    background: #ffffff;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.04);
    transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .card:hover {
    transform: translateY(-3px);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.08);
    border-color: #159957;
  }
  .card h3 {
    margin-top: 0;
    margin-bottom: 8px;
    color: #159957;
    font-size: 1.25rem;
  }
  .card p {
    color: #606c71;
    font-size: 0.95rem;
    line-height: 1.5;
    flex-grow: 1;
    margin-bottom: 20px;
  }
  .card-btn {
    display: inline-block;
    padding: 10px 18px;
    color: #ffffff !important;
    background: linear-gradient(135deg, #159957, #155799);
    border-radius: 6px;
    text-decoration: none !important;
    font-weight: 600;
    font-size: 0.9rem;
    text-align: center;
  }
  .card-btn:hover {
    opacity: 0.95;
    text-decoration: none;
  }
</style>

<div class="card-grid">
  <div class="card">
    <div>
      <h3>Chapter 1 (15a)</h3>
      <p><strong>Getting Started, Models, and Vibe Coding (Ex 15.1–15.3)</strong><br>Set up a local or free/student coding agent, verify `/v1` model swapping and `num_ctx`, vibe-code `vibe-lab/`, and catch hidden edge cases with `node:test` and the three-strike reset rule.</p>
    </div>
    <a class="card-btn" href="chapter-1">Go to Chapter 1 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 2 (15b)</h3>
      <p><strong>Coding Agents Under the Hood (Ex 15.4–15.6)</strong><br>Build `mini-agent/` in TypeScript with workspace-confined read/search tools, safe unique-match `edit_file`, bounded `run_tests`, and `maxTurns`, then run it live to fix a failing test fixture.</p>
    </div>
    <a class="card-btn" href="chapter-2">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3 (15c)</h3>
      <p><strong>Taming Brownfield Code, Sandboxing, and Guardrails (Ex 15.7–15.10)</strong><br>Audit `bloglist-legacy/` and prove AI-slop bugs with red tests first, fix cross-layer contract drift, isolate agents in a non-root Dev Container, and enforce `AGENTS.md`, `recommendedTypeChecked` ESLint, Skills, and CI.</p>
    </div>
    <a class="card-btn" href="chapter-3">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4 (15d)</h3>
      <p><strong>Spec-Driven and Multi-Agent Workflows (Ex 15.11–15.14)</strong><br>Author a plain-Markdown spec for Reading Lists, ship small `&lt;400` LOC vertical-slice PRs across fresh sessions, run a fresh-context `git worktree` review, and guard tests with SHA-256 immutability.</p>
    </div>
    <a class="card-btn" href="chapter-4">Go to Chapter 4 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 5 (15e)</h3>
      <p><strong>Developing for Agents: Domain Cores, MCP, and CLIs (Ex 15.15–15.18)</strong><br>Extract `BlogService`, build and test an MCP SDK v2 `stdio` server with indirect prompt-injection capability gates, build a `--json` CLI tested via `execFile`, and weigh CLI vs. MCP tradeoffs.</p>
    </div>
    <a class="card-btn" href="chapter-5">Go to Chapter 5 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
