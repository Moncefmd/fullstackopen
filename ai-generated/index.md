# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In Part 1d, we also took a brief look at using language models as a "copilot" while remembering Brian Kernighan's debugging law: *if you cannot understand the code you wrote, you cannot debug it*.

In this part, we move from inline autocomplete and chat windows to **AI coding agents**—systems that read repositories, edit multiple files, run tests, and iterate on compiler errors—and study how to integrate them into a disciplined software engineering workflow without sacrificing code quality, security, or ownership.

Across all four chapters, you will build and evolve **two clearly separated projects** inside a single submission repository (`fullstack-open-part15/`):

| Project | Origin | Responsibility Across Part 15 |
| :--- | :--- | :--- |
| **`mini-agent/`** | Built from scratch by you (Ch 1–2) | **The Agent Harness & Eval Runner:** Starts as a provider-agnostic `/v1` connectivity check (`15.1`–`15.2`), grows into your own hardened TypeScript coding agent with workspace confinement, approval gates, and token budgets (`15.3`–`15.4`), and is reused as the automated eval and MCP-vs.-CLI benchmark runner (`15.14`, `15.20`). |
| **`bloglist-legacy/`** | Copied from `testing-material/bloglist-legacy/` | **The Brownfield App ("Bloglist, Two Years Later"):** Full Stack Open's familiar Bloglist app after two years of unguided "AI slop." You audit and repair it in Chapter 2 (`15.5`–`15.7`), wrap it in a Dev Container, `AGENTS.md`, ESLint, specs, Reading Lists, CI, and Skills in Chapter 3 (`15.8`–`15.14`), and expose it to agents via MCP (`stdio` + Streamable HTTP), prompt-injection defenses, and an agent-friendly `--json` CLI in Chapter 4 (`15.15`–`15.20`). |

> **Note on the prose reference app:** `testing-material/notes-reference/` contains the final, runnable state of the lightweight **Notes** walkthrough app (`AGENTS.md`, spec, Skill, ESLint, Zod persistence, MCP `stdio` + Streamable HTTP, and `--json` CLI) used for teaching examples. It is a read-only reference—your own exercises live strictly inside `mini-agent/` and `bloglist-legacy/`.

Rather than locking you into a single vendor, we will learn how to:

1. **Choose and swap models freely** (Chapter 1 | Exercises `15.1`–`15.2`): Use **any** model or coding harness—swapping between free/student cloud tiers (GitHub Student Developer Pack, Google AI Studio / Antigravity CLI, OpenAI / Codex CLI, Anthropic / Claude) and a 100% local open-weight setup (**Ministral 3** via **Ollama**) whenever you want—and understand Node.js v26 native TypeScript type-stripping vs. `tsc --noEmit`.
2. **Understand the machinery and audit AI slop** (Chapter 2 | Exercises `15.3`–`15.7`): Build a hardened OpenAI-compatible TypeScript agent harness (`mini-agent/`) from scratch in three inductive stages, diagnose context rot, test tampering, prompt injection, and slopsquatting, and audit & repair the vibe-coded defects in `bloglist-legacy/`.
3. **Engineer the agentic workflow** (Chapter 3 | Exercises `15.8`–`15.14`): Root-mounted non-root Docker Dev Container sandboxes, context engineering (`AGENTS.md` and Skills), deterministic verification (`tsc`, **ESLint**, tests, and GitHub Actions CI), spec-driven development on Bloglist Reading Lists, and automated agent evals with SHA-256 test-file immutability checks.
4. **Develop for agents** (Chapter 4 | Exercises `15.15`–`15.20`): Flip the perspective and expose `bloglist-legacy/` *to* agents via symlink-safe Zod export/import, a modern **MCP TypeScript SDK v2** server (both `stdio` and Express Streamable HTTP with `hostHeaderValidation` and indirect prompt-injection defenses), and an **agent-friendly CLI**—ending with a head-to-head MCP vs. CLI agent benchmark.

### Prerequisites and Submissions

Before starting, you should be comfortable with **TypeScript** (Part 9), **Node.js / Express** (Part 3), **automated testing** (Part 4), and **containers** (Part 12).

All **20 exercises (`15.1`–`15.20`)** in this part are submitted to a **single GitHub repository** (for example, `fullstack-open-part15`) with the following structure as we progress through the chapters:

