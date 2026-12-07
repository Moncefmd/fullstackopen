# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In Part 1d, we also took a brief look at using language models as a "copilot" while remembering Brian Kernighan's debugging law: *if you cannot understand the code you wrote, you cannot debug it*.

In this part, we move from inline autocomplete to **AI coding agents**—systems that read repositories, edit multiple files, and iterate on compiler and test errors—and study how to integrate them into a disciplined software engineering workflow without sacrificing code quality, security, or ownership.

Across five focused chapters, you will work inside a single submission repository (`fullstack-open-part15/`) organized into **two project directories**:

| Project | Origin | Responsibility Across Part 15 |
| :--- | :--- | :--- |
| **`mini-agent/`** | Built from scratch by you (Chapters 1, 2 & 4) | **Getting Started, Under the Hood & Programmatic Subagents (`15.1`–`15.6*`, `15.12*`):** Verify `/v1` model swapping, vibe-code and test a small utility in `src/sandbox/`, build a minimal TypeScript coding agent with workspace-confined tools, run a multi-trial reliability eval, and add a read-only `delegate_explore` subagent. |
| **`bloglist-legacy/`** | Copied from `testing-material/bloglist-legacy/` (`15.7`) | **Brownfield Code, Specs & Developing for Agents (Chapters 3–5, `15.7`–`15.15`):** Audit and repair AI-slop defects (`15.7`–`15.8`), add `AGENTS.md`, a verify Skill, a deterministic `guard-agent.ts` hook, Dev Containers & CI (`15.9`), ship spec-driven Bookmarks (`15.10`–`15.11`) with fresh-context diff review (`15.12*`), and expose `BlogService` via MCP `stdio`, provenance envelopes, and a `--json` CLI (`15.13`–`15.15`). |

> **Note on the prose reference app:** [`testing-material/notes-reference/`](../testing-material/notes-reference/README.md) contains the final, runnable state of the lightweight **Notes** walkthrough app (`AGENTS.md`, plain-Markdown spec, Skill, type-checked ESLint, symlink-safe Zod persistence, MCP `stdio` + Streamable HTTP, and `--json` CLI) used for teaching examples. It is a read-only reference—your own exercises live inside `mini-agent/` and `bloglist-legacy/`.

### Prerequisites and Submissions

Before starting, you should be comfortable with **Parts 0–5** (HTTP fundamentals, React, Node.js / Express, `node:test`, Vitest / React Testing Library, and Playwright E2E) and **Part 9** (TypeScript). Part 15 uses **Node.js 24 LTS (`>= 24.2`)**. Parts 12 (Containers) and 13 (Relational Databases) are **not** required—the Docker Dev Container and SQLite pieces used in `bloglist-legacy/` are introduced inline as we need them.

You do **not** need a paid subscription to complete this part. Every exercise works with free/student cloud tiers (GitHub Student Developer Pack, Google AI Studio / Gemini CLI, OpenAI / Codex CLI, Anthropic / Claude) **or** 100% locally on your own machine using Ollama + Ministral 3—and you can switch models between exercises without changing your workflow.

There are **15 exercises (`15.1`–`15.15`)** in this part (exercises marked with `*`—`15.6*` and `15.12*`—are stretch exercises). Submit all of them to a **single GitHub repository** (for example, `fullstack-open-part15`):

```text
fullstack-open-part15/
├── .gitignore
├── .devcontainer/
│   └── devcontainer.json          # Copied/adapted from bloglist-legacy/.devcontainer/ (root mount keeps .git/ intact!)
├── .github/
│   └── workflows/ci.yml           # Adapted from bloglist-legacy/ci.example.yml
├── mini-agent/                    # Chapters 1, 2 & 4
│   ├── src/
│   │   ├── check-llm.ts           # Ex 15.1
│   │   ├── sandbox/               # Ex 15.2–15.3 (vibe-coded micro-module + edge-case node:test suite)
│   │   ├── tools.ts               # Ex 15.4–15.5, 15.12*
│   │   ├── agent.ts               # Ex 15.4–15.5
│   │   ├── agent.test.ts          # Ex 15.5
│   │   └── eval.ts                # Ex 15.6*
│   ├── fixtures/                  # Ex 15.6*
│   ├── package.json
│   └── tsconfig.json
└── bloglist-legacy/               # Chapters 3–5 (copied from testing-material/bloglist-legacy/)
    ├── .agents/skills/verify-change/SKILL.md   # Ex 15.9
    ├── .vscode/mcp.json           # Ex 15.13
    ├── AGENTS.md                  # Ex 15.9
    ├── AUDIT.md                   # Ex 15.7
    ├── eslint.config.mjs          # Pre-installed in starter
    ├── scripts/
    │   ├── guard-agent.ts         # Ex 15.9
    │   └── review-diff.ts         # Ex 15.12*
    ├── specs/
    │   └── bookmarks.md           # Ex 15.10
    ├── shared/schemas.ts          # Extended in Ex 15.11
    ├── src/
    │   ├── services/blog-service.ts  # Pre-installed in starter
    │   ├── routes/                # blogs.ts, login.ts, users.ts (+ bookmarks.ts in Ex 15.11)
    │   ├── utils/                 # middleware.ts (+ comments-envelope.ts in Ex 15.14)
    │   ├── mcp.ts & mcp.test.ts   # Ex 15.13–15.14
    │   └── cli.ts & cli.test.ts   # Ex 15.15
    ├── frontend/
    └── e2e/
```

### Exercise Summary (`15.1`–`15.15`)

