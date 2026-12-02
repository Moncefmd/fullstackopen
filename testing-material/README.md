---
layout: default
title: "Testing Material: Local Model Setup & Test Projects"
---

# Testing Material: Local Model Setup & Test Projects

[← Back to Overview](../ai-generated/index.md)

This directory contains two things:

1. A **step-by-step guide** to running a **100% local, private coding agent** (**Ollama + Ministral 3 + VS Code Cline**) with zero cloud accounts, zero API keys, and zero data leaving your machine.
2. **Three self-contained test projects** used in the course exercises—compatible with **any** model or provider you choose in [Chapter 1](../ai-generated/chapter-1.md) (whether local Ollama or free/student cloud tiers from GitHub Copilot, Google, OpenAI, or Anthropic).

---

## Hardware and Prerequisites (Local Path)

- **VS Code** ([code.visualstudio.com](https://code.visualstudio.com/))
- **Node.js v26 LTS** (or newer; v24+ also works for native TypeScript execution)
- **Disk space:** ~5–10 GB free
- **Memory (RAM or VRAM):**
  - **8 GB RAM:** Use `ministral-3:3b` (fast, low memory)
  - **16 GB+ RAM or 8 GB+ GPU VRAM:** Use `ministral-3:8b` *(recommended local default)*
  - **24 GB+ RAM or VRAM:** Use `ministral-3:14b` *(highest local capability)*

> **NB (8 GB RAM laptops):** Running Docker Desktop, a VS Code Dev Container, and local Ollama at the same time can cause memory swapping on 8 GB machines. You can use `ministral-3:3b`, swap to a free/student cloud tier (see [Chapter 1](../ai-generated/chapter-1.md)), or run `npm run verify` inside a short-lived `docker run` container only when verifying changes.

---

## Step 1: Install Ollama

[Ollama](https://ollama.com/) runs open-weight models locally on your computer and exposes both its native API (`http://localhost:11434`) and an **OpenAI-compatible `/v1` API** (`http://localhost:11434/v1`) used by our Chapter 2 TypeScript agent.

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

Check that the local Ollama server and its OpenAI-compatible `/v1/models` endpoint are running:

```bash
curl http://localhost:11434
curl http://localhost:11434/v1/models
```

You should see `Ollama is running` and a JSON list containing `ministral-3:8b`. If not, start it manually in a separate terminal with `ollama serve`.

---

## Step 3: Connect VS Code to Your Local Model

You do not need a cloud account or paid subscription. Use an open-source VS Code extension that talks directly to Ollama (and remember you can switch providers inside Cline's settings anytime).

### Option A: Cline (Recommended for Agentic Coding)

[Cline](https://marketplace.visualstudio.com/items?itemName=saoudrizwan.claude-dev) is an open-source coding agent inside VS Code. It reads files, edits code, and runs terminal commands using your local model (or any cloud API you configure later).

1. Open **VS Code** and go to **Extensions** (`Ctrl+Shift+X` or `Cmd+Shift+X`).
2. Search for **Cline** (`saoudrizwan.claude-dev`) and click **Install**.
3. Click the **Cline** icon in the left Activity Bar.
4. Enter these settings:
   - **API Provider:** `Ollama`
   - **Base URL:** `http://localhost:11434` (or `http://host.docker.internal:11434` when running inside a Dev Container)
   - **Model ID:** `ministral-3:8b` (or `ministral-3:3b`)
5. Set the **Context Window** to at least `16384` (`32768` on 16 GB+ RAM). Without enough context, the agent's system prompt and file contents get cut off.

### Option B: Continue (Alternative for Chat and Autocomplete)

If you also want inline tab-autocomplete alongside chat:

1. Install **Continue** (`continue.continue`) from the VS Code Extensions view.
2. Open Continue's settings and select **Ollama** as the provider with `ministral-3:8b` (or `ministral-3:3b`).

---

## Step 4: Try the Test Projects

### 1. `sample-project/` — Fix-a-Bug Sanity Check (Chapter 2, Exercises 15.2–15.4)

**Why it exists:** Before building real features, verify that your coding agent (and your own `mini-agent.ts` harness) can read files, run tests, diagnose a failing assertion, make a surgical fix without touching the test file, and confirm tests pass.

**How to use it:**
1. Open a copy of `testing-material/sample-project` in VS Code (or run your `mini-agent.ts` inside it).
2. Run `node --test` in the terminal first to see the failing test output yourself.
3. Ask your agent to diagnose and fix the failing behavior without modifying `cart.test.js`, approve its tool calls, and inspect `git diff` once all tests pass.

### 2. `bloglist-legacy/` — "Bloglist 2 Years Later" Brownfield Testbed (Chapter 3, Exercise 15.5)

**Why it exists:** In Chapter 3, we move from toy greenfield files to a realistic brownfield **Express 5 + `node:sqlite` + TypeScript** app (based on Full Stack Open Parts 4–5) after an unguided agent vibe-coded several features onto it. Even though `npm test` is green, it has classic AI-slop warts: untested endpoints, duplicated `list_helper` logic, substring tag matching, and a seeded prompt-injection comment.

**How to use it:**
1. Open a copy of `testing-material/bloglist-legacy` in VS Code.
2. Run `npm install`, `npm run typecheck`, and `npm test` to confirm the existing 4 tests pass.
3. Audit the existing routes (`src/routes/blogs.ts`) and `src/utils/list_helper.ts`, then follow Exercise 15.5 in Chapter 3 to tame the codebase with `AGENTS.md` and tests.

### 3. `todo-starter/` — Sandboxed Monorepo Starter (Chapters 3–4, Exercises 15.6–15.14)

**Why it exists:** Setting up npm workspaces, ESLint (`typescript-eslint` + `no-console` for `packages/mcp`), `AGENTS.md`, and Node `v26` TypeScript exports from scratch can trip up both students and smaller local models. This starter gives you a clean, working baseline so you can focus on sandboxing, OpenSpec, deterministic verification, MCP, and CLI design.

**How to use it:**
1. Copy `testing-material/todo-starter` to `todo-app/` in your Part 15 submission repository.
2. Move `.devcontainer/devcontainer.json` to your **repository root** (`fullstack-open-part15/.devcontainer/devcontainer.json`) with `"postCreateCommand": "npm --prefix todo-app install"` so `.git/` stays accessible inside the Dev Container (see Exercise 15.6).
3. Run `npm install` and `npm run verify` (`typecheck` + `lint` + `test`) inside `todo-app/` to verify `@todo-app/core` passes cleanly.

---

## Troubleshooting

- **`Connection refused` on `localhost:11434`:** Ollama is not running. Start it with `ollama serve` in a terminal, or launch the Ollama desktop app.
- **Dev Container cannot reach host Ollama on Linux:** Configure Ollama's systemd unit with `Environment="OLLAMA_HOST=0.0.0.0"`, restart `ollama`, and point the container to `http://host.docker.internal:11434`.
- **Slow responses or out-of-memory errors:** Switch to `ministral-3:3b` (`ollama pull ministral-3:3b`), close heavy applications, or swap to a free/student cloud tier from [Chapter 1](../ai-generated/chapter-1.md).
- **Model ignores instructions or makes broken edits:** Give small, focused tasks (one file or one function at a time), start a fresh chat session, and verify that the context window is at least `16384` tokens.
