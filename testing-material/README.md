---
layout: default
title: "Testing Material: Local Model Setup & Test Projects"
---

# Testing Material: Local Model Setup & Test Projects

[← Back to Overview](../ai-generated/index.md)

This directory contains three things:

1. A **step-by-step guide** to running a **100% local, private coding agent** (**Ollama + Ministral 3 + VS Code Cline**) with zero cloud accounts, zero API keys, and zero data leaving your machine.
2. **One student brownfield starter project — `bloglist-legacy/` ("Bloglist, Two Years Later")** — a full-stack TypeScript application used across Chapters 3–5 of [Part 15](../ai-generated/index.md), compatible with **any** model or provider you choose in [Chapter 1](../ai-generated/chapter-1.md) (whether local Ollama or free/student cloud tiers from GitHub Copilot, Google, OpenAI, or Anthropic).
3. **One prose walkthrough reference app — `notes-reference/`** — the final, runnable state of the lightweight "Notes" app used for teaching examples in the prose (for reading and verification only; students do **not** copy this into their submission repository).

### What Lives Where in Part 15

Students work inside a single Part 15 submission repository (`fullstack-open-part15/`) with **two project folders** across the 15 exercises (`15.1`–`15.15`):

| Project | Origin | Role Across Part 15 |
| :--- | :--- | :--- |
| **`mini-agent/`** | Built from scratch by you (Chapters 1, 2 & 4) | Your minimal OpenAI-compatible TypeScript coding agent with read/search tools, workspace confinement, safe `edit_file`, bounded `run_tests`, and a read-only `delegate_explore` subagent. |
| **`bloglist-legacy/`** | Copied from `testing-material/bloglist-legacy/` (Chapter 3) | The evolved full-stack Bloglist app from Full Stack Open Parts 4–5 after two years of unguided "AI slop" — shipped with a pre-baked `src/services/blog-service.ts`, pre-installed type-checked ESLint (`npm run verify`), `.devcontainer/devcontainer.json`, and `ci.example.yml`. Audited, repaired, and guarded with `AGENTS.md`, Skills, deterministic test-immutability guardrails (`guard-agent.ts`), and CI in Chapter 3, extended with spec-driven Bookmarks (`<300` LOC) and programmatic subagents (`delegate_explore` & `review-diff.ts`) in Chapter 4, and exposed via MCP `stdio`, least-privilege boundaries, and an agent-ergonomic `--json` CLI in Chapter 5. |

*(Plus `testing-material/notes-reference/`, which is strictly a read-only reference for the in-chapter Notes walkthrough examples — not a student project.)*

---

## Hardware and Prerequisites (Local Path)

