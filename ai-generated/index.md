# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In Part 1d, we also took a brief look at using language models as a "copilot" while remembering Brian Kernighan's debugging law: *if you cannot understand the code you wrote, you cannot debug it*.

In this part, we move from inline autocomplete and chat windows to **AI coding agents**—systems that read repositories, edit multiple files, run tests, and iterate on compiler errors—and study how to integrate them into a disciplined software engineering workflow without sacrificing code quality, security, or ownership.

Across all four chapters, you will build and evolve **two clearly separated projects** inside a single submission repository (`fullstack-open-part15/`):

| Project | Origin | Responsibility Across Part 15 |
| :--- | :--- | :--- |
| **`mini-agent/`** | Built from scratch by you (Ch 1–2) | **The Agent Harness & Eval Runner:** Starts as a model endpoint & context-window check (`15.1`) and toolchain baseline (`15.2`), grows into your own hardened TypeScript coding agent with symlink-safe path sandboxing, mutation tools, `run_tests`, HTTP `429` backoff, and prompt-caching/truncation telemetry (`15.3`–`15.4`, `15.8*`), and is reused as the automated eval (`15.14*`) and MCP-vs.-CLI benchmark runner (`15.20*`). |
| **`bloglist-legacy/`** | Copied from `testing-material/bloglist-legacy/` (`15.2`) | **The Brownfield Full-Stack App ("Bloglist, Two Years Later"):** Full Stack Open's familiar Express + TypeScript + React + Playwright Bloglist app after two years of unguided "AI slop." You audit and repair it across backend, shared schemas, and React UI in Chapter 2 (`15.5`–`15.7`), wrap it in a non-root Dev Container, `AGENTS.md`, type-checked ESLint, specs, full-stack Reading Lists, Skills, CI, and evals in Chapter 3 (`15.9`–`15.14*`), and expose it to agents via symlink-safe Zod export/import, MCP (`stdio` + Streamable HTTP), indirect prompt-injection defenses, and an agent-ergonomic `--json` CLI in Chapter 4 (`15.15`–`15.20*`). |

> **Note on the prose reference app:** `testing-material/notes-reference/` contains the final, runnable state of the lightweight **Notes** walkthrough app (`AGENTS.md`, plain-Markdown spec, Skill, type-checked ESLint, symlink-safe Zod persistence, MCP `stdio` + Streamable HTTP, and `--json` CLI) used for teaching examples. It is a read-only reference—your own exercises live strictly inside `mini-agent/` and `bloglist-legacy/`.

Rather than locking you into a single vendor, we will learn how to:

1. **Choose and swap models freely** (Chapter 1 | Exercises `15.1`–`15.2`): Swap between free/student cloud tiers (GitHub Student Developer Pack, Google AI Studio / Antigravity CLI, OpenAI / Codex CLI, Anthropic / Claude) and a 100% local open-weight setup (**Ministral 3** via **Ollama**), understand Cline's Turn-1 prompt overhead vs. Ollama's silent `num_ctx` truncation, master Node.js v26 native TypeScript type-stripping vs. `tsc --noEmit`, and verify the full-stack `bloglist-legacy/` baseline.
2. **Understand the machinery and audit AI slop** (Chapter 2 | Exercises `15.3`–`15.8*`): Build a hardened OpenAI-compatible TypeScript agent harness (`mini-agent/`) from scratch with symlink-safe path sandboxing, mutation tools, `run_tests`, HTTP `429` backoff, and prompt-caching/truncation telemetry; then audit `bloglist-legacy/` cold, write failing regression tests first, remediate security, transaction, error-handling, and XSS defects, and run a hybrid human + agent cross-layer debugging lab.
3. **Engineer the agentic workflow** (Chapter 3 | Exercises `15.9`–`15.14*`): Sandbox your repository inside a root-mounted non-root Docker Dev Container, establish context engineering (`AGENTS.md`) and type-checked ESLint guardrails (`GET /api/authors`), write a plain-Markdown spec and vertical slices for full-stack Reading Lists, package a reusable Verify Skill with GitHub Actions CI and a production PR, and run a multi-trial eval harness with SHA-256 test immutability.
4. **Develop for agents** (Chapter 4 | Exercises `15.15`–`15.20*`): Flip the perspective and expose `bloglist-legacy/` *to* agents via symlink-safe data paths and Zod JSON export/import, a modern **MCP TypeScript SDK v2** server (`stdio` and Streamable HTTP `/mcp` with Bearer auth and portless `allowedHosts`), untrusted data boundaries against indirect prompt injection, an agent-ergonomic `--json` CLI with `--dry-run` and URL validation, and a head-to-head MCP vs. CLI benchmark with a host `destructiveHint` gate.

