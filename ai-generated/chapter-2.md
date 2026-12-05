---
layout: default
title: "Chapter 2: Coding Agents Under the Hood"
---

# Chapter 2: Coding Agents Under the Hood

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)

---

In Chapter 1, you drove an existing coding agent inside `mini-agent/src/sandbox/` and saw how fast it can prototype—and how quickly long threads or missing tests go off the rails. Up to now, the agent itself has been a black box.

In this chapter, we open that box. Instead of guessing how tools like Cline, Codex, or Claude Code work, we will build a tiny toy agent (`notes-helper-agent.ts`) step by step, break it on purpose to see why naive implementations fail, and then apply those same mechanics in your exercises to finish `mini-agent/` and measure how reliably it fixes a real bug across multiple runs.

## Learning Objectives

After completing this chapter, you will be able to:

1. Explain the stateless LLM message loop, the `/v1/chat/completions` `tool_calls` and `tool_call_id` contract, and how static system prompts preserve prefix caching.
2. Build a minimal TypeScript coding agent with workspace-confined read/search tools, unique-match snippet editing, bounded test execution, and a `maxTurns` budget—and verify it offline with `node:test`.
3. Explain why a single successful agent run (`N = 1`) is misleading for probabilistic models, and build an isolated `os.tmpdir()` evaluation harness that measures pass rate, mean turns, and mean token usage over repeated trials.

---

## 1. Stage 1: A Single-Turn Tool Call (and How Turn 2 Breaks)

If you paste a bug report into a browser chat window, the model can guess at a fix, but it cannot inspect your repository or run `node --test`. A **coding agent** replaces that manual copy-pasting with a **harness**:

```text
User Prompt
   │
   ▼
┌─────────────────────────────────────────────────────┐
│                    Agent Harness                    │
│                                                     │
│  1. Send system + messages + tool schemas to LLM    │
│  2. LLM returns final text OR tool_calls            │
│  3. Harness validates & executes tools locally      │
│  4. Append normalized assistant + tool results      │
│  5. Repeat until final text or maxTurns reached     │
└─────────────────────────────────────────────────────┘
```

Look closely at the boundary in that diagram. The **LLM is completely stateless**: it remembers nothing between HTTP calls unless the harness resends `messages`, and it never touches your disk or memory directly. Your **harness** owns `messages`, executes tools, and enforces safety and token limits.

Let's see this in action with a tiny toy script `notes-helper-agent.ts` that keeps two notes in memory and gives the model **one** read-only tool, `get_note`:

```typescript
// notes-helper-agent.ts
const baseUrl = (process.env.LLM_BASE_URL ?? 'http://localhost:11434/v1').replace(/\/+$/, '');
const apiKey = process.env.LLM_API_KEY ?? 'ollama';
const model = process.env.LLM_MODEL ?? 'ministral-3:8b';

const notes: Record<string, string> = {
  '1': 'Buy oat milk on the way home',
  '2': 'Review PR #42 before 15:00',
};

const tools = [
  {
    type: 'function',
    function: {
      name: 'get_note',
      description: 'Read a note by its numeric string id (for example "1" or "2").',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
  },
];

const messages: Array<Record<string, unknown>> = [
  { role: 'system', content: 'You are a concise notes assistant. Use get_note to look up notes.' },
  { role: 'user', content: 'What does note 2 say?' },
];

const res = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify({ model, messages, tools }),
});

const data = await res.json();
console.log(JSON.stringify(data.choices[0].message, null, 2));
```

Run `node notes-helper-agent.ts`. Because the model does not have note `2` in its context yet, it does not answer with plain text—it replies with `tool_calls`:

```json
{
  "role": "assistant",
  "content": null,
  "tool_calls": [
    {
      "id": "call_01",
      "type": "function",
      "function": {
        "name": "get_note",
        "arguments": "{\"id\":\"2\"}"
      }
    }
  ]
}
```

