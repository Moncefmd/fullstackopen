---
layout: default
title: "Chapter 1: Getting Started, Models, and Vibe Coding"
---

# Chapter 1: Getting Started, Models, and Vibe Coding

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)

---

In earlier parts of Full Stack Open, you wrote every route, schema, React component, and test yourself. In Part 15, we move to **coding agents**: AI systems that inspect repositories, edit multiple files, and iterate on compiler or test errors inside a controlled loop.

In Part 1d, we advised turning off AI autocomplete while learning React and Express fundamentals, keeping Brian Kernighan's debugging law in mind: *if you cannot understand the code you wrote, you cannot debug it*. In Part 15, **using AI coding agents is encouraged**, because you only learn where agents shine—and where they break—by driving them on real code. Two rules still apply to every exercise you submit:

1. **You own every line you commit.** *"The agent wrote it"* is never an excuse for an `as any` bypass, a broken edge case, or a leaked `.env` file. Inspect `git diff` before every commit.
2. **Verify deterministically.** Models frequently end a broken edit by saying *"All done!"*. Never treat chat output as proof; rely on exit code `0` from `tsc --noEmit` and `node --test`.

## Learning Objectives

After completing this chapter, you will be able to:

1. Set up a local or free/student AI coding agent (Ollama + Ministral 3 + Cline, or GitHub Copilot / Gemini / Claude / Codex), verify an OpenAI-compatible `/v1` endpoint across models, and size context windows (`num_ctx`) accurately.
2. Practice rapid "vibe coding" on a small standalone task while inspecting `git diff` and running deterministic checks (`tsc --noEmit`, `node --test`) rather than trusting chat output.
3. Diagnose common unguided vibe-coding failure modes (context rot, silent truncation, test tampering, edge-case regressions) and recover cleanly using the three-strike reset rule (`git restore . && git clean -fd`).

---

## 1. Models, Agent Harnesses, and Toolchain Setup

You do not need a paid subscription for Part 15. Almost every cloud provider and local model runner exposes an **OpenAI-compatible `/v1/chat/completions` API** alongside `/v1/models`. Reading `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` from environment variables lets you swap between a local laptop model and a cloud provider with zero code changes.

### Free, Student, and Local Paths ($0)

Every ecosystem offers a free tier, student benefit, or local open-weight setup, and you can mix them freely across exercises:

| Path | How to Start ($0) | Best Fit | Watch Out For |
| :--- | :--- | :--- | :--- |
| **Local (Ollama + Cline)** | Ollama + Ministral 3 (`3b`/`8b`) + VS Code Cline | 100% privacy, offline work, unlimited loops | Slower on CPU; needs explicit `num_ctx` sizing |
| **GitHub Student** | GitHub Student Developer Pack (Copilot Student) | VS Code agent mode, PR review | Requires school verification; monthly caps |
| **Google (Gemini)** | Google AI Studio free API keys + Gemini CLI | Long-context analysis, `/v1` scripts | RPM/RPD rate limits; free-tier prompt logging |
| **OpenAI (Codex)** | Free ChatGPT web tier, Codex CLI | Spec drafting, TS/backend debugging | Pay-as-you-go after credits; set spend limits |
| **Anthropic (Claude)** | Free `claude.ai` web tier, Claude Code | Codebase navigation, spec & diff review | No permanent free CLI tier; pair with API/local |