### Prerequisites and Submissions

Before starting, you should be comfortable with **React** (Parts 1–2 & 5), **Node.js / Express** (Part 3), **automated testing** with `node:test`, **Vitest / React Testing Library**, and **Playwright E2E** (Parts 4–5), **TypeScript** (Part 9), and **Docker** (Part 12).

All **20 exercises (`15.1`–`15.20`)** in this part are submitted to a **single GitHub repository** (for example, `fullstack-open-part15`) with the following structure as we progress through the chapters (`*` denotes optional/advanced exercises):

```text
fullstack-open-part15/
├── .github/workflows/
│   └── ci.yml                  # Exercise 15.13 (GitHub Actions CI across mini-agent/ & bloglist-legacy/)
├── mini-agent/                 # Project 1: Standalone agent harness & eval runner
│   ├── src/
│   │   ├── check-llm.ts        # Exercise 15.1 (model endpoint & context window check)
│   │   ├── check-env.ts        # Exercise 15.2 (toolchain & native TS type-stripping check)
│   │   ├── tools.ts            # Exercises 15.3–15.4 (symlink-safe sandbox, read/edit/create, run_tests)
│   │   ├── llm.ts              # Exercises 15.4, 15.8* (HTTP 429 backoff & token/cache telemetry)
│   │   ├── agent.ts            # Exercises 15.3–15.4, 15.8* (parameterized runAgentTask loop)
│   │   ├── agent.test.ts       # Exercises 15.3–15.4, 15.8* (confinement, edit_file, backoff & budget tests)
│   │   ├── run-eval.ts         # Exercise 15.14* (multi-trial eval runner with SHA-256 test immutability)
│   │   └── mcp-vs-cli.ts       # Exercise 15.20* (head-to-head MCP vs. CLI benchmark)
│   ├── package.json
│   └── tsconfig.json
├── bloglist-legacy/            # Project 2: Brownfield Full-Stack "Bloglist, Two Years Later" app
│   ├── .devcontainer/
│   │   └── devcontainer.json   # Exercise 15.9 (non-root Dev Container with repo-root mount if .git/ is above)
│   ├── .agents/skills/         # Exercise 15.13 (reusable verify-pr skill)
│   ├── AGENTS.md               # Exercise 15.10 (repo conventions & verification rules)
│   ├── eslint.config.mjs       # Exercise 15.10 (type-checked ESLint incl. no-console for MCP)
│   ├── specs/                  # Exercise 15.11 (plain-Markdown spec for Full-Stack Reading Lists)
│   ├── shared/
│   │   └── schemas.ts          # Shared Zod schemas & inferred TypeScript types
│   ├── src/
│   │   ├── db.ts               # Exercises 15.5–15.6, 15.11–15.12 (SQLite schema & reading_lists)
│   │   ├── routes/             # Exercises 15.5–15.6, 15.10, 15.12 (blogs, authors, readinglists)
│   │   ├── utils/              # Exercises 15.6, 15.15, 15.18 (helpers, symlink-safe paths, injection guard)
│   │   ├── mcp.ts              # Exercise 15.16 (MCP SDK v2 stdio server)
│   │   ├── mcp-http.ts         # Exercise 15.17* (Streamable HTTP /mcp with Bearer auth & allowedHosts)
│   │   └── cli.ts              # Exercise 15.19 (agent-ergonomic --json CLI with --dry-run)
│   ├── frontend/               # React 19 + Vite + Vitest/RTL UI (Exercises 15.2, 15.6–15.7, 15.12)
│   ├── e2e/                    # Playwright E2E tests (Exercises 15.2, 15.7, 15.12)
│   ├── playwright.config.ts
│   ├── package.json
│   └── tsconfig.json
└── reports/                    # Concise lab reports & benchmark reflections
    ├── 15-1-endpoint-check.md  # Exercise 15.1 (model endpoint & context window verification)
    ├── 15-5-slop-audit.md      # Exercise 15.5 (unspoiled brownfield audit findings)
    ├── 15-7-hybrid-debugging.md# Exercise 15.7 (hybrid human + agent cross-layer debugging lab)
    ├── 15-14-eval-results.json # Optional (*): Multi-trial eval results & SHA-256 verification
    └── 15-20-mcp-vs-cli.md     # Optional (*): Head-to-head MCP vs. CLI benchmark report
```

You do **not** need a paid subscription to complete this part. Every exercise works with free/student cloud tiers **or** 100% locally on your own machine using Ollama + Ministral 3—and you can switch models between exercises (or even mid-exercise) without changing your workflow.

### Exercise Summary (`15.1`–`15.20`)

Exercises marked with `*` are optional/advanced extensions.