Notice that `function.arguments` is a JSON-encoded **string**, not a parsed object.

Now suppose we try to execute `get_note` and send Turn 2 back to the model. Here is the naive version almost everyone writes on their first try:

```typescript
const msg = data.choices[0].message;
messages.push(msg); // looks harmless, right?

const call = msg.tool_calls[0];
const args = JSON.parse(call.function.arguments) as { id: string };
messages.push({ role: 'tool', content: notes[args.id] }); // forgot tool_call_id!
```

When we send that second `POST /v1/chat/completions` request, a strict OpenAI-compatible endpoint immediately rejects it:

```text
HTTP 400 Bad Request:
Invalid message at index 3: messages with role 'tool' must have a 'tool_call_id'
matching a preceding assistant 'tool_calls' entry.
```

Two subtle protocol bugs hid in those four lines:

1. **Missing `tool_call_id`:** Every `{ role: 'tool' }` message must echo the exact `call.id` from the assistant's `tool_calls` array so the provider can pair each result with the call that requested it.
2. **Pushing the raw provider `msg` object:** Writing `messages.push(msg)` directly works on Ollama, then fails with HTTP `400` on stricter layers (such as Gemini or OpenRouter) when the provider attaches extra response fields like `refusal` or `annotations`, or omits `content` when `tool_calls` is present.

Let's fix both lines in `notes-helper-agent.ts` before sending Turn 2:

```typescript
const msg = data.choices[0].message;
// highlight-start
messages.push({
  role: 'assistant',
  content: msg.content ?? null,
  ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}),
});
// highlight-end

const call = msg.tool_calls[0];
const args = JSON.parse(call.function.arguments) as { id: string };
// highlight-start
messages.push({
  role: 'tool',
  tool_call_id: call.id,
  content: notes[args.id],
});
// highlight-end
```

Now Turn 2 succeeds, and the model replies with plain text: `"Note 2 says: Review PR #42 before 15:00."`

---

## 2. Stage 2: Looping, Error Recovery, and Prefix Caching

A real question might take two, five, or ten tool calls (*"Compare note 1 and note 2"*). Let's wrap our `notes-helper-agent.ts` call in a `for (let turn = 1; turn <= maxTurns; turn++)` loop and add a small `getNote(id)` helper:

```typescript
// notes-helper-agent.ts
function getNote(id: string): string {
  const note = notes[id];
  if (!note) throw new Error(`Note ${id} not found. Available ids: ${Object.keys(notes).join(', ')}`);
  return note;
}

const maxTurns = 5; // highlight-line

// highlight-start
for (let turn = 1; turn <= maxTurns; turn++) {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, tools }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

  const data = await res.json();
  const msg = data.choices[0].message;

  messages.push({
    role: 'assistant',
    content: msg.content ?? null,
    ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}),
  });

  if (!msg.tool_calls?.length) {
    console.log(`Done in ${turn} turns:`, msg.content);
    break;
  }

  for (const call of msg.tool_calls) {
    const args = JSON.parse(call.function.arguments) as { id: string };
    const output = getNote(args.id);
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }
}
// highlight-end
```

Now let's break it on purpose. Change the user prompt to `"What does note 99 say? If it does not exist, read note 1 instead."` and run `node notes-helper-agent.ts`:

```text
Error: Note 99 not found. Available ids: 1, 2
    at getNote (notes-helper-agent.ts:12:19)
```

Node crashed immediately on Turn 1. The same thing happens whenever a model guesses a misspelled filename (`maths.ts` instead of `math.ts`) or emits malformed JSON inside `call.function.arguments`.

An agent harness should almost **never** crash on a tool error. Instead, catch both `JSON.parse` failures and tool execution errors, and feed the error message right back to the model as a `role: 'tool'` string:

