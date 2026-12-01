# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/), dedicated to **Agentic Workflows**.

## Overview

In Parts 0–14, we built web applications, tests, containers, and CI/CD pipelines by hand. In this part, we look at how **AI coding agents** fit into that same engineering workflow—and just as importantly, where they go wrong when left unsupervised.

Rather than treating an agent as a magic box, we will learn how to:

1. **Understand the machinery** (Chapter 2): What an agent actually is (an LLM wrapped in a tool loop), why it fails, and how to run a free, private local agent (**Ministral 3** via **Ollama**) in VS Code.
2. **Engineer the workflow** (Chapter 3): Context engineering, sandboxing with Docker Dev Containers, deterministic verification, and spec-driven development with **OpenSpec** while building a database-free TypeScript Todo application.
3. **Develop for agents** (Chapter 4): Exposing that same Todo application to agents via a **Model Context Protocol (MCP) server** and an **agent-friendly CLI**.

### Prerequisites and Submissions

Before starting, you should be comfortable with **TypeScript** (Part 9), **Node.js / Express** (Part 3), **automated testing** (Part 4), and **containers** (Part 12).

All exercises in this part are submitted to a **single GitHub repository** (for example, `fullstack-open-part15`) with the following structure as we progress through the chapters:

```text
fullstack-open-part15/
├── .github/workflows/
│   └── verify.yml          # Exercise 15.8 (CI)
├── exercise15_1/
├── exercise15_2/
├── script-answers/
│   ├── exercise15_4.md
│   ├── exercise15_10.md
│   ├── exercise15_12.md
│   └── exercise15_14.md
├── starter-notes-api/      # Exercise 15.5
└── todo-app/               # Exercises 15.6–15.14
    ├── .agents/skills/     # Exercise 15.10
    ├── .devcontainer/
    ├── AGENTS.md
    ├── evals/              # Exercise 15.10
    ├── openspec/
    ├── packages/
    │   ├── core/           # Shared Todo domain & service (no DB)
    │   ├── api/            # HTTP server (Chapter 3)
    │   ├── mcp/            # MCP server (Chapter 4)
    │   └── cli/            # CLI binary (Chapter 4)
    └── package.json
```

You do **not** need paid access to GitHub Copilot, Claude, or Gemini to complete this part. Every exercise can be done using a local model on your own machine.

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
      <p><strong>Getting Started</strong><br>Why agentic workflows matter, course AI rules, and setting up your Node.js v26 LTS and Docker environment.</p>
    </div>
    <a class="card-btn" href="chapter-1">Go to Chapter 1 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 2</h3>
      <p><strong>Agents</strong><br>What an agent actually is (LLM + harness), how tool calling works, why agents fail, industry examples, and setting up Ministral 3 locally.</p>
    </div>
    <a class="card-btn" href="chapter-2">Go to Chapter 2 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 3</h3>
      <p><strong>Agentic Development</strong><br>Vibe coding vs. engineering, context engineering, Dev Container sandboxes, deterministic verification, OpenSpec, and the Todo app.</p>
    </div>
    <a class="card-btn" href="chapter-3">Go to Chapter 3 &rarr;</a>
  </div>

  <div class="card">
    <div>
      <h3>Chapter 4</h3>
      <p><strong>Developing for Agents</strong><br>Building software that agents can use reliably: an MCP server and an agent-friendly CLI for our Todo app.</p>
    </div>
    <a class="card-btn" href="chapter-4">Go to Chapter 4 &rarr;</a>
  </div>
</div>

---

## License

This project is licensed under the [MIT License](../LICENSE).
