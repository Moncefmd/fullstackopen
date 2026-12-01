---
layout: default
title: "Testing Material: Local Model Setup & Test Projects"
---

# Testing Material: Local Model Setup & Test Projects

[← Back to Overview](../ai-generated/index.md)

This directory contains two things:

1. A **step-by-step guide** to running a local coding agent (**Ollama + Ministral 3 + VS Code Cline**) without cloud accounts or API keys.
2. **Three self-contained test projects** used in the course exercises so you can try out your local agent right away with zero `npm install` friction.

---

## Hardware and Prerequisites

- **VS Code** ([code.visualstudio.com](https://code.visualstudio.com/))
- **Node.js v26 LTS** (or newer; v24+ also works for native TypeScript execution)
- **Disk space:** ~5–10 GB free
- **Memory (RAM or VRAM):**
  - **8 GB RAM:** Use `ministral-3:3b` (fast, low memory)
  - **16 GB+ RAM or 8 GB+ GPU VRAM:** Use `ministral-3:8b` *(recommended default)*
  - **24 GB+ RAM or VRAM:** Use `ministral-3:14b` *(highest capability)*

> **NB (8 GB RAM laptops):** Running Docker Desktop, a VS Code Dev Container, and Ollama at the same time can cause memory swapping on 8 GB machines. Use `ministral-3:3b`, close unused browser tabs, or run `npm run verify` inside a quick `docker run` container only when verifying changes.

---

## Step 1: Install Ollama

[Ollama](https://ollama.com/) runs open-weight models locally on your computer and exposes a local API at `http://localhost:11434`.

- **macOS:** Download the installer from [ollama.com/download](https://ollama.com/download), or run `brew install ollama`.
- **Windows:** Download and run the installer from [ollama.com/download](https://ollama.com/download).
- **Linux:**
  ```bash
  curl -fsSL https://ollama.com/install.sh | sh
  ```

Verify the installation in a terminal:

```bash
ollama --version
```

---

## Step 2: Download and Test Ministral 3

Pull the model variant that matches your hardware (start with `ministral-3:8b`, or use `ministral-3:3b` on 8 GB RAM laptops):

```bash
ollama pull ministral-3:8b
```

Run a quick test prompt in your terminal:

```bash
ollama run ministral-3:8b "Write a JavaScript function that reverses a string."
```

Check that the local Ollama server is running:

```bash
curl http://localhost:11434
```

You should see `Ollama is running`. If not, start it manually in a separate terminal with `ollama serve`.

---

## Step 3: Connect VS Code to Your Local Model

You do not need a GitHub account or a Copilot subscription. Use an open-source VS Code extension that talks directly to Ollama.

### Option A: Cline (Recommended for Agentic Coding)

[Cline](https://marketplace.visualstudio.com/items?itemName=saoudrizwan.claude-dev) is an open-source coding agent inside VS Code. It reads files, edits code, and runs terminal commands using your local model.

1. Open **VS Code** and go to **Extensions** (`Ctrl+Shift+X` or `Cmd+Shift+X`).
2. Search for **Cline** (`saoudrizwan.claude-dev`) and click **Install**.
3. Click the **Cline** icon in the left Activity Bar.
4. Enter these settings:
   - **API Provider:** `Ollama`
   - **Base URL:** `http://localhost:11434`
   - **Model ID:** `ministral-3:8b` (or `ministral-3:3b`)
5. Set the **Context Window** to at least `16384` (`32768` on 16 GB+ RAM). Without enough context, the agent's system prompt and file contents get cut off.

### Option B: Continue (Alternative for Chat and Autocomplete)

If you also want inline tab-autocomplete alongside chat:

1. Install **Continue** (`continue.continue`) from the VS Code Extensions view.
2. Open Continue's settings and select **Ollama** as the provider with `ministral-3:8b` (or `ministral-3:3b`).

---

## Step 4: Try the Test Projects

### 1. `sample-project/` — Fix-a-Bug Sanity Check (Chapter 2, Exercise 15.3)

**Why it exists:** Before building real features, you need to verify that your local model can actually use tools (read a file, edit it, and run tests) in a loop.

**How to use it:**
1. Open `testing-material/sample-project` in VS Code.
2. Run `node --test` in the terminal—2 of the 4 tests fail due to a discount-calculation bug in `cart.js`.
3. Open **Cline** and ask it:
   > Read `cart.js` and `cart.test.js`, run `node --test`, fix the bug in `cart.js`, and run `node --test` again to verify all tests pass.
4. Approve Cline's file read, edit, and command prompts, and confirm all 4 tests pass.

### 2. `starter-notes-api/` — Vibe-a-Feature Testbed (Chapter 3, Exercise 15.5)

**Why it exists:** In Chapter 3, we explore why "vibe coding" a new feature works well *when* a codebase already has clean types and a passing test suite. This zero-dependency TypeScript HTTP API lets you test that loop immediately.

**How to use it:**
1. Open `testing-material/starter-notes-api` in VS Code.
2. Run `npm test` to confirm all 3 existing tests pass.
3. Ask Cline to add case-insensitive tag filtering (`GET /notes?tag=work`) along with new integration tests in `src/notes.test.ts`, and iterate until `npm test` is green again.

### 3. `todo-starter/` — Sandboxed Monorepo Starter (Chapters 3–4, Exercises 15.6–15.14)

**Why it exists:** Setting up npm workspaces, `.devcontainer/devcontainer.json`, `AGENTS.md`, and Node `v26` TypeScript exports from scratch can trip up both students and small local models (`3B`/`8B`). This starter gives you a clean, working baseline so you can focus on sandboxing, OpenSpec, MCP, and CLI design.

**How to use it:**
1. Copy `testing-material/todo-starter` to `todo-app/` in your Part 15 submission repository.
2. Run `npm test` to verify `@todo-app/core` passes its initial test, then reopen `todo-app/` in the Dev Container in Exercise 15.6.

---

## Troubleshooting

- **`Connection refused` on `localhost:11434`:** Ollama is not running. Start it with `ollama serve` in a terminal, or launch the Ollama desktop app.
- **Slow responses or out-of-memory errors:** Switch to `ministral-3:3b` (`ollama pull ministral-3:3b`) and close heavy applications.
- **Model ignores instructions or makes broken edits:** Give small, focused tasks (one file or one function at a time) and verify that the context window is at least `16384` tokens.
