---
layout: default
title: "Chapter 1: Getting Started"
---

# Chapter 1: Getting Started

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)

---

## Why Are We Talking About Agents?

Throughout Full Stack Open, we have focused on building software by hand: writing React components, wiring up Express endpoints, writing `node:test` and Playwright suites, and debugging Dockerfiles when something refuses to start.

Those fundamentals still matter—in fact, they matter *more* now. In modern software teams, **coding agents** (AI systems that read repositories, edit multiple files, run tests, and iterate on compiler errors) handle a growing share of routine implementation work. As a junior engineer joining a team today, you will rarely be asked to write a 30-line Todo list from scratch; you *will* be asked to scope a feature across an existing codebase, guide an agent safely through it, catch subtle bugs or security regressions in its diff, and take over manually when the agent loops on an unfamiliar error.

Here is the catch: an agent is only as reliable as the engineering environment around it. Give an agent vague instructions, no linter, and no tests, and it will happily generate plausible-looking code that silently breaks your app. Give it clear specifications, a sandbox, strict TypeScript + ESLint rules, and fast automated tests, and it becomes a genuinely useful teammate.

---

## Ground Rules: Yes, AI Is Allowed Here

In earlier parts of the course—as noted in Part 1d's *Utilization of Large language models*—relying on AI to solve exercises for you defeats the purpose of learning syntax and architecture. **In Part 15, using AI coding agents is explicitly encouraged**—they are the subject we are studying.

Still, the *Web Programmer's Oath* from Part 1d still holds, and two non-negotiable rules apply to every exercise you submit:

1. **You own every line you commit.** "The agent wrote it" is never an acceptable explanation for broken tests, `as any` type bypasses, leaked `.env` files, or code you cannot explain line-by-line in a code review or job interview.
2. **Verify deterministically.** Every exercise requires objective proof—passing tests, clean `tsc --noEmit` and `eslint` output, working CI pipelines, or reproducible eval scripts—not just an agent claiming *"All done!"*.

---

## Models Are Interchangeable: Pick Any Provider (and Swap Anytime)

One of the biggest misconceptions when starting with coding agents is thinking you have to pick a single model or vendor and marry it for the rest of your project. **You don't.**

In Part 15, **any model and any agent harness can be used, and you can swap them interchangeably at any point during the part**—even between two exercises, or between planning and implementation inside the same repository.

Why does that work? Because the engineering artifacts we build in this part are **provider-agnostic**:

- **The wire protocol is standardized:** Most cloud providers and local runners (including Ollama) expose an **OpenAI-compatible `/v1/chat/completions` API**, so the TypeScript agent harness you build in Chapter 2 can switch from a local model to a cloud model by changing three environment variables (`BASE_URL`, `API_KEY`, `MODEL`).
- **Your repo context is portable:** `AGENTS.md`, `.agents/skills/`, OpenSpec specifications, ESLint rules, and your test suite live in Git—not locked inside one vendor's chat history.
- **Your tool interfaces are standardized:** MCP servers and `--json` CLIs (Chapter 4) work with Cline, GitHub Copilot, Claude Code, Codex CLI, Gemini/Antigravity CLI, or any other harness.

In fact, **model routing**—picking the right model for the task—is a core industry skill:

- Use a **strong reasoning model** when exploring a messy codebase, drafting a multi-file spec, or auditing a complex diff.
- Use a **fast or free-tier model** for bounded, well-tested tasks (adding a query filter, writing unit tests, renaming a symbol).
- Use a **local model** when you are offline, out of cloud quota, or working on code you do not want leaving your machine.

### Free and Student Tiers to Get Started

You do **not** need a paid subscription to complete Part 15. Every major provider offers a free tier, student access, or open-weight local path you can combine freely:

