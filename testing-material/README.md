---
layout: default
title: "Testing Material: Local Model Setup & Test Projects"
---

# Testing Material: Local Model Setup & Test Projects

[← Back to Overview](../ai-generated/index.md)

This directory contains three things:

1. A **step-by-step guide** to running a **100% local, private coding agent** (**Ollama + Ministral 3 + VS Code Cline**) with zero cloud accounts, zero API keys, and zero data leaving your machine.
2. **One student brownfield starter project — `bloglist-legacy/` ("Bloglist, Two Years Later")** — used continuously across Chapters 2–4 of [Part 15](../ai-generated/index.md), compatible with **any** model or provider you choose in [Chapter 1](../ai-generated/chapter-1.md) (whether local Ollama or free/student cloud tiers from GitHub Copilot, Google, OpenAI, or Anthropic).
3. **One prose walkthrough reference app — `notes-reference/`** — the final, runnable state of the lightweight "Notes" app used for teaching examples in the prose (for reading and verification only; students do **not** copy this into their submission repository).

### What Lives Where in Part 15

Students build **two distinct projects** inside their single Part 15 submission repository (`fullstack-open-part15/`):

| Project | Origin | Role Across Part 15 |
| :--- | :--- | :--- |
| **`mini-agent/`** | Built from scratch by you (Chapters 1–2) | Your own OpenAI-compatible TypeScript coding agent and automated evaluation runner (Exercises `15.1`–`15.4`, reused for evals & benchmarks in `15.14` and `15.20`). |
| **`bloglist-legacy/`** | Copied from `testing-material/bloglist-legacy/` | The evolved brownfield Bloglist app from Full Stack Open Parts 4–5 after two years of unguided "AI slop" — audited and repaired in Chapter 2 (`15.5`–`15.7`), hardened with Dev Containers, `AGENTS.md`, ESLint, specs, Reading Lists, CI, and Skills in Chapter 3 (`15.8`–`15.14`), and exposed via MCP + an agent-friendly CLI in Chapter 4 (`15.15`–`15.20`). |

*(Plus `testing-material/notes-reference/`, which is strictly a read-only reference for the in-chapter Notes walkthrough examples — not a student project.)*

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

## Step 4: Explore the Starter & Reference Projects

### 1. `bloglist-legacy/` — Student Starter: "Bloglist, Two Years Later" (Chapters 2–4, Exercises `15.5`–`15.20`)

**Why it exists:** A realistic brownfield **Express 5 + `node:sqlite` + TypeScript** application returning to Full Stack Open's Bloglist (Parts 4–5) after two years of unguided agent ("vibe coder") additions. Even though `npm test` initially passes (`4/4`), the codebase has accumulated classic AI-slop defects and missing guardrails. You will audit and repair it in Chapter 2, wrap it in a Dev Container, `AGENTS.md`, ESLint, specs, CI, and Skills in Chapter 3, and add MCP and CLI interfaces in Chapter 4.

**How to use it:**
1. Copy `testing-material/bloglist-legacy/` into `bloglist-legacy/` inside your Part 15 submission repository (`fullstack-open-part15/`).
2. Run `npm install`, `npm run typecheck`, and `npm test` to confirm the baseline compiles and its existing 4 tests pass.
3. Follow the exercises in [Chapter 2](../ai-generated/chapter-2.md) through [Chapter 4](../ai-generated/chapter-4.md).

### 2. `notes-reference/` — Prose Walkthrough Reference: "Notes" (Read-Only Reference)

**Why it exists:** Holds the final, verified state of the lightweight **Notes** walkthrough app (`AGENTS.md`, plain-Markdown spec, Skill, type-checked ESLint, symlink-safe Zod persistence, MCP SDK v2 `stdio` + Streamable HTTP server, and `--json` CLI). Students do **not** copy this folder into their submission repo — it exists so you can inspect and run `npm run verify` on a complete working reference while building your own `bloglist-legacy/` exercises.

---

## Troubleshooting

- **`Connection refused` on `localhost:11434`:** Ollama is not running. Start it with `ollama serve` in a terminal, or launch the Ollama desktop app.
- **Dev Container cannot reach host Ollama on Linux:** Configure Ollama's systemd unit with `Environment="OLLAMA_HOST=0.0.0.0"`, restart `ollama`, and point the container to `http://host.docker.internal:11434`.
- **Slow responses or out-of-memory errors:** Switch to `ministral-3:3b` (`ollama pull ministral-3:3b`), close heavy applications, or swap to a free/student cloud tier from [Chapter 1](../ai-generated/chapter-1.md).
- **Model ignores instructions or makes broken edits:** Give small, focused tasks (one file or one function at a time), start a fresh chat session, and verify that the context window is at least `16384` tokens.