| Chapter | Exercise | Title | Target |
| :--- | :--- | :--- | :--- |
| **Ch 1** | `15.1` | Model Endpoint & Context Window Check | `mini-agent/` |
| **Ch 1** | `15.2` | Submission Workspace & Full-Stack Baseline | `mini-agent/`, `bloglist-legacy/` |
| **Ch 2** | `15.3` | Read-Only Agent Loop & Symlink-Safe Path Sandbox | `mini-agent/` |
| **Ch 2** | `15.4` | Mutation Tools, `run_tests`, & HTTP `429` Backoff | `mini-agent/` |
| **Ch 2** | `15.5` | Unspoiled AI Slop & Security Audit — Red Tests First | `bloglist-legacy/` |
| **Ch 2** | `15.6` | Remediating Security, Transaction, Error-Handling & XSS Defects | `bloglist-legacy/` |
| **Ch 2** | `15.7` | Hybrid Human + Agent Cross-Layer Debugging Lab | `bloglist-legacy/`, `reports/` |
| **Ch 2** | `15.8*` | Prompt-Caching & Context-Truncation Telemetry | `mini-agent/` |
| **Ch 3** | `15.9` | Non-Root Dev Container Sandboxing | `bloglist-legacy/.devcontainer/` |
| **Ch 3** | `15.10` | `AGENTS.md`, Type-Checked ESLint Guardrails & `GET /api/authors` | `bloglist-legacy/` |
| **Ch 3** | `15.11` | Plain-Markdown Spec for Full-Stack Reading Lists | `bloglist-legacy/specs/` |
| **Ch 3** | `15.12` | Full-Stack Reading Lists Vertical Slices | `bloglist-legacy/` |
| **Ch 3** | `15.13` | Reusable Verify Skill, GitHub Actions CI & Production PR | `bloglist-legacy/`, `.github/` |
| **Ch 3** | `15.14*` | Multi-Trial Eval Harness with SHA-256 Test Immutability | `mini-agent/`, `reports/` |
| **Ch 4** | `15.15` | Symlink-Safe Data Paths & Zod JSON Export/Import | `bloglist-legacy/` |
| **Ch 4** | `15.16` | Bloglist `stdio` MCP v2 Server | `bloglist-legacy/` |
| **Ch 4** | `15.17*` | Streamable HTTP `/mcp` with Bearer Auth & Portless `allowedHosts` | `bloglist-legacy/` |
| **Ch 4** | `15.18` | Untrusted Data Boundaries & Indirect Prompt Injection Defense | `bloglist-legacy/` |
| **Ch 4** | `15.19` | Agent-Ergonomic `--json` CLI with `--dry-run` & URL Validation | `bloglist-legacy/` |
| **Ch 4** | `15.20*` | Head-to-Head MCP vs. CLI Benchmark with Host `destructiveHint` Gate | `mini-agent/`, `reports/` |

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
      <h3>Chapter 1</h3>
      <p><strong>Getting Started (Ex 15.1–15.2)</strong><br>Why agentic workflows matter, ground rules, model endpoints &amp; silent <code>num_ctx</code> truncation, Node.js v26 native TypeScript type-stripping vs. <code>tsc --noEmit</code>, and the full-stack <code>bloglist-legacy/</code> baseline.</p>
    </div>
    <a class="card-btn" href="chapter-1">Go to Chapter 1 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 2</h3>
      <p><strong>Agents (Ex 15.3–15.8*)</strong><br>Build a hardened OpenAI-compatible TypeScript harness (<code>mini-agent/</code>) with symlink sandboxing, <code>429</code> backoff, and telemetry, then audit &amp; repair <code>bloglist-legacy/</code> red-tests-first across backend, React UI, and E2E.</p>
    </div>
    <a class="card-btn" href="chapter-2">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3</h3>
      <p><strong>Agentic Development (Ex 15.9–15.14*)</strong><br>Non-root Dev Containers, <code>AGENTS.md</code> + type-checked ESLint, plain-Markdown specs &amp; full-stack Reading Lists, Verify Skills + GitHub Actions CI, and SHA-256 test-immutability evals.</p>
    </div>
    <a class="card-btn" href="chapter-3">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4</h3>
      <p><strong>Developing for Agents (Ex 15.15–15.20*)</strong><br>Symlink-safe Zod JSON export/import, MCP TypeScript SDK v2 (<code>stdio</code> &amp; Streamable HTTP), indirect prompt-injection defenses, an agent-ergonomic <code>--json</code> CLI, and a head-to-head MCP vs. CLI benchmark.</p>
    </div>
    <a class="card-btn" href="chapter-4">Go to Chapter 4 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