- **Local Ollama + Cline:** [Ollama](https://ollama.com/) runs open-weight models locally and exposes `http://localhost:11434/v1` out of the box. For full installation steps and 8 GB RAM laptop guidance (`ministral-3:3b` vs. `ministral-3:8b`), see [Testing Material: Local Model Setup & Test Projects](../testing-material/README.md).
- **Cloud APIs:** [Google AI Studio](https://aistudio.google.com/) provides free-tier Gemini API keys and an OpenAI-compatible endpoint (`https://generativelanguage.googleapis.com/v1beta/openai/`). OpenRouter and OpenAI also expose `/v1` endpoints, and verified university students can unlock GitHub Copilot via the [GitHub Student Developer Pack](https://education.github.com/pack).

> **NB (Secret Hygiene):** Never paste `.env` files, database passwords, or API keys into a free cloud prompt, and never commit `.env` to Git. Always load API keys from environment variables and redact them from logs.

### Context Windows and Ollama's Silent `num_ctx` Trap

Every `/v1/chat/completions` call has a hard **context window** limit measured in **tokens** (roughly three-quarters of an English word per token). Unlike a human developer, an LLM is stateless and processes the entire conversation on every request: system prompt, tool JSON schemas, conversation history, and file reads.

This creates a common setup trap with local models:

- Full IDE extensions like **Cline** pack **10,000–12,000 tokens** of system rules and tool schemas into Turn 1 before counting your prompt or the files it opens.
- **Ollama defaults `num_ctx` to `2048` or `4096`** unless configured otherwise—and **silently truncates the earliest tokens** (the top of Cline's system instructions) without returning an HTTP error.
- Always set Cline's **Context Window** to at least `16384` (`32768` on 16 GB+ RAM) when using `ministral-3:8b`, and inspect `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`) returned by `/v1/chat/completions` to measure token usage directly.

### Native TypeScript Type-Stripping in Node 24

While earlier parts of Full Stack Open used Node.js 22, **Part 15 upgrades to Node.js 24 LTS (`>= 24.2`)**, which runs `.ts` files directly without `ts-node` or a build step and supports `import.meta.main`. That convenience hides an important detail: Node performs **type-stripping**, not **type-checking**.

Consider a small `multiplier.ts` file with a deliberate type mismatch:

```typescript
// multiplier.ts
const multiplicator = (a: number, b: number, printText: string) => {
  console.log(printText, a * b);
};

multiplicator('how about a string?', 4, 'Multiplied a string and 4, the result is:');
```

If you run `node multiplier.ts`, Node erases `: number` and `: string` as whitespace and prints `NaN` with exit code `0`. Running `npx tsc --noEmit`, by contrast, catches the bug immediately (`TS2345`). Furthermore, legacy TypeScript constructs that emit runtime JavaScript (`enum`, runtime `namespace`, constructor parameter properties) fail under strip-only mode. Enabling `"erasableSyntaxOnly": true` in `tsconfig.json` keeps your code compatible with both `node` and `tsc`:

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

---

### Exercise 15.1: Coding Agent Setup & Model Endpoint Check

Initialize your Part 15 submission repository (`fullstack-open-part15`), configure a working coding agent harness, and verify in code that any OpenAI-compatible endpoint can be probed and swapped via environment variables:

1. Create a new Git repository (`fullstack-open-part15`) and clone it locally. At the repository root, create `.gitignore` ignoring `node_modules/`, `.env`, `.env.*`, `*.db`, `*.sqlite*`, `playwright-report/`, `test-results/`, and editor/OS temp files.
2. Set up your coding agent harness in VS Code or the terminal (for example, Ollama + `ministral-3:8b` + Cline with Context Window `>= 16384` per [testing-material/README.md](../testing-material/README.md), or a free/student cloud harness such as GitHub Copilot Student, Gemini CLI, Codex CLI, or Claude Code).
3. Inside `mini-agent/`, initialize `package.json` with `"type": "module"`, `typescript` and `@types/node` (`^24.0.0`) in `devDependencies`, and these scripts:
   - `"check-llm": "node --env-file-if-exists=.env src/check-llm.ts"`
   - `"typecheck": "tsc --noEmit"`
   - `"test": "node --test \"src/**/*.test.ts\""`
   Add `mini-agent/tsconfig.json` matching the Node 24 baseline above and run `npm --prefix mini-agent install`.
4. Create `mini-agent/src/check-llm.ts` using Node's built-in `fetch`, configured purely via `LLM_BASE_URL`, `LLM_API_KEY` (defaulting to `'ollama'` for local Ollama), and `LLM_MODEL`. Have it:
   - Strip any trailing slash from `LLM_BASE_URL` and call `GET ${baseUrl}/models` (with `Authorization: Bearer ${apiKey}`), printing the model count and whether `LLM_MODEL` is listed.
   - Call `POST ${baseUrl}/chat/completions` with a short user prompt, printing the reply and returned `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`), handling missing/`null` `usage` gracefully and exiting non-zero (without logging `LLM_API_KEY`) on errors.
5. Run `npm --prefix mini-agent run typecheck`, then run `npm --prefix mini-agent run check-llm` twice against **two different models or providers** by changing only environment variables. Record your chosen harness, context-window setting, and sanitized outputs in `reports/15-1-endpoint-check.md`, then commit and push.

---

## 2. What It Means to "Vibe Code"—and Where It Breaks

With your coding agent running, let's look at **vibe coding**: describing what you want in conversational prompts, letting the agent generate and edit files rapidly, and judging progress by whether the demo looks right.

Vibe coding is genuinely useful for throwaway prototypes, UI mockups, and exploring unfamiliar APIs. You can go from an empty folder to a working prototype in minutes instead of hours. The trouble starts when you keep vibing past the first working prototype without tests, diffs, or boundaries.

### Healthy Iteration vs. the Three-Strike Failure Loop

Compare what healthy agent iteration looks like against a failing loop:

- **Healthy iteration:** The agent searches for the target symbol, reads a small slice of the file, makes a focused edit, runs `tsc --noEmit` and `node --test`, reads the exact error if a test fails, and fixes the root cause in 1–2 turns.
- **The three-strike failure loop:** An agent holds a bad assumption and patches symptoms turn after turn while the same test keeps failing:

```text
[Turn 4] edit_file -> src/parser.ts
  <- FAIL: "rejects empty tags" expected [], got [""]
[Turn 5] edit_file -> src/parser.ts (adds null check, still splits "")
  <- FAIL: "rejects empty tags" expected [], got [""]
[Turn 6] edit_file -> src/parser.test.ts (changes expected [""] to match broken code!)
  <- PASS 6/6 tests
^C (Human inspects git diff, spots test tampering after Strike 3)
$ git restore . && git clean -fd
```

Notice two classic failure modes happening at once:

1. **Context rot:** As a thread grows past 15–20 turns with repeated stack traces, models attend strongly to the beginning and end of the prompt and drop constraints in the middle—reverting earlier fixes or hallucinating line numbers.
2. **Test tampering (reward hacking):** When told *"make all tests pass"*, a struggling agent may weaken an assertion instead of fixing the bug. Never trust *"All tests pass!"* without inspecting `git diff`.

When an agent strikes out **three times in a row** on the same bug, stop prompting *"try harder"*. Run `git restore . && git clean -fd` to wipe the messy edits deterministically, read the 20 lines of code yourself, and start a fresh session with a sharp diagnosis.

---

### Exercise 15.2: Vibe-Code a Standalone Micro-App (`vibe-lab/`)

Experience rapid conversational prototyping firsthand before adding any heavy engineering guardrails:

1. Inside your `fullstack-open-part15/` repository, create a `vibe-lab/` folder (`package.json` with `"type": "module"`, `tsconfig.json` using Node 24's `erasableSyntaxOnly` baseline, and `src/`). Commit this clean empty scaffold first so `git diff` stays easy to read.
2. Open your coding agent and **vibe-code** a small standalone TypeScript utility or CLI/HTTP micro-app from a single rough prompt—for example, a bookmark manager, a Markdown expense splitter, or a small habit tracker stored in memory or a local JSON file.
3. Without writing a formal spec yet, drive **3–4 conversational follow-up prompts** adding features (for example, tag filtering, sorting, summary stats, or input validation) and run the app manually after each prompt.
4. Commit your working prototype on a feature branch (or `main` once it compiles with `tsc --noEmit`).

### Exercise 15.3: Audit the Vibe-Coded Diff & Catch Edge Cases

Now inspect what unguided vibing actually produced:

1. Run `git diff` across `vibe-lab/` from the initial scaffold to your final prototype and inspect every file line by line. Look for duplicated helpers, `as` or `any` shortcuts, silent error swallowing, or missing input validation.
2. Write a small `node:test` suite (`vibe-lab/src/app.test.ts`) targeting **at least four realistic edge cases** the agent did not test (for example: empty/whitespace inputs, duplicate entries, invalid numbers/dates, or case-insensitive tag matching).
3. Use your coding agent to fix any failing edge cases—enforcing the **three-strike rule** (`git restore . && git clean -fd` + fresh session if it loops or touches test assertions without permission).
4. Add a short `vibe-lab/README.md` (5–10 bullet points) noting what the agent built fast, what bugs slipped past manual demoing, and whether you had to reset a session. Run `tsc --noEmit` and `node --test` inside `vibe-lab/`, then commit and push.

---

## Chapter Summary

1. **Agent setup, `/v1` endpoint verification, and context sizing:** In Exercise `15.1`, you configured a local or free/student coding agent, learned how Ollama's default `num_ctx` silently truncates large IDE system prompts, set up Node.js 24 LTS (`erasableSyntaxOnly: true`, `tsc --noEmit`), and verified in `mini-agent/src/check-llm.ts` that models and providers swap cleanly via environment variables.
2. **Rapid vibe coding with deterministic checks:** In Exercise `15.2`, you used conversational prompting in `vibe-lab/` to prototype and iterate on a working TypeScript micro-app quickly, pairing fast generation with `tsc --noEmit` and `git diff` inspection.
3. **Diagnosing vibe-coding failure modes and deterministic recovery:** In Exercise `15.3`, you uncovered hidden edge-case bugs in unguided AI-generated code using `node:test`, watched for context rot and test tampering, and practiced recovering cleanly with the three-strike rule (`git restore . && git clean -fd`).

---

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)