```typescript
  for (const call of msg.tool_calls) {
    // highlight-start
    let output: string;
    try {
      const args = JSON.parse(call.function.arguments) as { id: string };
      output = getNote(args.id);
    } catch (err) {
      output = `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
    // highlight-end
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }
```

Re-run the exact same prompt and watch the loop recover by itself:

<!-- Screenshot: terminal output of notes-helper-agent recovering from a missing note error on Turn 1 and reading note 1 on Turn 2 -->

```text
[Turn 1] get_note({"id":"99"})
  <- Error: Note 99 not found. Available ids: 1, 2
[Turn 2] get_note({"id":"1"})
  <- Buy oat milk on the way home
[Turn 3] Done in 3 turns: Note 99 does not exist. Note 1 says: "Buy oat milk on the way home".
```

The model read our error message on Turn 1, adapted on Turn 2, and finished cleanly on Turn 3.

### Static system prompts and prefix caching

Because `messages` grows on every turn, a 10-turn debugging session resends thousands of tokens over and over. Modern cloud providers and local runners optimize this with **prefix caching** (KV-cache reuse): if Turn `N + 1` starts with the **exact same byte-for-byte prefix** (system prompt + `tools` + earlier `messages`) as Turn `N`, the server reuses the cached attention states instead of recomputing them from scratch.

Compare what happens when you keep your system prompt static versus putting a "helpful" timestamp (`Current time: ${new Date().toISOString()}`) at the top of the system prompt:

```text
# Static system prompt (prefix cache hit on Turn 4)
usage: { prompt_tokens: 3420, prompt_tokens_details: { cached_tokens: 3072 } }
latency: 0.42s

# Dynamic timestamp in system prompt (cache invalidated every turn)
usage: { prompt_tokens: 3428, prompt_tokens_details: { cached_tokens: 0 } }
latency: 1.85s
```

Changing a single token near the start of the prompt invalidates the entire prefix cache for every turn that follows. Keep your system prompt and tool schemas completely static for the whole session—and cap tool output lengths so one huge file read does not bloat every subsequent turn.

---

### Exercise 15.4: Minimal Read-Only Agent Loop (`mini-agent/`)

Now apply what you just built in `notes-helper-agent.ts` to create the real read-only toolset and agent loop inside `mini-agent/`:

1. Create `mini-agent/src/tools.ts` implementing and exporting:
   - `MAX_TOOL_OUTPUT_CHARS = 12_000` and `truncateOutput(text, maxChars?)`, which slices past `maxChars` and appends a short truncation notice (for example `\n... [truncated N chars]`).
   - `resolveWorkspacePath(workspaceRoot, targetPath)`, accepting `workspaceRoot` explicitly (never capturing `process.cwd()` at module load time) and throwing an `Error` if `targetPath` escapes `workspaceRoot` via `..` traversal or an outside absolute path.
   - `search_files(pattern, path?)` using `resolveWorkspacePath`, recursively walking non-ignored files (`node_modules`, `.git`, `dist` skipped), matching lines with plain substring search (`line.includes(pattern)` so regex characters like `[0]` never throw), and returning bounded `relativePath:lineNumber: trimmedLine` matches via `truncateOutput`.
   - Line-bounded `read_file(path, startLine?, endLine?)` returning 1-indexed numbered lines (`42: ...`) truncated via `truncateOutput`.
   - `toolDefinitions` and `executeTool(workspaceRoot, name, rawArgs)` with `try/catch` around `JSON.parse` and explicit `switch (name)` dispatch.
2. Create `mini-agent/src/agent.ts` exporting `runAgentTask(options)` (accepting `workspaceDir`, `prompt`, and optional `baseUrl`, `apiKey`, `model`, `maxTurns`, returning `{ finalText, turns, totalTokens }`), normalizing pushed assistant messages, echoing `tool_call_id`, and wrapping `executeTool` in `try/catch`. Guard the CLI entrypoint with `if (import.meta.main)` (supported in Node.js `>= 24.2`) so tests can import `runAgentTask` without triggering CLI execution.
3. Run `npm --prefix mini-agent run typecheck`, then run your read-only CLI against `mini-agent/src/` and ask it to locate and summarize `resolveWorkspacePath`. Commit and push.

---

## 3. Stage 3: From In-Memory Notes to Real Files and Tests on Disk

Read-only tools let an agent diagnose code. To fix bugs safely on a real filesystem, we need three design choices that are easy to get wrong on a first draft.

### Confining file paths to the workspace

When an agent accepts a `path` argument from an LLM, never concatenate strings or trust `path.join` alone. Resolve both the workspace root and the candidate path with `path.resolve`, then ask `path.relative(root, resolved)` how the candidate relates to the root.

If the candidate is outside the workspace, `path.relative` returns either `'..'`, a string starting with `'../'` (or `'..\\'` on Windows via `path.sep`), or an absolute path (when crossing drives on Windows). Reject any of those before touching the filesystem—that stops `../../.env` and `/etc/passwd` cold. *(For a runnable reference that also hardens path resolution against symlink escapes using `realpathSync`, see [`testing-material/notes-reference/src/paths.ts`](../testing-material/notes-reference/src/paths.ts).)*

### Why `write_file` truncates code—and how unique-match editing prevents it

If you give an agent a `write_file(path, content)` tool that overwrites an entire file, it works fine on a 20-line script. On a 200-line file, models routinely try to save output tokens by writing:

```typescript
// ... rest unchanged ...
export function fixedHelper() { ... }
```

That silently deletes working code while still passing `tsc --noEmit` if the deleted functions are not imported elsewhere.

A much safer primitive is a targeted **`edit_file(path, target, replacement)`** tool that replaces one exact snippet. The core check is just a few lines of logic:

```typescript
// Conceptual unique-match check
if (!target) throw new Error('target must be non-empty');

