---
layout: default
title: "Chapter 1: Getting Started"
---

# Chapter 1: Getting Started

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)

---

## 1. Why Are We Talking About Agents?

Think back to the apps you built across earlier parts of Full Stack Open. Maybe you wrote the Bloglist backend in Part 4, added a React frontend and end-to-end Playwright tests in Part 5, moved to TypeScript in Part 9, and containerized it in Part 12. You knew every route, schema, and UI component because you wrote every line yourself.

Now imagine reopening that full-stack Bloglist repository two years later—or joining a team where hasty developers spent months pushing features through 40-turn AI chat threads with no specifications, no linter, and no diff review.

We have a realistic copy of that codebase waiting in [testing-material/bloglist-legacy/](../testing-material/bloglist-legacy/). Notice how deceptive it looks at first glance: if you clone it, install dependencies, and run its typecheck, unit tests, and E2E suite, the existing checks come back green. Nobody checked in broken syntax. Yet when AI features are stacked onto an unguarded repository prompt by prompt, classic "AI slop" defects accumulate underneath a passing test badge:

- **Reinvented helpers and unrequested scope:** For example, imagine asking an assistant to add a stats endpoint to a *Notes* app without pointing it to `src/utils/noteStats.ts`. A model often writes duplicate SQL or array logic inline and invents an unrequested response field that diverges from the rest of the API.
- **Forgotten auth, validation, or transactions:** Adding routes in isolation frequently drops an auth middleware, skips strict schema validation on request bodies, runs multi-row writes without a database transaction, or writes naive substring queries instead of exact matching.
- **Unsafe UI rendering and untrusted text:** On the frontend, hasty diffs sometimes bypass framework escaping or pass raw database text directly into an LLM context where untrusted strings can masquerade as instructions.

We will **not** spoil what is broken inside `bloglist-legacy/` here. You will open and audit `bloglist-legacy/` cold in Chapter 2 and uncover its real defects with failing tests first.

This is the reality Part 15 prepares you for. **Coding agents**—AI systems that inspect repositories, edit multiple files, execute shell commands, and iterate on compiler or test errors—now handle a large share of routine implementation. On a real team, you will rarely build a 30-line demo from an empty folder. Instead, you will scope a feature inside an existing full-stack codebase, guide an agent safely, catch regressions or security holes in its diff, and take over when it loops on an error.

Notice how naturally this connects to Part 1d. There, we introduced the **Web Programmer's Oath** (progressing in small steps, watching the console, and deleting broken code instead of piling more code onto it) and Brian Kernighan's debugging law:

> *Everyone knows that debugging is twice as hard as writing a program in the first place. So if you're as clever as you can be when you write it, how will you ever debug it?*

Accepting 300 lines from a sprawling chat thread without reading the diff violates Kernighan's law at scale: you end up maintaining code you cannot debug because you never understood why it was written. An agent is only as reliable as the engineering environment around it. Give it vague prompts, no linter, and weak tests, and you get unmaintainable slop. Give it clear specs, strict TypeScript and ESLint rules, a sandbox, and deterministic tests, and it becomes a genuinely helpful teammate.

### Ground Rules: Yes, AI Is Allowed Here

In Part 1d's *Utilization of Large language models*, we advised turning off Copilot while learning React and Express so autocomplete would not bypass your fundamentals. In Part 15, **using AI coding agents is explicitly encouraged**. Agents are the subject we are studying, and you only learn their failure modes by driving them on real repositories.

Still, the *Web Programmer's Oath* holds, and two non-negotiable standards apply to every exercise you submit:

1. **You own every line you commit.** *"The agent wrote it"* is never an acceptable excuse for an `as any` bypass, a duplicated helper, a deleted test assertion, or a leaked `.env` file. Inspect `git diff` before every commit and be ready to explain every line.
2. **Verify deterministically.** Models are probabilistic text predictors that often end a broken edit by saying *"All done!"*. Never treat chat output as proof. Every exercise requires objective verification: exit code `0` from `tsc --noEmit`, ESLint, `node --test`, Vitest, Playwright E2E, CI pipelines, or reproducible evaluation scripts.