```text
fullstack-open-part15/
├── .devcontainer/
│   └── devcontainer.json       # Exercise 15.8 (at repo root so .git/ works inside the sandbox)
├── .github/workflows/
│   └── verify.yml              # Exercise 15.13 (CI across mini-agent/ and bloglist-legacy/)
├── mini-agent/                 # Project 1: Standalone agent harness & eval runner
│   ├── src/
│   │   ├── check-env.ts        # Exercise 15.1 (toolchain & native TS type-stripping)
│   │   ├── check-llm.ts        # Exercise 15.2 (provider-agnostic /v1 connectivity & model swap)
│   │   ├── agent.ts            # Exercises 15.3–15.4 (hardened agent, approvals & token budgets)
│   │   ├── agent.test.ts       # Exercises 15.3–15.4 (confinement, edit_file & budget tests)
│   │   ├── run-eval.ts         # Exercise 15.14 (SHA-256 test-immutability eval runner)
│   │   └── mcp-vs-cli.ts       # Exercise 15.20 (MCP vs. CLI agent benchmark)
│   ├── package.json
│   └── tsconfig.json
├── bloglist-legacy/            # Project 2: Brownfield "Bloglist, Two Years Later" app
│   ├── .agents/skills/         # Exercise 15.13 (verify-pr & new-endpoint skills)
│   ├── AGENTS.md               # Exercise 15.9 (repo conventions & verification rules)
│   ├── eslint.config.mjs       # Exercise 15.9 (deterministic linting incl. no-console for MCP)
│   ├── specs/ (or openspec/)   # Exercise 15.10 (Reading Lists specification)
│   ├── public/                 # Exercise 15.6 (XSS-safe DOM rendering)
│   ├── src/
│   │   ├── db.ts               # Exercises 15.5–15.6, 15.11 (SQLite schema & reading_lists)
│   │   ├── routes/             # Exercises 15.5–15.6, 15.9, 15.12 (blogs, authors, readinglists)
│   │   ├── utils/              # Exercises 15.6, 15.15, 15.18 (list_helper, safe paths, prompt-injection guard)
│   │   ├── mcp.ts              # Exercise 15.16 (MCP SDK v2 stdio server)
│   │   ├── mcp-http.ts         # Exercise 15.17 (MCP Streamable HTTP server)
│   │   └── cli.ts              # Exercise 15.19 (agent-friendly --json CLI)
│   └── package.json
└── reports/                    # Concise lab reports & benchmark reflections
    ├── exercise-15-7.md        # Failure-mode reproduction lab
    ├── exercise-15-14.md       # Eval runner results & reflection
    ├── exercise-15-17.md       # MCP stdio harness verification
    ├── exercise-15-18.md       # Indirect prompt-injection analysis
    └── exercise-15-20.md       # MCP vs. CLI benchmark report
```

You do **not** need a paid subscription to complete this part. Every exercise works with free/student cloud tiers **or** 100% locally on your own machine using Ollama + Ministral 3—and you can switch models between exercises (or even mid-exercise) without changing your workflow.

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
      <p><strong>Getting Started (Ex 15.1–15.2)</strong><br>Why agentic workflows matter, ground rules, model routing &amp; $0 cloud/student/local paths, and Node.js v26 native TypeScript type-stripping vs. <code>tsc --noEmit</code>.</p>
    </div>
    <a class="card-btn" href="chapter-1">Go to Chapter 1 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 2</h3>
      <p><strong>Agents (Ex 15.3–15.7)</strong><br>Build a hardened OpenAI-compatible TypeScript harness (<code>mini-agent/</code>) in 3 stages, diagnose failure modes, and audit &amp; fix the vibe-coded defects in <code>bloglist-legacy/</code>.</p>
    </div>
    <a class="card-btn" href="chapter-2">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3</h3>
      <p><strong>Agentic Development (Ex 15.8–15.14)</strong><br>Root-mounted Dev Containers, <code>AGENTS.md</code> + ESLint + CI, Skills, spec-driven Reading Lists on <code>bloglist-legacy/</code>, and SHA-256 test-immutability evals.</p>
    </div>
    <a class="card-btn" href="chapter-3">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4</h3>
      <p><strong>Developing for Agents (Ex 15.15–15.20)</strong><br>Symlink-safe Zod export/import, MCP TypeScript SDK v2 (<code>stdio</code> &amp; Streamable HTTP), prompt-injection defenses, agent-friendly CLI, and an MCP vs. CLI benchmark on <code>bloglist-legacy/</code>.</p>
    </div>
    <a class="card-btn" href="chapter-4">Go to Chapter 4 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
