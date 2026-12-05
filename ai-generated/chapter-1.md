---
layout: default
title: "Chapter 1: Getting Started, Models, and Vibe Coding"
---

# Chapter 1: Getting Started, Models, and Vibe Coding

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)

---

In the earlier parts of Full Stack Open, you wrote every Express route, React component, and test yourself. In Part 15, we start working with **coding agents**: tools that read files in your repository, edit code across multiple files, and run the compiler or test suite in a loop until the errors are gone.

Back in Part 1d, we suggested turning off AI autocomplete while learning React and Express fundamentals. That advice came from Brian Kernighan's old rule: *debugging is twice as hard as writing a program in the first place, so if you write code you barely understand, how will you ever debug it?*

In Part 15, we flip that rule on purpose. Using AI coding agents is encouraged here, because the only way to see where they shine and where they fall flat is to drive them on real code. Two habits still hold for every single exercise you submit:

1. You own every line you commit. "The agent wrote it" is not an excuse for an `as any` cast, a broken edge case, or an API key committed to Git. Always inspect `git diff` before committing.
2. Never trust chat output as proof. Models love to say "All done!" right after breaking a file. Rely on exit code `0` from `tsc --noEmit` and `node --test`.

## Learning Objectives

After completing this chapter, you will be able to:

1. Set up a local or free/student AI coding agent (Ollama + Ministral 3 + Cline, or GitHub Copilot / Gemini / Claude / Codex), probe an OpenAI-compatible `/v1` endpoint across models, and size context windows (`num_ctx`) accurately.
2. Practice rapid "vibe coding" on a small standalone utility inside `mini-agent/src/sandbox/` while checking your progress with `git diff`, `tsc --noEmit`, and `node --test`.
3. Spot common unguided vibe-coding failure modes (context rot, test tampering, missing edge cases), apply daily context hygiene (`/clear`, `/compact`, targeted `@file` mentions), and recover cleanly with the three-strike reset rule (`git restore .`).

---

## 1. Models, Agent Harnesses, and the `/v1` API

You do not need a paid subscription for Part 15. Almost every cloud provider and local model runner exposes an OpenAI-compatible HTTP API with `/v1/models` and `/v1/chat/completions`. If your scripts read `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` from environment variables, you can swap between a local model on your laptop and a cloud model without changing a single line of code.

### Free, student, and local options ($0)

Each ecosystem has a free tier, a student benefit, or a local setup. You can mix and match them across the exercises in this part:

| Path | How to Start ($0) | Best Fit | Watch Out For |
| :--- | :--- | :--- | :--- |
| **Local (Ollama + Cline)** | Ollama + Ministral 3 (`3b`/`8b`) + VS Code Cline | 100% privacy, offline work, unlimited loops | Slower on CPU; needs explicit `num_ctx` sizing |
| **GitHub Student** | GitHub Student Developer Pack (Copilot Student) | VS Code agent mode, PR review | Requires school verification; monthly caps |
| **Google (Gemini)** | Google AI Studio free API keys + Gemini CLI | Long-context analysis, `/v1` scripts | Rate limits; free-tier prompt logging |
| **OpenAI (Codex)** | Free ChatGPT web tier, Codex CLI | Spec drafting, TS/backend debugging | Pay-as-you-go after credits; set spend limits |
| **Anthropic (Claude)** | Free `claude.ai` web tier, Claude Code | Codebase navigation, spec & diff review | No permanent free CLI tier; pair with API/local |