---

## 2. Model Setup, Interchangeability & Context Budgets

A common misconception when starting with coding agents is assuming you must choose one vendor or paid subscription and stick with it for the entire project. **You do not.** In Part 15, **any model and any agent harness can be used, and you can swap them interchangeably at any point**, even between exercises or between planning and coding inside the same repository.

That portability works because our engineering artifacts are **provider-agnostic** across three layers:

1. **The wire protocol is standardized.** Almost every major cloud provider and local runner exposes an **OpenAI-compatible `/v1/chat/completions` API** (alongside `/v1/models`). In Chapter 2, our `mini-agent/` harness reads `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` from environment variables, so switching from a local laptop model to Google AI Studio or OpenRouter takes zero code changes.
2. **Your repository context is portable.** Instead of trapping project knowledge in one vendor's chat history, we store conventions in `AGENTS.md`, reusable procedures in `.agents/skills/`, feature plans in `specs/` (or optionally `openspec/`), static checks in `eslint.config.mjs`, and automated tests in Git. Whether you use VS Code Copilot, Cline, Claude Code, Codex CLI, or Antigravity CLI, the next tool reads the exact same ground truth from disk.
3. **Your tool interfaces are standardized.** In Chapter 4, we build an MCP server and a `--json` CLI using open specifications rather than proprietary plugins, so any compliant harness can operate our software.

### Practical Model Routing

Once you stop hunting for one "best" model, you can practice **model routing**: matching the model to the cognitive load and risk of the step.

- **Frontier reasoning models** earn their keep on brownfield codebase audits, multi-file spec design, and security diff reviews.
- **Fast or free-tier cloud models** fit bounded, well-tested edits such as adding a validated query filter or writing unit tests.
- **Small local models (3B–8B)** work offline, without quotas or data egress. Practicing with an 8B local model also builds strong engineering habits quickly: whereas a frontier model may guess around a sloppy prompt, a small local model exposes vague specs and missing guardrails right away.

In practice, you might use a strong reasoning model (or a free web session on Claude or ChatGPT) to audit an unfamiliar module and draft a tight specification, then hand that unambiguous plan to a fast free-tier model or local `ministral-3:8b` in Cline to implement the route changes and regression tests. Because the wire protocol (`/v1/chat/completions`), repository context, and test suite stay identical, switching models mid-task feels like changing a compiler flag rather than starting over.

### Free, Student, and Local ("Tinfoil Hat") Paths

You can complete every exercise in Part 15 for **$0**. Every major ecosystem offers a free tier, student benefit, or local open-weight setup, and you can mix them freely.

| Path | How to Start ($0) | Best Fit | Watch Out For |
| :--- | :--- | :--- | :--- |
| **GitHub Student** | GitHub Student Developer Pack (Copilot Student) | VS Code agent mode, PR review | Requires school verification; monthly caps |
| **Google (Gemini)** | Google AI Studio free API keys + Antigravity CLI | Long-context analysis, `/v1` scripts | RPM/RPD rate limits; free tier prompt logging |
| **OpenAI (Codex)** | Free ChatGPT web tier, Codex CLI, student grants | Spec drafting, TS/backend debugging | Pay-as-you-go after credits; set spend limits |
| **Anthropic (Claude)** | Free `claude.ai` web tier, Claude Code, partner/OpenRouter credits | Brownfield navigation, spec & diff review | No permanent free CLI tier; pair with API/local |
| **Local ("Tinfoil Hat")** | Ollama + Ministral 3 (`3b`/`8b`/`14b`) + VS Code Cline | 100% privacy, offline work, unlimited loops | Slower on CPU; needs explicit context sizing |

#### Cloud and Student Tiers in Practice

