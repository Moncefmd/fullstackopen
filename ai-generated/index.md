# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In Part 1d, we also took a brief look at using language models as a "copilot" while remembering Brian Kernighan's debugging law: *if you cannot understand the code you wrote, you cannot debug it*.

In this part, we move from inline autocomplete and chat windows to **AI coding agents**—systems that read repositories, edit multiple files, run tests, and iterate on compiler errors—and study how to integrate them into a disciplined software engineering workflow without sacrificing code quality, security, or ownership.

Across all four chapters, the course narrative walks through a realistic brownfield codebase—**`bloglist-legacy` ("Bloglist, Two Years Later")**, an Express 5 + `node:sqlite` + TypeScript app that an unguided "vibe coder" agent bolted features onto—while you apply the same architecture independently to your own multi-package **`todo-app`** (plus targeted brownfield audit, onboarding, and security labs on `bloglist-legacy`).

Rather than locking you into a single vendor, we will learn how to:

1. **Choose and swap models freely** (Chapter 1 | Exercises `15.1`–`15.2`): Use **any** model or coding harness—swapping between free/student cloud tiers (GitHub Student Developer Pack, Google AI Studio / Antigravity CLI, OpenAI / Codex CLI, Anthropic / Claude) and a 100% local open-weight setup (**Ministral 3** via **Ollama**) whenever you want—and understand Node.js v26 native TypeScript type-stripping vs. `tsc --noEmit`.
2. **Understand the machinery and audit AI slop** (Chapter 2 | Exercises `15.3`–`15.8`): Build a hardened OpenAI-compatible TypeScript agent harness from scratch in three inductive stages, diagnose context rot, test tampering, prompt injection, and slopsquatting, and audit & repair the vibe-coded defects in `bloglist-legacy`.
3. **Engineer the agentic workflow** (Chapter 3 | Exercises `15.9`–`15.16`): Context engineering (`AGENTS.md` and Skills), root-mounted non-root Docker Dev Container sandboxes, deterministic verification (`tsc`, **ESLint**, tests, and GitHub Actions CI), spec-driven development with **OpenSpec 2.x**, and automated agent evals with SHA-256 test-file immutability checks.
4. **Develop for agents** (Chapter 4 | Exercises `15.17`–`15.22`): Flip the perspective and expose your application *to* agents via a modern **MCP TypeScript SDK v2** server (both `stdio` and Express Streamable HTTP with `hostHeaderValidation` and indirect prompt-injection defenses), symlink-safe Zod persistence, and an **agent-friendly CLI**—ending with a head-to-head MCP vs. CLI agent benchmark.

### Prerequisites and Submissions

Before starting, you should be comfortable with **TypeScript** (Part 9), **Node.js / Express** (Part 3), **automated testing** (Part 4), and **containers** (Part 12).

All **22 exercises (`15.1`–`15.22`)** in this part are submitted to a **single GitHub repository** (for example, `fullstack-open-part15`) with the following structure as we progress through the chapters:

```text
fullstack-open-part15/
├── .devcontainer/
│   └── devcontainer.json   # Exercise 15.10 (at repo root so .git/ works inside the sandbox!)
├── .github/workflows/
│   └── verify.yml          # Exercise 15.14 (CI across bloglist-legacy & todo-app)
├── exercise15_1/           # Toolchain & native TS type-stripping check
├── exercise15_2/           # Provider-agnostic /v1 LLM connectivity & model swap
├── exercise15_3/           # Hardened TypeScript mini-agent + approval & token budgets (15.3, 15.7)
├── exercise15_4/           # sample-project/ fix with mini-agent & editor harness
├── bloglist-legacy/        # Brownfield Express 5 + node:sqlite labs (15.5, 15.6, 15.9, 15.20)
├── script-answers/
│   ├── exercise15_8.md     # Failure-mode reproduction lab
│   ├── exercise15_16.md    # Eval runner report
│   ├── exercise15_19.md    # MCP stdio harness verification
│   ├── exercise15_20.md    # Indirect prompt-injection analysis
│   └── exercise15_22.md    # MCP vs. CLI benchmark report
└── todo-app/               # Exercises 15.10–15.19, 15.21–15.22
    ├── .agents/skills/     # Exercise 15.15 (verify-pr & new-package skills)
    ├── AGENTS.md
    ├── eslint.config.mjs   # Deterministic linting (no-explicit-any, no-console in packages/mcp)
    ├── evals/              # Exercises 15.16 & 15.22
    ├── openspec/           # Exercises 15.11 & 15.13
    ├── packages/
    │   ├── core/           # Shared Todo domain & symlink-safe Zod persistence (15.12, 15.17)
    │   ├── api/            # HTTP server (15.13)
    │   ├── mcp/            # MCP SDK v2 stdio + Streamable HTTP server (15.18, 15.19)
    │   └── cli/            # Agent-friendly --json CLI binary (15.21)
    └── package.json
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
      <p><strong>Agents (Ex 15.3–15.8)</strong><br>Build a hardened OpenAI-compatible TypeScript harness in 3 stages, diagnose failure modes, and audit &amp; fix the vibe-coded defects in <code>bloglist-legacy</code>.</p>
    </div>
    <a class="card-btn" href="chapter-2">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3</h3>
      <p><strong>Agentic Development (Ex 15.9–15.16)</strong><br>Context engineering, Skills, root-mounted Dev Containers, ESLint + CI, OpenSpec 2.x on Bloglist Reading Lists, and SHA-256 test-immutability evals.</p>
    </div>
    <a class="card-btn" href="chapter-3">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4</h3>
      <p><strong>Developing for Agents (Ex 15.17–15.22)</strong><br>MCP TypeScript SDK v2 (<code>stdio</code> &amp; Streamable HTTP), prompt-injection defenses, symlink-safe Zod persistence, agent-friendly CLIs, and an MCP vs. CLI benchmark.</p>
    </div>
    <a class="card-btn" href="chapter-4">Go to Chapter 4 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