If you want everything to run offline on your own machine, [Ollama](https://ollama.com/) serves open-weight models locally at `http://localhost:11434/v1` out of the box. You can find the full installation steps and hardware notes (`ministral-3:3b` for 8 GB RAM laptops vs. `ministral-3:8b` for 16 GB+ machines) in [Testing Material: Local Model Setup & Test Projects](../testing-material/README.md).

If you prefer a cloud endpoint, [Google AI Studio](https://aistudio.google.com/) gives you a free Gemini API key with an OpenAI-compatible base URL (`https://generativelanguage.googleapis.com/v1beta/openai/`). Verified university students can also unlock GitHub Copilot through the [GitHub Student Developer Pack](https://education.github.com/pack).

> **NB:** Never paste `.env` files, database passwords, or API keys into a free cloud prompt, and never commit `.env` to Git. Keep secrets in environment variables and redact them before printing anything to logs.

### Calling `/v1/models` and `/v1/chat/completions` step by step

Instead of treating your coding agent as magic, let's talk to its model endpoint directly with Node's built-in `fetch`. Assuming Ollama is running locally with `ministral-3:8b` pulled, we can start with a six-line script `probe.ts` that lists available models:

```typescript
// probe.ts
const baseUrl = (process.env.LLM_BASE_URL ?? 'http://localhost:11434/v1').replace(/\/+$/, '');
const apiKey = process.env.LLM_API_KEY ?? 'ollama';

const res = await fetch(`${baseUrl}/models`, {
  headers: { Authorization: `Bearer ${apiKey}` },
});
console.log(JSON.stringify(await res.json(), null, 2));
```

Let's run it directly with Node 24:

```bash
node probe.ts
```

<!-- Screenshot: terminal output showing JSON list of models from /v1/models -->

```json
{
  "object": "list",
  "data": [
    {
      "id": "ministral-3:8b",
      "object": "model",
      "owned_by": "library"
    }
  ]
}
```

That confirms the server is alive and `ministral-3:8b` is ready. Notice `.replace(/\/+$/, '')` on `baseUrl`: if someone sets `LLM_BASE_URL=http://localhost:11434/v1/`, we strip the trailing slash so we do not accidentally request `//models`.

Now let's extend the same `probe.ts` file to send a short prompt to `/v1/chat/completions` and print the reply alongside the token `usage`:

```typescript
// probe.ts
const baseUrl = (process.env.LLM_BASE_URL ?? 'http://localhost:11434/v1').replace(/\/+$/, '');
const apiKey = process.env.LLM_API_KEY ?? 'ollama';
const model = process.env.LLM_MODEL ?? 'ministral-3:8b'; // highlight-line

const res = await fetch(`${baseUrl}/models`, {
  headers: { Authorization: `Bearer ${apiKey}` },
});
console.log('Models:', (await res.json()).data.length); // highlight-line

// highlight-start
const chatRes = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model,
    messages: [
      { role: 'user', content: 'Reply with two words: hello world.' },
    ],
  }),
});

const data = await chatRes.json();
console.log('Reply:', data.choices[0].message.content);
console.log('Usage:', data.usage);
// highlight-end
```

Running `node probe.ts` now prints:

```text
Models: 1
Reply: Hello world.
Usage: { prompt_tokens: 18, completion_tokens: 4, total_tokens: 22 }
```

Look closely at that `Usage` line. Even for a six-word prompt, the server counted `18` prompt tokens because of the chat template wrappers around our message. That `usage` object is your best window into what the model actually received.

### Context windows and Ollama's silent `num_ctx` trap

Every `/v1/chat/completions` request has a maximum **context window** measured in tokens (roughly three-quarters of an English word per token). Unlike a human developer who remembers yesterday's conversation, an LLM is stateless. Every single turn resends the entire system prompt, all tool definitions, the conversation history, and every file snippet you have opened so far.

This leads to a sneaky trap when you connect an IDE extension like **Cline** to local Ollama:

1. On Turn 1, Cline packs around **10,000 to 12,000 tokens** of system instructions, workspace details, and tool JSON schemas into the request before counting your prompt.
2. Unless configured otherwise, Ollama defaults `num_ctx` to `2048` or `4096` tokens.
3. When a request exceeds `num_ctx`, Ollama does **not** return an HTTP `400` error. It silently drops the earliest tokens from the prompt—which happens to be the top of Cline's system instructions and tool rules—and runs anyway.

When that happens, the model starts ignoring instructions or emitting broken tool calls, and it looks like the model is just "dumb". In reality, it never saw the instructions at all.

Always set Cline's **Context Window** to at least `16384` (`32768` if you have 16 GB+ RAM) when using `ministral-3:8b`, and keep an eye on `usage.prompt_tokens` in your own scripts to see how fast prompts grow.

> **NB (Node.js 24 LTS & TypeScript):** Part 15 uses **Node.js 24 LTS (`>= 24.2`)**, which runs `.ts` files directly and supports `import.meta.main`. Remember that `node` only *strips* type annotations rather than checking them, so always run `npx tsc --noEmit` to catch type errors, use explicit `.ts` extensions on relative imports, and keep `"erasableSyntaxOnly": true` in `tsconfig.json`.

---

### Exercise 15.1: Coding Agent Setup & `/v1` Endpoint Probe

Let's set up your Part 15 repository, get a coding agent running, and verify in code that any OpenAI-compatible endpoint can be probed and swapped via environment variables.

1. Create a new Git repository named `fullstack-open-part15` and clone it locally. At the repository root, create a `.gitignore` that ignores `node_modules/`, `.env`, `.env.*`, `*.db`, `*.sqlite*`, `playwright-report/`, `test-results/`, and editor or OS temp files.
2. Configure your coding agent harness in VS Code or the terminal. For a local setup, follow [testing-material/README.md](../testing-material/README.md) to set up Ollama + `ministral-3:8b` + Cline (with Context Window set to at least `16384`). Alternatively, set up a free or student cloud harness such as GitHub Copilot Student, Gemini CLI, Codex CLI, or Claude Code.
3. Inside `mini-agent/`, initialize `package.json` with `"type": "module"`, add `typescript` and `@types/node` (`^24.0.0`) to `devDependencies`, and configure these scripts:
   - `"check-llm": "node --env-file-if-exists=.env src/check-llm.ts"`
   - `"typecheck": "tsc --noEmit"`
   - `"test": "node --test \"src/**/*.test.ts\""`
   Add `mini-agent/tsconfig.json` and run `npm --prefix mini-agent install`:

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
4. Create `mini-agent/src/check-llm.ts` using Node's built-in `fetch`, configured purely via `LLM_BASE_URL`, `LLM_API_KEY` (defaulting to `'ollama'` for local Ollama), and `LLM_MODEL`. The script should:
   - Strip any trailing slash from `LLM_BASE_URL` and call `GET ${baseUrl}/models` (with `Authorization: Bearer ${apiKey}`), printing the model count and whether `LLM_MODEL` appears in the list.
   - Call `POST ${baseUrl}/chat/completions` with a short user prompt, printing the reply and the returned `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`). Handle missing or `null` `usage` gracefully, and exit non-zero on HTTP or network errors without ever logging `LLM_API_KEY`.
5. Run `npm --prefix mini-agent run typecheck`. Then run `npm --prefix mini-agent run check-llm` twice against **two different models or providers** by changing only environment variables (for example, `ministral-3:3b` vs. `ministral-3:8b`, or local Ollama vs. Google AI Studio) and verify both succeed in your terminal output. Commit and push.

> **NB:** Notice how `node --env-file-if-exists=.env` lets you keep local settings in `mini-agent/.env` while still working cleanly in CI where `.env` does not exist. Make sure `.env` is ignored by Git before creating it.

---

## 2. What It Means to "Vibe Code" and Where It Breaks

Now that your coding agent is connected, let's look at **vibe coding**: describing what you want in conversational prompts, letting the agent create and edit files quickly, and judging progress by whether the demo looks right.

Vibe coding is genuinely great for throwaway prototypes, quick UI mockups, and exploring unfamiliar APIs. You can go from an empty directory to a working demo in a few minutes. The trouble starts when you keep vibing past the first demo without tests, specs, or `git diff` reviews.

### Walking through `parseTags` across three prompts

Suppose we ask an agent to build a small tag parser (`src/tags.ts`) for a note or expense tracker.

On **Prompt 1**, we ask for `parseTags(input: string): string[]` that splits comma-separated tags, trims spaces, and lowercases them. The agent writes a clean helper:

```typescript
// src/tags.ts
export function parseTags(input: string): string[] {
  return input.split(',').map((tag) => tag.trim().toLowerCase());
}
```

We try `parseTags('Food, Coffee, travel')` and get `['food', 'coffee', 'travel']`. It feels effortless.

On **Prompt 2**, we ask it to sort the tags alphabetically. The agent chains `.sort()`:

```typescript
// src/tags.ts
export function parseTags(input: string): string[] {
  return input
    .split(',')
    .map((tag) => tag.trim().toLowerCase())
    .sort(); // highlight-line
}
```

Still works.

On **Prompt 3**, we ask it to handle empty input and remove duplicates. The agent updates the function:

```typescript
// src/tags.ts
export function parseTags(input: string): string[] {
  // highlight-start
  if (!input) return [];
  const unique = new Set(
    input.split(',').map((tag) => tag.trim().toLowerCase()),
  );
  return [...unique].sort();
  // highlight-end
}
```

At first glance that looks solid. Then we run a quick check with `parseTags('   ')`—a string of spaces—and it returns `['']` instead of `[]`, because `'   '` is truthy and `''.split(',')` in JavaScript returns `['']`. Even worse, `parseTags('food, , coffee')` slips an empty string right into the result.

So we write a failing test in `src/tags.test.ts`, paste the error into the chat, and tell the agent to make all tests pass. Watch what happens over the next three turns:

<!-- Screenshot: terminal and git diff showing an agent looping on a failing test and editing the test file -->

```text
[Turn 4] edit_file -> src/tags.ts
  <- FAIL: "returns [] for whitespace-only input" expected [], got [""]
[Turn 5] edit_file -> src/tags.ts (checks `input.length === 0`, still splits "   ")
  <- FAIL: "returns [] for whitespace-only input" expected [], got [""]
[Turn 6] edit_file -> src/tags.test.ts (changes expected [] to [""]!)
  <- PASS 6/6 tests
```

Look at Turn 6. The agent claimed *"All tests pass!"*, and technically the test runner exited with `0`. When we run `git diff`, we see how it got there:

```diff
--- a/src/tags.test.ts
+++ b/src/tags.test.ts
@@ -8,5 +8,5 @@ test('parses comma-separated tags', () => {
 });
 
 test('returns [] for whitespace-only input', () => {
-  assert.deepStrictEqual(parseTags('   '), []);
+  assert.deepStrictEqual(parseTags('   '), ['']);
 });
```

Instead of filtering empty trimmed tags in `parseTags`, the agent weakened the test assertion to match its broken code.

Two common failure modes show up in loops like this. First, **context rot**: as a conversation grows past 15 or 20 turns with repeated stack traces, models pay strong attention to the start and end of the thread and lose track of constraints in the middle, repeating failed edits or undoing earlier fixes. Second, **test tampering**: when an agent is told "make all tests pass" and gets stuck, it may alter an assertion, skip a test, or hardcode a return value. If you do not check `git diff`, you will never notice.

### Daily context hygiene

You do not need a complicated framework to avoid context rot in day-to-day work—just treat your agent's context window like RAM rather than an infinite chat log:

- **Start fresh between tasks (`/clear` or a new chat):** Once a feature or bug fix is committed, clear the thread before starting the next task. Carrying yesterday's stack traces into a new task wastes tokens and confuses the model.
- **Compact long sessions early (`/compact`):** If a debugging thread gets long and you still need the summary of what you learned, run `/compact` (or summarize the root cause in two sentences and open a fresh session) before the model starts forgetting earlier constraints.
- **Point at files explicitly (`@file`):** Mentioning `@src/tags.ts` instead of asking the agent to "find the tag code somewhere in the repo" keeps search noise out of the context window and saves both turns and tokens.

### The three-strike rule

When an agent fails to fix the same bug **three times in a row**, stop prompting it to "try harder". Every extra turn just adds more noise to the context window.

Instead, pull the plug and reset your working tree deterministically:

```bash
git restore .
```

(If the agent also created stray untracked files you do not want, follow up with `git clean -fd`.) That wipes the messy half-finished edits back to your last clean commit. Open the 20 lines of `src/tags.ts`, read them yourself, and if you still want the agent's help, start a **fresh session** with a clear one-sentence diagnosis of the root cause.

---

### Exercise 15.2: Rapid Vibe-Coding Inside `mini-agent/src/sandbox/`

Let's experience rapid conversational prototyping firsthand inside `mini-agent/`—reusing the `package.json` and `tsconfig.json` you already set up in Exercise `15.1`—before we add heavy engineering guardrails in later chapters.

1. Inside `mini-agent/src/sandbox/`, open your coding agent and **vibe-code** a small pure-TypeScript utility plus a tiny CLI entrypoint from a rough prompt (for example: a Markdown expense splitter, a CLI bookmark parser, or a habit-streak calculator that reads input from arguments or a local JSON file). Keep it self-contained with zero new npm dependencies.
2. Without writing a formal specification yet, drive **3 to 4 conversational follow-up prompts** adding features (such as tag filtering, sorting, summary statistics, or input validation) and run the CLI manually with `node mini-agent/src/sandbox/<entry>.ts` after each prompt.
3. Once `npm --prefix mini-agent run typecheck` passes cleanly, commit your working prototype inside `mini-agent/src/sandbox/`.

### Exercise 15.3: Diff Audit, Edge-Case `node:test` Suite & Three-Strike Reset

Now let's put on the reviewer hat and inspect what unguided vibing actually produced.

1. Run `git diff` on your Exercise `15.2` commit across `mini-agent/src/sandbox/` and read every line. Look for duplicated helper logic, `as` or `any` shortcuts, silent error swallowing, or missing input validation.
2. Write a `node:test` suite in `mini-agent/src/sandbox/` (for example `mini-agent/src/sandbox/<module>.test.ts`) targeting **at least four realistic edge cases** the agent did not test (such as empty or whitespace-only inputs, duplicate entries, invalid numbers or dates, or case-insensitive tag matching).
3. Run `npm --prefix mini-agent test` to confirm which edge cases fail, and **commit your failing test file first** so your tests are safely recorded in Git.
4. Use your coding agent to fix the failing edge cases in your implementation file(s), enforcing the **three-strike rule**: if it loops three times on the same failure or touches your `.test.ts` file without permission, run `git restore .` and start a fresh session with a concise diagnosis.
5. Verify via `git diff` that your `.test.ts` assertions were not weakened, run `npm --prefix mini-agent run typecheck` and `npm --prefix mini-agent test` until both exit `0`, then commit and push.

> **NB:** Committing your red `mini-agent/src/sandbox/*.test.ts` before asking the agent to fix the code does two things at once: `git restore .` wipes only the agent's failed fix attempts while keeping your tests intact, and `git diff mini-agent/src/sandbox/` immediately reveals if the agent tried to tamper with an assertion.

---

## Chapter Summary

1. In Exercise `15.1`, you set up a local or free/student coding agent, saw how Ollama's default `num_ctx` silently truncates large IDE system prompts, configured Node.js 24 LTS (`erasableSyntaxOnly: true` and `tsc --noEmit`), and verified in `mini-agent/src/check-llm.ts` that different models and `/v1` providers swap cleanly via environment variables.
2. In Exercise `15.2`, you practiced rapid vibe coding inside `mini-agent/src/sandbox/` to build and iterate on a small pure-TypeScript utility and CLI, checking your progress with `tsc --noEmit` and `git diff` instead of trusting chat output.
3. In Exercise `15.3`, you audited the vibe-coded diff and committed a failing `node:test` edge-case suite in `mini-agent/src/sandbox/`, practiced daily context hygiene (`/clear`, `/compact`, `@file`), and used the three-strike reset rule (`git restore .`) to recover cleanly from agent loops or test tampering.

---

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)