As noted in Part 1d, verified university students can unlock **GitHub Copilot** natively in VS Code via the [GitHub Student Developer Pack](https://education.github.com/pack), giving you integrated chat and multi-file agent mode right away (watch your monthly premium request cap).

If you want a direct API key for TypeScript scripts or Cline without a credit card, [Google AI Studio](https://aistudio.google.com/) offers free-tier Gemini keys and an OpenAI-compatible endpoint (`https://generativelanguage.googleapis.com/v1beta/openai/`) with generous context windows. Google also provides CLI tooling such as **Antigravity CLI** and periodic student credit programs. Expect strict per-minute and daily rate limits on the free tier, which a runaway agent loop can hit quickly.

For OpenAI models, the free [ChatGPT](https://chatgpt.com/) tier works well for planning specs and rubber-ducking errors, while the open-source [Codex CLI](https://github.com/openai/codex) lets you run terminal loops with your own key or account (and student API grants sometimes appear via GitHub Education partners or hackathons). If you ever attach billing to an API account, set a hard monthly spending limit first.

Anthropic's [claude.ai](https://claude.ai/) free web tier is strong for reading unfamiliar brownfield modules and reviewing pull request diffs, while [Claude Code](https://docs.anthropic.com/en/docs/claude-code) offers a terminal harness using an API key or Pro/Max subscription. Because Anthropic lacks a permanent free CLI tier, students on a $0 budget commonly pair free Claude web planning (or education/OpenRouter credits, which also expose an OpenAI-compatible `/v1` endpoint) with Google AI Studio or local Ollama for iterative coding loops.

#### The Local / Privacy-First ("Tinfoil Hat") Path

If you prefer zero accounts, zero telemetry, zero rate limits, and complete offline capability, run open-weight models locally. Install [Ollama](https://ollama.com/), pull **Ministral 3** (`ministral-3:8b` for 16 GB+ RAM or 8 GB+ GPU VRAM, `ministral-3:3b` for 8 GB laptops, or `ministral-3:14b` for 24 GB+ systems), and connect it to the open-source **Cline** extension in VS Code. Ollama exposes `http://localhost:11434/v1` out of the box, so every script and exercise in Part 15 runs locally without sending a byte off your machine.

Follow our full setup and troubleshooting guide in [Testing Material: Local Model Setup & Test Projects](../testing-material/README.md).

> **NB (Data Retention & Secret Hygiene):** Free cloud tiers and free API keys often log prompts for abuse prevention or model training unless covered by a paid zero-retention plan. Never paste `.env` files, database passwords, SSH keys, or proprietary company code into a free cloud prompt. Always ignore `.env` in Git, load keys solely from environment variables, and switch to local Ollama whenever privacy matters.

### Context Window Budgets: Cline vs. `mini-agent` & Ollama's Silent `num_ctx` Truncation

Before writing your first LLM script, you need to understand a failure mode that trips up almost everyone running local models inside IDE agents: **Turn-1 prompt overhead and silent context truncation**.

1. **Cline's ~10k–12k token Turn-1 overhead vs. `mini-agent` (~1.5k tokens):** Full-featured IDE agents like Cline pack a comprehensive system prompt, workspace rules, OS/shell environment metadata, and full JSON schemas for a dozen built-in tools into the very first message—roughly **10,000–12,000 tokens** before you even type *"fix the bug"*. By contrast, the custom `mini-agent/` harness you will build in Chapter 2 uses a minimal system prompt and a handful of small tool schemas totaling roughly **1,500 tokens**.
2. **Ollama's silent `num_ctx` (`2048`/`4096`) truncation:** By default, Ollama serves `/v1/chat/completions` with a small context window (`num_ctx`, typically `2048` or `4096` tokens unless overridden by the client or Modelfile). Crucially, when your prompt exceeds `num_ctx`, Ollama does **not** return an HTTP `400` context-length error—it **silently truncates the earliest tokens from the beginning of the prompt**. On Turn 1 with Cline, a `4096`-token `num_ctx` wipes out the first ~6,000–8,000 tokens of Cline's system instructions and tool formatting rules without any visible error message. The model appears "stubborn" or emits malformed tool calls only because it never saw its instructions!
3. **`ministral-3:3b` vs. `8B+` or cloud tiers:** Because `mini-agent/` only sends ~1.5k tokens of overhead plus small, focused file reads, `ministral-3:3b` works well for lightweight `mini-agent` loops and quick 8 GB-laptop experiments. For **Cline + multi-file full-stack tasks** (touching `shared/`, Express routes, React components, and tests together), you realistically need **`8B+` locally** (such as `ministral-3:8b` or `14b`) with Cline's **Context Window** explicitly set to at least **`16384`** (`32768` on 16 GB+ RAM), or a **free/student cloud tier**.

> **NB (8 GB RAM laptops):** Running Docker Desktop, a full VS Code Dev Container, and a local `8B` model simultaneously can trigger memory swapping on 8 GB machines. Use `ministral-3:3b` for lightweight `mini-agent` exercises, or swap effortlessly to a free cloud tier via environment variables when driving multi-file edits inside containers.

---

### Exercise 15.1: Model Endpoint & Context Window Check

Initialize your Part 15 submission repository (`fullstack-open-part15`) and prove in code that any OpenAI-compatible model endpoint can be probed, configured, and swapped purely via environment variables—while observing real token counts so silent truncation never catches you off guard:

1. Create a new GitHub repository (`fullstack-open-part15`) and clone it locally.
2. At the repository root, create `.gitignore` ignoring `node_modules/`, `.env`, `.env.*`, `playwright-report/`, `test-results/`, and editor/OS temp files.
3. Inside `mini-agent/`, create `mini-agent/src/check-llm.ts` using Node's built-in `fetch`, configured **purely** via `LLM_BASE_URL`, `LLM_API_KEY` (optional or defaulting to `'ollama'` for local Ollama), and `LLM_MODEL`. Fail with a clear error and non-zero exit code (without logging `LLM_API_KEY`) if required configuration is missing or a request fails.
4. Have `mini-agent/src/check-llm.ts` perform two checks:
   - **Models check:** Normalize any trailing slash on `LLM_BASE_URL`, call `GET ${baseUrl}/models` (with `Authorization: Bearer ...` when `LLM_API_KEY` is set), print how many models were returned, and report whether `LLM_MODEL` appears in the list.
   - **1-turn completion & token budget check:** Call `POST ${baseUrl}/chat/completions` with `model: LLM_MODEL` and one `{ role: 'user', content: '...' }` message asking for a short reply (and optionally pass a long enough system prompt or inspect Ollama's `num_ctx` setting if using Ollama), then print the assistant's message and the returned `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`).
5. **Swap models without touching code:** Run `node mini-agent/src/check-llm.ts` twice against **two different models or two different providers** by changing **only environment variables** (for example, `ministral-3:3b` vs. `ministral-3:8b` on Ollama, or local Ollama vs. Google AI Studio / OpenRouter). If you use Ollama with Cline, verify in Cline settings that your **Context Window** is set to at least `16384` (never default `2048`/`4096`).
6. Record your chosen model/provider path(s), Cline/local context-window setting (if applicable), and the sanitized outputs from both `check-llm.ts` runs (with API keys redacted) in `reports/15-1-endpoint-check.md`. Verify `.env` is ignored by Git, then commit and push `.gitignore`, `mini-agent/`, and `reports/15-1-endpoint-check.md`.

---

## 3. Checking Your Toolchain (and a TypeScript Surprise)

Before connecting models to real files and tests, let's verify our local deterministic tools. We use **Node.js 24+** (v24 LTS or v26 LTS, matching Full Stack Open Part 0), **npm**, **TypeScript**, **ESLint**, **Git**, **VS Code**, and **Docker** (which sandboxes our agents in Chapter 3).

Check your versions in a terminal:

```bash
$ node --version
v24.x.x   # or v26.x.x
$ npm --version
11.x.x
$ git --version
git version 2.x.x
$ docker --version
Docker version 27.x.x
```

Next, confirm the Docker daemon actually runs containers under your user account:

```bash
$ docker run --rm hello-world
```

Seeing `Hello from Docker!` confirms your container runtime works.

> **NB:** On Linux, if `docker run` fails with `permission denied while trying to connect to the Docker daemon socket`, add your user to the `docker` group (`sudo usermod -aG docker $USER`), then log out and back in so the group change applies. On macOS or Windows, start Docker Desktop.

### Native TypeScript Type-Stripping in Modern Node.js

In Part 9, running TypeScript required `ts-node` or compiling to JavaScript first. Modern Node.js (`24+` / `v26`) runs `.ts` files directly using native type-stripping. That is fast and convenient, yet it hides a surprise worth seeing firsthand.

Suppose we adapt Part 9b's `multiplier.ts` with TypeScript parameter types and a deliberate type bug on the last line:

```typescript
// multiplier.ts
const multiplicator = (a: number, b: number, printText: string) => {
  console.log(printText, a * b);
};

multiplicator('how about a string?', 4, 'Multiplied a string and 4, the result is:');
```

Run it directly with Node:

```bash
$ node multiplier.ts
Multiplied a string and 4, the result is: NaN
```

Wait—look closely at that output! Node did not complain about `'how about a string?'` at all. It ran the file and printed `NaN`.

Why? Because Node's native TypeScript support performs **type-stripping**, not **type-checking**. At load time, Node simply erases `: number` and `: string` as whitespace and executes the remaining JavaScript. Startup stays instant, but `node` will never catch mismatched arguments, missing fields, or unsafe `as any` casts.

If we run `npx tsc --noEmit` on that exact same file, TypeScript immediately stops us before a single line executes:

```text
multiplier.ts:6:15 - error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.

6 multiplicator('how about a string?', 4, 'Multiplied a string and 4, the result is:');
                ~~~~~~~~~~~~~~~~~~~~~
```

Now try adding a classic TypeScript `enum` to the same file:

```typescript
enum Operation {
  Multiply = 'multiply',
  Add = 'add',
  Divide = 'divide',
}
```

Running `node multiplier.ts` now crashes immediately:

```text
SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode
```

Most TypeScript syntax (type aliases, interfaces, `import type`, parameter types) is **erasable**: removing it leaves valid JavaScript. A few legacy constructs (`enum`, runtime `namespace`, and constructor parameter properties) emit runtime JavaScript objects instead. In strip-only mode, Node refuses to transform syntax and rejects them at startup. Switching `enum Operation` to `type Operation = 'multiply' | 'add' | 'divide';` fixes the crash cleanly.

Even better, with `"erasableSyntaxOnly": true` enabled in `tsconfig.json`, `tsc --noEmit` catches that mistake during static checking too:

```text
multiplier.ts:1:1 - error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.

1 enum Operation {
  ~~~~~~~~~~~~~~~~
```

To catch both type bugs like `'how about a string?'` and non-erasable syntax before runtime, every Part 15 project pairs `node` with `tsc --noEmit` and this baseline `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"]
}
```

Every option here maps directly to what we just saw: `"noEmit": true` lets `tsc` check types without writing `.js` build output; `"allowImportingTsExtensions": true` allows explicit `.ts` relative imports required by Node's ESM loader; `"erasableSyntaxOnly": true` instructs `tsc` to reject `enum` and other non-strippable syntax during type-checking; `"module": "NodeNext"` and `"moduleResolution": "NodeNext"` align `tsc` with `"type": "module"` in `package.json`; and `"strict": true` bans implicit `any` and enforces null safety.

---

## 4. Setting Up Your Submission Workspace

Your `fullstack-open-part15/` repository houses **two projects** side by side:

1. **`mini-agent/`**: The provider-agnostic TypeScript agent harness you started in Exercise `15.1` and will expand into a full coding agent and eval runner.
2. **`bloglist-legacy/`**: Copied from [testing-material/bloglist-legacy/](../testing-material/bloglist-legacy/), our full-stack brownfield application:
   - `shared/` — Shared Zod schemas and inferred TypeScript types (`schemas.ts`)
   - `src/` — Express 5 + `node:sqlite` API server (`app.ts`, `db.ts`, `routes/`, `utils/`, `server.ts`) and `node:test` backend tests
   - `frontend/` — React 19 + Vite UI and Vitest + React Testing Library component tests
   - `e2e/` — Playwright end-to-end browser tests (`bloglist.spec.ts`)

From inside `bloglist-legacy/`, the root `package.json` scripts tie all three test layers together:

- `npm run typecheck` checks both the backend/shared TypeScript project and `frontend/`.
- `npm test` runs both `test:backend` (`node --test`) and `test:frontend` (`vitest run`).
- `npm run test:e2e` runs the Playwright suite against the app.

In Chapter 2, you will inspect `bloglist-legacy/` cold and start uncovering what those initial green checks miss. First, let's get the full-stack baseline running cleanly on your machine.

---

### Exercise 15.2: Submission Workspace & Full-Stack Baseline

Finish initializing `mini-agent/` with strict TypeScript checking, bring `bloglist-legacy/` into your submission repository, and verify the full-stack baseline:

1. Inside `mini-agent/`, finalize the TypeScript Node project:
   - Ensure `package.json` has `"type": "module"`, `typescript` and `@types/node` (such as `^24.0.0` matching your Node `24+` baseline) in `devDependencies`, and these scripts: `"check-env": "node src/check-env.ts"`, `"check-llm": "node src/check-llm.ts"`, `"typecheck": "tsc --noEmit"`, and `"test": "node --test"` (adding `"test"` now ensures GitHub Actions CI in Chapter 3 runs cleanly).
   - Add `tsconfig.json` matching the baseline configuration from Section 3.
   - Create `mini-agent/src/check-env.ts` with a typed helper function that prints your Node.js version and OS platform.
2. **Verify the type-stripping gap:** Temporarily introduce a type mismatch (or an `enum`) in `mini-agent/src/check-env.ts`, run both `node src/check-env.ts` and `npm run typecheck`, and note the difference in `mini-agent/README.md`. Then fix the code so `npm run check-env`, `npm run check-llm`, and `npm run typecheck` all exit with code `0`.
3. Copy `testing-material/bloglist-legacy/` into `fullstack-open-part15/bloglist-legacy/` (keeping `node_modules/` out of Git), and add `*.db` and `*.sqlite*` to your root `.gitignore` so `bloglist.db` and SQLite sidecar files are never accidentally committed. Notice that `bloglist-legacy/.env.example` defines `JWT_SECRET` for local server runs (loaded automatically via `node --env-file-if-exists=.env` in `bloglist-legacy/package.json`); copy `.env.example` to `.env` if you run `npm run dev:backend` or `npm start` manually.
4. Install dependencies for both the backend/root and the React frontend, plus Playwright's Chromium browser binary:
   ```bash
   cd bloglist-legacy
   npm install
   npm --prefix frontend install
   npx playwright install --with-deps chromium   # or: npx playwright install chromium
   ```
   *(If `--with-deps` requires `sudo` on your machine and you prefer not to install OS packages globally yet, run `npx playwright install chromium` or verify test discovery with `npx playwright test --list`.)*
5. Run the full-stack baseline checks inside `bloglist-legacy/` and confirm all pass:
   ```bash
   npm run typecheck
   npm test
   npx playwright test --list
   npm run test:e2e
   ```
6. At the repository root, create `README.md` recording your OS, Node.js (`24+`) version, TypeScript version, `docker run --rm hello-world` output, and a summary of your passing `mini-agent/` and `bloglist-legacy/` baseline checks.
7. Inspect `git status` and `git diff` (confirming no `node_modules/`, `.env`, `*.db`, or `*.sqlite*` files are tracked), then commit and push.

---

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)
