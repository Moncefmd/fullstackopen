# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In Part 1d, we also took a brief look at using language models as a "copilot" while remembering Brian Kernighan's debugging law: *if you cannot understand the code you wrote, you cannot debug it*.

In this part, we move from inline autocomplete and chat windows to **AI coding agents**—systems that read repositories, edit multiple files, run tests, and iterate on compiler errors—and study how to integrate them into a disciplined software engineering workflow without sacrificing code quality, security, or ownership.

Rather than treating an agent as a magic box or locking you into a single vendor, we will learn how to:

1. **Choose and swap models freely** (Chapter 1): Use **any** model or coding harness—swapping between free/student cloud tiers (Google, Anthropic, OpenAI, GitHub Copilot) and a 100% local open-weight setup (**Ministral 3** via **Ollama**) whenever you want.
2. **Understand the machinery and failure modes** (Chapter 2): Build a real OpenAI-compatible TypeScript agent loop from scratch, observe how tool calling and context windows work mechanically, and recognize context rot, test tampering, prompt injection, and "AI slop".
3. **Engineer the workflow** (Chapter 3): Context engineering (`AGENTS.md` and Skills), root-mounted Docker Dev Container sandboxes, deterministic verification (`tsc`, **ESLint**, tests, and CI), spec-driven development with **OpenSpec**, and automated agent evals.
4. **Develop for agents** (Chapter 4): Flip the perspective and expose your application *to* agents via a modern **Model Context Protocol (MCP) server** (both `stdio` and Streamable HTTP) and an **agent-friendly CLI**.

### Prerequisites and Submissions

Before starting, you should be comfortable with **TypeScript** (Part 9), **Node.js / Express** (Part 3), **automated testing** (Part 4), and **containers** (Part 12).

All exercises in this part are submitted to a **single GitHub repository** (for example, `fullstack-open-part15`) with the following structure as we progress through the chapters:

```text
fullstack-open-part15/
├── .devcontainer/
│   └── devcontainer.json   # Exercise 15.6 (at repo root so .git/ works inside the sandbox!)
├── .github/workflows/
│   └── verify.yml          # Exercise 15.9 (CI)
├── exercise15_1/
├── exercise15_2/           # Extended OpenAI-compatible TypeScript mini-agent
├── script-answers/
│   ├── exercise15_4.md
│   ├── exercise15_10.md
│   ├── exercise15_12.md
│   └── exercise15_14.md
├── bloglist-legacy/        # Exercise 15.5 (Brownfield Express + node:sqlite)
└── todo-app/               # Exercises 15.6–15.14
    ├── .agents/skills/     # Exercise 15.10
    ├── AGENTS.md
    ├── eslint.config.mjs   # Deterministic linting (including no-console in packages/mcp)
    ├── evals/              # Exercise 15.10
    ├── openspec/
    ├── packages/
    │   ├── core/           # Shared Todo domain & Zod-validated persistence
    │   ├── api/            # HTTP server (Chapter 3)
    │   ├── mcp/            # MCP server (Chapter 4)
    │   └── cli/            # CLI binary (Chapter 4)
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
      <p><strong>Getting Started</strong><br>Why agentic workflows matter, ground rules, choosing and swapping any model (free/student cloud tiers &amp; local Ministral 3), and setting up Node.js v26 LTS, TypeScript, and Docker.</p>
    </div>
    <a class="card-btn" href="chapter-1">Go to Chapter 1 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 2</h3>
      <p><strong>Agents</strong><br>Build an OpenAI-compatible TypeScript agent harness from scratch, understand tool calling and context growth, diagnose failure modes, and audit AI-generated diffs.</p>
    </div>
    <a class="card-btn" href="chapter-2">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3</h3>
      <p><strong>Agentic Development</strong><br>Vibe coding vs. agentic engineering, context engineering, root-mounted Dev Containers, ESLint + TypeScript verification, OpenSpec 2.x, and automated evals.</p>
    </div>
    <a class="card-btn" href="chapter-3">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4</h3>
      <p><strong>Developing for Agents</strong><br>Building software that agents can operate reliably: an MCP SDK v2 server (stdio &amp; Streamable HTTP), Zod-validated persistence, and an agent-friendly CLI.</p>
    </div>
    <a class="card-btn" href="chapter-4">Go to Chapter 4 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