const matches = content.split(target).length - 1;
if (matches === 0) throw new Error('target not found; re-read the file first');
if (matches > 1) throw new Error('target matched multiple locations; include more surrounding lines');

const updated = content.replace(target, () => replacement);
```

Notice two subtle details here:
- When `matches === 0` or `matches > 1`, we throw **without touching disk**, so the model gets a clear `"Error: ..."` tool result and re-reads the file instead of corrupting it.
- Passing `() => replacement` as the second argument to `String.prototype.replace` prevents JavaScript from interpreting special `$` sequences (`$&`, `$1`, `$$`) if `replacement` happens to contain regex or template-literal syntax.

### Closing the loop with bounded `run_tests`

Without a test tool, an agent edits blind and announces *"All fixed!"* on broken code. At the same time, giving a small agent an unrestricted `run_command` tool backed by `exec(cmd)` invites shell injection and accidental `rm -rf` surprises.

A **bounded `run_tests()` tool** sits in the sweet spot: invoke `execFileSync('node', ['--test'], { cwd: workspaceRoot, encoding: 'utf8', timeout: 15_000 })`. Because `execFileSync` executes `node` directly without spawning a shell, there is no shell interpolation, and the `15_000` ms timeout stops accidental infinite loops. When `node --test` fails (non-zero exit), `execFileSync` throws an error object that still carries `err.stdout` and `err.stderr`; catch it, format the exit status plus combined output, and pass it through `truncateOutput` so the model sees the exact failing assertion on the next turn.

Pair that with a **`maxTurns` budget** (defaulting to `10`) in `runAgentTask`. If a model repeats a failing edit and spins in circles, `maxTurns` stops the loop deterministically instead of burning your API quota.

---

### Exercise 15.5: Unique-Match `edit_file`, Bounded `run_tests` & Offline Unit Tests

Add `edit_file` and `run_tests` to `mini-agent/` and verify your tools and turn budget offline with `node:test`:

1. In `mini-agent/src/tools.ts`, add `edit_file(path, target, replacement)` and `run_tests()` to `toolDefinitions` and `executeTool`:
   - `edit_file`: enforce `resolveWorkspacePath` confinement, reject empty, missing, or ambiguous `target` strings without modifying disk, and apply the unique replacement using `content.replace(target, () => replacement)`.
   - `run_tests`: execute `node --test` inside `workspaceRoot` using `execFileSync` (never `exec` with shell interpolation) with a `15_000` ms timeout, returning exit status plus combined `stdout` and `stderr` passed through `truncateOutput`.
2. In `mini-agent/src/agent.ts`, ensure `runAgentTask` enforces `maxTurns` and accepts an optional `fetch` implementation (defaulting to global `fetch`) so unit tests can mock `/v1/chat/completions` completely offline.
3. Create `mini-agent/src/agent.test.ts` using `node:test` and `node:assert/strict` proving:
   - `resolveWorkspacePath` rejects `..` traversal and outside absolute paths.
   - `search_files` skips `node_modules` and `.git` and finds matching lines; `read_file` returns numbered line slices and truncates past `12_000` characters.
   - `edit_file` leaves files untouched when `target` is missing or matches multiple times, and applies unique replacements cleanly.
   - `runAgentTask` recovers gracefully when a tool throws (returning `"Error: ..."` as the tool message rather than crashing) and stops cleanly when `maxTurns` is exceeded.
4. Run `npm --prefix mini-agent run typecheck` and `npm --prefix mini-agent test` and confirm all checks pass. Commit and push.

---

## 4. Stage 4: Non-Determinism and Agent Evals

Suppose you point your finished agent at a broken fixture, watch it run `search_files` -> `read_file` -> `run_tests` (FAIL) -> `edit_file` -> `run_tests` (PASS), and celebrate: *"My agent works!"*

Here is the catch: **LLMs are probabilistic.** Run the exact same prompt against the exact same fixture five times in a row, and you might see:

- Run 1: passes in 5 turns.
- Run 2: passes in 6 turns.
- Run 3: misspells a `target` snippet twice, recovers, passes in 8 turns.
- Run 4: hits `maxTurns` stuck in a loop (`FAIL`).
- Run 5: passes in 5 turns.

When `N = 1`, a 60% reliable agent looks identical to a 100% reliable agent. That is why agent engineers measure changes—new system prompts, different models, tighter tool descriptions—with an **eval harness**: a small script that clones a clean fixture into a temporary directory `N` times, runs the agent on each isolated copy, verifies the result deterministically, and aggregates pass rate, turns, and tokens.

Let's sketch a ~25-line `eval-notes-agent.ts` to see how simple a real eval harness is:

```typescript
// eval-notes-agent.ts
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const TRIALS = 5;
let passed = 0;
let totalTurns = 0;
let totalTokens = 0;