| Chapter | Exercise | Title | Target |
| :--- | :--- | :--- | :--- |
| **Ch 1 (`15a`)** | `15.1` | Coding Agent Setup & `/v1` Endpoint Probe | `mini-agent/src/check-llm.ts`, root `.gitignore` |
| **Ch 1 (`15a`)** | `15.2` | Rapid Vibe-Coding Inside `mini-agent/src/sandbox/` | `mini-agent/src/sandbox/` |
| **Ch 1 (`15a`)** | `15.3` | Diff Audit, Edge-Case `node:test` Suite & Three-Strike Reset | `mini-agent/src/sandbox/*.test.ts` |
| **Ch 2 (`15b`)** | `15.4` | Minimal Read-Only Agent Loop | `mini-agent/src/tools.ts`, `agent.ts` |
| **Ch 2 (`15b`)** | `15.5` | Unique-Match `edit_file`, Bounded `run_tests` & Offline Unit Tests | `mini-agent/src/tools.ts`, `agent.ts`, `agent.test.ts` |
| **Ch 2 (`15b`)** | `15.6*` | Live Closed-Loop Bug Fix & Multi-Run Reliability Eval | `mini-agent/fixtures/`, `mini-agent/src/eval.ts` |
| **Ch 3 (`15c`)** | `15.7` | Unspoiled Brownfield Audit & Red Regression Tests | `bloglist-legacy/AUDIT.md`, failing tests |
| **Ch 3 (`15c`)** | `15.8` | Plan-First Brownfield Remediation | `bloglist-legacy/` |
| **Ch 3 (`15c`)** | `15.9` | `AGENTS.md`, Verify Skill & Deterministic `guard-agent.ts` Hook | `bloglist-legacy/AGENTS.md`, `.agents/skills/verify-change/SKILL.md`, `scripts/guard-agent.ts`, root `.devcontainer/` & `.github/workflows/ci.yml` |
| **Ch 4 (`15d`)** | `15.10` | Ambiguity Discovery & Plain-Markdown Spec | `bloglist-legacy/specs/bookmarks.md` |
| **Ch 4 (`15d`)** | `15.11` | Spec-Driven Bookmarks Implementation (`<300` LOC) | `bloglist-legacy/` |
| **Ch 4 (`15d`)** | `15.12*` | Programmatic Subagents: Read-Only `delegate_explore` & Fresh-Context `review-diff.ts` | `mini-agent/src/tools.ts`, `bloglist-legacy/scripts/review-diff.ts` |
| **Ch 5 (`15e`)** | `15.13` | Bloglist `stdio` MCP SDK v2 Server, `InMemoryTransport` Tests & Host Config | `bloglist-legacy/src/mcp.ts`, `mcp.test.ts`, `.vscode/mcp.json` |
| **Ch 5 (`15e`)** | `15.14` | Architectural Prompt-Injection Defense: Provenance Envelopes & `--read-only` Capability Isolation | `bloglist-legacy/src/utils/comments-envelope.ts`, `mcp.ts`, `mcp.test.ts` |
| **Ch 5 (`15e`)** | `15.15` | Agent-Ergonomic `--json` CLI, `execFile` Subprocess Tests & Token-Overhead Benchmark | `bloglist-legacy/src/cli.ts`, `cli.test.ts` |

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
      <p><strong>Getting Started, Models, and Vibe Coding (Ex 15.1–15.3)</strong><br>Set up a local or free/student coding agent, verify <code>/v1</code> model swapping and <code>num_ctx</code>, vibe-code inside <code>mini-agent/src/sandbox/</code>, and catch hidden edge cases with <code>node:test</code> and the three-strike reset rule.</p>
    </div>
    <a class="card-btn" href="chapter-1.md">Go to Chapter 1 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 2 (15b)</h3>
      <p><strong>Coding Agents Under the Hood (Ex 15.4–15.6*)</strong><br>Build <code>mini-agent/</code> in TypeScript with workspace-confined read/search tools, unique-match <code>edit_file</code>, bounded <code>run_tests</code>, and <code>maxTurns</code>, then measure real-world reliability with a multi-run <code>os.tmpdir()</code> eval harness.</p>
    </div>
    <a class="card-btn" href="chapter-2.md">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3 (15c)</h3>
      <p><strong>Taming Brownfield Code, Sandboxing, and Guardrails (Ex 15.7–15.9)</strong><br>Audit <code>bloglist-legacy/</code> and prove AI-slop bugs with red tests first, remediate cross-layer contract drift, and lock in <code>AGENTS.md</code>, a verify Skill, a deterministic <code>guard-agent.ts</code> hook, Dev Containers, and CI.</p>
    </div>
    <a class="card-btn" href="chapter-3.md">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4 (15d)</h3>
      <p><strong>Spec-Driven and Multi-Agent Workflows (Ex 15.10–15.12*)</strong><br>Run ambiguity discovery and write a plain-Markdown spec for Bookmarks, ship a focused <code>&lt;300</code> LOC implementation, and build programmatic subagents for read-only exploration and fresh-context diff review.</p>
    </div>
    <a class="card-btn" href="chapter-4.md">Go to Chapter 4 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 5 (15e)</h3>
      <p><strong>Developing for Agents: MCP, Security, and CLIs (Ex 15.13–15.15)</strong><br>Expose <code>BlogService</code> via an MCP SDK v2 <code>stdio</code> server tested with <code>InMemoryTransport</code>, defend against indirect prompt injection with provenance envelopes and <code>--read-only</code> isolation, and benchmark a <code>--json</code> CLI.</p>
    </div>
    <a class="card-btn" href="chapter-5.md">Go to Chapter 5 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