| Provider / Path | How to Get Started for Free | Good Fit For | Notes & Limits |
| :--- | :--- | :--- | :--- |
| **GitHub (Students)** | [**GitHub Student Developer Pack**](https://education.github.com/pack) includes **GitHub Copilot Student** natively in VS Code (as noted in Part 1d). | Day-to-day editor agent workflows, PR reviews, multi-file edits. | Verified university/school email required; student tier routes through automatic model selection with monthly usage caps. |
| **Google (Gemini)** | [**Google AI Studio**](https://aistudio.google.com/) offers free-tier Gemini API keys (including an OpenAI-compatible endpoint) with large context windows; Google also offers individual CLI tools (such as **Antigravity CLI**) and periodic student developer credit programs. | Running our Chapter 2 TypeScript agent script against a large context window, long-file analysis, and general coding tasks. | Free AI Studio keys have per-minute/per-day rate limits and may log prompts for product improvement unless on a paid tier—never paste real secrets. |
| **OpenAI (GPT / Codex)** | Free ChatGPT tier for quick reasoning/planning, open-source [**Codex CLI**](https://github.com/openai/codex) (bring your own API key or account), plus student API credit grants via GitHub Student Developer Pack partners and hackathon/education programs. | Spec writing, complex TypeScript/backend debugging, and testing standard `/v1/chat/completions` tooling. | API usage beyond promotional/student credits is pay-as-you-go; set a hard monthly spending limit in your dashboard if you add a card. |
| **Anthropic (Claude)** | Free tier on [claude.ai](https://claude.ai/) for planning and code review, [**Claude Code**](https://docs.anthropic.com/en/docs/claude-code) (with an API key or Pro/Max plan), plus student/builder API credits occasionally available through university/education partner programs or aggregators like OpenRouter. | Deep brownfield codebase navigation, complex multi-file refactors, and OpenSpec planning. | Anthropic does not currently offer a permanent free CLI tier; pair free web/review usage with another provider or local Ollama for heavy iteration loops. |
| **Local / "Tinfoil Hat" Path (Ollama + Ministral 3)** | Install [**Ollama**](https://ollama.com/) and pull **`ministral-3:8b`** (or `3b` on 8 GB laptops), paired with the open-source **Cline** extension in VS Code. | **100% privacy**, zero accounts, zero API keys, zero rate limits, works on an airplane. | Slower on CPU-only laptops and has a lower capability ceiling than frontier cloud models—which makes it *fantastic* for learning why small tasks, good specs, and strict verification matter! |

> **NB (Privacy & Security Reminder):** Whenever you use a free cloud tier, check the provider's data-retention policy. Never paste production credentials, private SSH keys, or proprietary company code into a free-tier prompt. If you want guaranteed zero data egress—no cloud accounts, no telemetry, no third-party servers—the **local Ollama + Ministral 3** setup is a first-class path supported across every single exercise in Part 15.

If you want to go the local route right away (or keep it ready as a private fallback when cloud rate limits hit), our full step-by-step setup guide is here:

- [Testing Material: Local Model Setup (Ollama + Ministral 3 + Cline)](../testing-material/README.md)

---

## Your First Five Minutes: Checking the Toolchain

Before we touch any AI models, let's make sure the deterministic tools on your machine are ready. We will use **Node.js v26 LTS** (v24+ also works for native TypeScript execution), **TypeScript**, **ESLint**, **Git**, **VS Code**, and **Docker** (Docker will sandbox our agent in Chapter 3).

Open a terminal and check your versions:

```bash
$ node --version
v26.x.x
$ npm --version
11.x.x
$ git --version
git version 2.x.x
$ docker --version
Docker version 27.x.x
```

Let's also run a quick sanity check to confirm Docker can actually start a container on your machine (not just print its version):

```bash
$ docker run --rm hello-world
```

If you see `Hello from Docker!`, your container runtime is ready.

> **NB:** If `docker run` fails with `permission denied while trying to connect to the Docker daemon socket` on Linux, remember to add your user to the `docker` group (`sudo usermod -aG docker $USER`) and log out and back in, or start Docker Desktop on macOS/Windows.

### Native TypeScript Type-Stripping in Modern Node.js

Modern Node.js (`v24+` / `v26 LTS`) runs `.ts` files directly by stripping type annotations at load time—no `ts-node` or build step required during development. However, Node's type-stripping **does not type-check your code**; it simply erases types and runs the JavaScript. That means we still rely on `tsc --noEmit` (and ESLint) for deterministic verification.

Here is the baseline `tsconfig.json` we will use across Part 15:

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

Notice `"erasableSyntaxOnly": true`: it tells `tsc` to flag TypeScript features that generate runtime code (such as `enum`, `namespace`, or constructor parameter properties) before Node's type-stripper rejects them at runtime.

---

### Exercise 15.1: Repository, Toolchain, and Model Endpoint Setup

Let's set up the GitHub repository you will use for all Part 15 exercises and verify both your local toolchain and at least one model provider.

1. Create a new GitHub repository (for example, `fullstack-open-part15`) and clone it locally.
2. Inside `exercise15_1/`, initialize a TypeScript Node.js project (`package.json` with `"type": "module"`, `tsconfig.json` above, and `src/check-env.ts`).
3. Write `src/check-env.ts` so that it:
   - Prints your Node.js version (`process.version`) and platform (`process.platform`).
   - Sends a lightweight health/models check to **at least one** LLM endpoint configured via environment variables (`LLM_BASE_URL` and optional `LLM_API_KEY`—for example, `http://localhost:11434/v1/models` for local Ollama, or a cloud provider's models endpoint) and prints whether the endpoint is reachable without hardcoding any API key in source control.
4. Add a `typecheck` script (`tsc --noEmit`) to `exercise15_1/package.json` and verify that both `node src/check-env.ts` and `npm run typecheck` exit with code `0`.
5. Add a root `README.md` documenting your OS, Node.js version, Docker status, and which model/provider setup(s) you plan to use first (remembering you can swap later), plus a `.gitignore` that ignores `node_modules/` and `.env`. Commit and push to GitHub.

---

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)