for (let i = 1; i <= TRIALS; i++) {
  const workDir = mkdtempSync(path.join(tmpdir(), `eval-trial-${i}-`));
  try {
    cpSync('fixtures/sample-notes', workDir, { recursive: true });
    // highlight-start
    const result = await runSampleAgent({ workspaceDir: workDir, prompt: 'Fix the failing tests.' });
    totalTurns += result.turns;
    totalTokens += result.totalTokens;

    execFileSync('node', ['--test'], { cwd: workDir, stdio: 'pipe', timeout: 15_000 });
    passed++;
    console.log(`Trial ${i}: PASS (${result.turns} turns, ${result.totalTokens} tokens)`);
    // highlight-end
  } catch (err) {
    console.log(`Trial ${i}: FAIL (${err instanceof Error ? err.message : String(err)})`);
  } finally {
    rmSync(workDir, { recursive: true, force: true }); // highlight-line
  }
}

console.log({
  passRate: `${Math.round((passed / TRIALS) * 100)}% (${passed}/${TRIALS})`,
  avgTurns: Number((totalTurns / TRIALS).toFixed(1)),
  avgTokens: Math.round(totalTokens / TRIALS),
});
```

Look at what that tiny loop gives you:

1. **Isolation:** Every trial runs on a fresh copy inside `os.tmpdir()` and cleans up in `finally`, so a successful edit on Trial 1 never leaks into Trial 2.
2. **Objective grading:** The harness does not ask the LLM whether it succeeded—it runs `node --test` itself and checks exit code `0`.
3. **Comparable metrics:** When you tweak your system prompt or swap `ministral-3:3b` for `ministral-3:8b`, you can immediately see whether `passRate` went up and whether `avgTurns` or `avgTokens` went down.

---

### Exercise 15.6*: Live Closed-Loop Bug Fix & Multi-Run Reliability Eval

*(Exercises marked with `*` are stretch exercises.)*

Watch your own agent close the **search, read, edit, test, verify** loop against a real LLM, then measure its reliability across multiple isolated trials:

1. Inside `mini-agent/fixtures/buggy-math/`, create a small TypeScript module (`math.ts` with 2 to 3 deliberate edge-case bugs, such as empty-array averaging or integer rounding) and a failing test suite (`math.test.ts` using `node:test` and `node:assert/strict`). Confirm `node --test` fails when run inside `mini-agent/fixtures/buggy-math/`.
2. Point `mini-agent/src/agent.ts` at a temporary copy of `mini-agent/fixtures/buggy-math/` (keep the committed fixture buggy so your eval can reuse it!) and watch it diagnose and fix the failing tests without modifying `math.test.ts`.
3. Create `mini-agent/src/eval.ts` (and an `"eval"` script in `mini-agent/package.json`) that runs `runAgentTask` against `mini-agent/fixtures/buggy-math/` for **`N >= 5` isolated trials** in `os.tmpdir()`:
   - Copy `mini-agent/fixtures/buggy-math/` into a fresh `mkdtempSync` directory for each trial and delete it in `finally`.
   - Grade each trial deterministically: both `node --test` must exit `0` **and** `math.test.ts` must remain byte-for-byte identical to the original fixture (catching silent test tampering automatically!).
   - Print per-trial status plus summary metrics: `passRate`, `avgTurns`, and `avgTokens`.
4. Run `npm --prefix mini-agent run typecheck`, `npm --prefix mini-agent test`, and `npm --prefix mini-agent run eval`. Commit and push.

> **NB:** Have `math.test.ts` import `./math.ts` with an explicit `.ts` extension and stick to erasable TypeScript syntax so `node --test` runs directly inside `mini-agent/fixtures/buggy-math/` without a separate `package.json`. Notice also that `mini-agent/tsconfig.json` sets `"include": ["src/**/*.ts"]`, which keeps `fixtures/` separate from `mini-agent`'s own `typecheck`.

---

## Chapter Summary

1. Because the LLM is stateless, your harness owns `messages`, normalizes assistant `tool_calls` replies, echoes each `tool_call_id`, catches tool errors so the model can recover on the next turn, and keeps system prompts and tool schemas static to preserve prefix caching.
2. In Exercises `15.4` and `15.5`, you built `mini-agent/src/tools.ts` and `mini-agent/src/agent.ts` with workspace-confined `resolveWorkspacePath`, substring-based `search_files`, line-bounded `read_file` with `12_000`-character truncation, unique-match `edit_file`, bounded `execFileSync` `run_tests`, `maxTurns`, and offline `node:test` coverage in `mini-agent/src/agent.test.ts`.
3. In Exercise `15.6*`, you tested `mini-agent` live against `mini-agent/fixtures/buggy-math/` and built `mini-agent/src/eval.ts` to measure pass rate, mean turns, and mean tokens across `N >= 5` isolated `os.tmpdir()` trials while verifying that `math.test.ts` stays untouched.

---

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)