- **VS Code** ([code.visualstudio.com](https://code.visualstudio.com/))
- **Node.js `>= 24.2` (latest 24 LTS)** (upgraded in Part 15 for native TypeScript execution and `import.meta.main`)
- **Disk space:** ~5–10 GB free
- **Memory (RAM or VRAM):**
  - **8 GB RAM:** Use `ministral-3:3b` for lightweight `mini-agent/` loops and small single-file edits
  - **16 GB+ RAM or 8 GB+ GPU VRAM:** Use `ministral-3:8b` *(recommended local minimum for Cline + full-stack tasks)*
  - **24 GB+ RAM or VRAM:** Use `ministral-3:14b` *(highest local capability)*

### Candid `3B` vs. `8B+` Guidance for Cline

When choosing between `ministral-3:3b` and `ministral-3:8b` (or a cloud tier), keep **Turn-1 prompt overhead** in mind:

- **Cline sends ~10k–12k tokens on Turn 1** (its system prompt, workspace environment block, and schemas for its built-in tools) before counting your prompt or the files it opens. By comparison, your minimal `mini-agent/` in Chapter 2 uses only ~1.5k tokens of prompt overhead.
- **Ollama defaults `num_ctx` to `2048` or `4096`** on `/v1/chat/completions` unless explicitly increased—and **silently truncates the earliest tokens** (the top of Cline's system instructions) without returning an HTTP error.
- **Practical takeaway:** `ministral-3:3b` works well for lightweight `mini-agent/` loops and isolated single-file scripts, whereas **Cline + multi-file full-stack tasks** across `bloglist-legacy/` (`shared/`, Express routes, React components, and tests) realistically need **`ministral-3:8b` (or `14b`) with `Context Window` set to `16384`–`32768`**, or a free/student cloud tier.

> **NB (8 GB RAM laptops):** Running Docker Desktop, a VS Code Dev Container, and a local `8B` model at the same time can cause memory swapping on 8 GB machines. Use `ministral-3:3b` for `mini-agent/`, swap to a free/student cloud tier (see [Chapter 1](../ai-generated/chapter-1.md)) for multi-file Cline sessions inside containers, or run verification inside a short-lived `docker run` container only when checking your work.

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

Pull the model variant that matches your hardware (start with `ministral-3:8b`, or `ministral-3:3b` on 8 GB RAM laptops):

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
   - **Model ID:** `ministral-3:8b` (recommended for multi-file full-stack tasks; `ministral-3:3b` only for simple single-file tasks)
5. Set the **Context Window** to at least `16384` (`32768` on 16 GB+ RAM). Because Cline sends ~10k–12k tokens on Turn 1 and Ollama silently truncates above `num_ctx`, leaving this at `2048` or `4096` breaks tool calling.

### Option B: Continue (Alternative for Chat and Autocomplete)

If you also want inline tab-autocomplete alongside chat:

1. Install **Continue** (`continue.continue`) from the VS Code Extensions view.
2. Open Continue's settings and select **Ollama** as the provider with `ministral-3:8b` (or `ministral-3:3b`).

---

## Step 4: Explore the Starter & Reference Projects

### 1. `bloglist-legacy/` — Student Starter: "Bloglist, Two Years Later" (Chapters 3–5)

**Why it exists:** A realistic brownfield **Full-Stack TypeScript** application returning to Full Stack Open's Bloglist (Parts 4–5) after two years of unguided coding-agent ("vibe coder") additions:
- `src/` — Express 5 + `node:sqlite` backend (`app.ts`, `db.ts`, `services/blog-service.ts`, `routes/`, `utils/`, `server.ts`) and `node:test` backend tests
- `shared/` — Shared Zod schemas and inferred TypeScript types (`schemas.ts`)
- `frontend/` — React 19 + Vite UI with Vitest + React Testing Library tests
- `e2e/` — Playwright end-to-end browser tests (`bloglist.spec.ts`)
- `eslint.config.mjs`, `.devcontainer/devcontainer.json`, and `ci.example.yml` — Pre-installed type-checked ESLint (`npm run verify`), non-root `node:24-bookworm` Dev Container config, and starter GitHub Actions CI workflow

Even though `npm run verify` passes out of the box, the codebase has accumulated classic AI-slop defects and missing repo-level guardrails. You will audit and repair those defects and wire up `AGENTS.md`, Skills, deterministic test-immutability guardrails (`guard-agent.ts`), and CI in Chapter 3, ship spec-driven Bookmarks (`<300` LOC) and programmatic subagents (`delegate_explore` & `review-diff.ts`) in Chapter 4, and expose the pre-baked `BlogService` via MCP `stdio`, least-privilege boundaries, and an agent-ergonomic `--json` CLI in Chapter 5.

**How to set up and run the baseline:**

1. Copy `testing-material/bloglist-legacy/` into `bloglist-legacy/` inside your Part 15 submission repository (`fullstack-open-part15/`) and ensure `*.db` and `*.sqlite*` (alongside `.env` and `node_modules/`) are in your root `.gitignore`.
2. Install both root and frontend dependencies, plus Playwright's Chromium browser:
   ```bash
   cd bloglist-legacy
   npm install
   npm --prefix frontend install
   npx playwright install --with-deps chromium
   ```
3. Run the full-stack verification baseline:
   ```bash
   npm run verify
   npm run test:e2e
   ```
4. For interactive local development, copy `.env.example` to `.env` (which defines `JWT_SECRET` and is loaded automatically by `npm start` and `npm run dev:backend` via `node --env-file-if-exists=.env`), then run the backend (`http://localhost:3003`) and Vite frontend (`http://localhost:5173`, proxying `/api`) in two terminals:
   ```bash
   cp .env.example .env
   npm run dev:backend
   npm run dev:frontend
   ```
5. Follow the exercises in [Chapter 1](../ai-generated/chapter-1.md) through [Chapter 5](../ai-generated/chapter-5.md).

### 2. `notes-reference/` — Prose Walkthrough Reference: "Notes" (Read-Only Reference)

**Why it exists:** Holds the final, verified state of the lightweight **Notes** walkthrough app (`AGENTS.md`, plain-Markdown spec, Skill, type-checked ESLint, symlink-safe Zod persistence, MCP SDK v2 `stdio` + Streamable HTTP server, and `--json` CLI). Students do **not** copy this folder into their submission repo — it exists so you can inspect and run `npm run verify` on a complete working reference while building your own `bloglist-legacy/` exercises:

```bash
cd testing-material/notes-reference
npm install
npm run verify   # tsc --noEmit && eslint . && node --test
```

---

## Troubleshooting

- **`Connection refused` on `localhost:11434`:** Ollama is not running. Start it with `ollama serve` in a terminal, or launch the Ollama desktop app.
- **Dev Container cannot reach host Ollama on Linux:** Configure Ollama's systemd unit with `Environment="OLLAMA_HOST=0.0.0.0"`, restart `ollama`, and point the container to `http://host.docker.internal:11434`.
- **Slow responses or out-of-memory errors:** Switch to `ministral-3:3b` for `mini-agent/`, close heavy applications, or swap to a free/student cloud tier from [Chapter 1](../ai-generated/chapter-1.md).
- **Model ignores instructions or emits broken tool calls in Cline:** Check that Cline's **Context Window** is at least `16384` (`32768` recommended) so Ollama does not silently truncate Cline's ~10k–12k token system prompt, start a fresh task, and switch from `3b` to `8b+` or a cloud tier for multi-file edits.
- **Playwright fails with missing browser or system libraries:** Run `npx playwright install --with-deps chromium` inside `bloglist-legacy/`.
- **`ERR_NO_TYPESCRIPT` when running `.ts` files directly on Linux/WSL:** Debian/Ubuntu/WSL `apt` `nodejs` (`+dfsg`) builds omit native TypeScript stripping. Install official Node 24 LTS via `nvm`, `fnm`, or NodeSource, or run inside the `node:24-bookworm` Dev Container.
