---
layout: default
title: "Chapter 2: Coding Agents Under the Hood"
---

# Chapter 2: Coding Agents Under the Hood

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)

---

In Chapter 1, you drove an existing coding agent in `vibe-lab/` and saw how fast it can build, and how quickly long threads or missing tests go off the rails. Up to now, the agent itself has been a black box.

In this chapter, we open that box by finishing `mini-agent/`. You will build your own minimal TypeScript coding agent from scratch, break a few pieces of it on purpose to see why they fail, and watch it close a real **search, read, edit, test** loop on disk.

## Learning Objectives

After completing this chapter, you will be able to:

1. Explain the stateless LLM message loop, the `/v1/chat/completions` `tool_calls` and `tool_call_id` contract, and how static system prompts and prefix caching affect token budgets and latency.
2. Build a minimal TypeScript coding agent with workspace-confined read and search tools (`resolveWorkspacePath`, `search_files`, line-bounded `read_file`) and a unique-match `edit_file` tool that returns errors cleanly instead of crashing the loop.
3. Close the self-verification loop by adding a bounded `run_tests` tool and `maxTurns` budget, then running `mini-agent` live to fix a failing test fixture.

---

## 1. The Stateless LLM Loop and Tool Calling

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
│  3. Harness validates & executes tools on disk      │
│  4. Append normalized assistant + tool results      │
│  5. Repeat until final text or maxTurns reached     │
└─────────────────────────────────────────────────────┘
```

Look closely at the boundary in that diagram. The **LLM is completely stateless**: it remembers nothing between HTTP calls unless the harness resends `messages`, and it never touches your filesystem directly. Your **harness** owns `messages`, executes tools on disk, and enforces safety and token limits.

### Tracing a 2-turn `tool_calls` exchange

When you include a `tools` array of JSON Schema function definitions in `POST /v1/chat/completions`, the model can reply with `message.tool_calls` instead of a plain text answer. Let's trace what a real 2-turn exchange looks like on the wire when we ask: *"What does `add` do in `math.ts`?"*

On **Turn 1**, our harness sends the system prompt, the user question, and the `read_file` tool schema:

```json
{
  "model": "ministral-3:8b",
  "messages": [
    { "role": "system", "content": "You are a careful coding assistant. Use tools to inspect files before answering." },
    { "role": "user", "content": "What does add do in math.ts?" }
  ],
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "read_file",
        "description": "Read a 1-indexed line slice of a workspace file.",
        "parameters": {
          "type": "object",
          "properties": {
            "path": { "type": "string" },
            "startLine": { "type": "integer" },
            "endLine": { "type": "integer" }
          },
          "required": ["path"]
        }
      }
    }
  ]
}
```

The model does not have `math.ts` in its context yet, so instead of guessing, it replies with `tool_calls`:

```json
{
  "choices": [
    {
      "message": {
        "role": "assistant",
        "content": null,
        "tool_calls": [
          {
            "id": "call_01",
            "type": "function",
            "function": {
              "name": "read_file",
              "arguments": "{\"path\":\"math.ts\",\"startLine\":1,\"endLine\":20}"
            }
          }
        ]
      }
    }
  ]
}
```

Notice that `function.arguments` is a JSON-encoded **string**, not an object. Our harness parses that string, reads `math.ts` from disk, and sends **Turn 2** with both the assistant's `tool_calls` message and a `{ role: "tool" }` result message appended:

```json
{
  "model": "ministral-3:8b",
  "messages": [
    { "role": "system", "content": "You are a careful coding assistant. Use tools to inspect files before answering." },
    { "role": "user", "content": "What does add do in math.ts?" },
    {
      "role": "assistant",
      "content": null,
      "tool_calls": [
        {
          "id": "call_01",
          "type": "function",
          "function": {
            "name": "read_file",
            "arguments": "{\"path\":\"math.ts\",\"startLine\":1,\"endLine\":20}"
          }
        }
      ]
    },
    {
      "role": "tool",
      "tool_call_id": "call_01",
      "content": "1: export const add = (a: number, b: number) => a + b;"
    }
  ]
}
```

Now the model sees the file contents and replies with plain text (`content: "add(a, b) returns the sum of two numbers."`, no `tool_calls`), and the loop terminates.

### Three ways this loop breaks on Turn 2

That 2-turn handshake looks simple until you test it against real providers and real models. Three small mistakes account for most early harness bugs:

First, **pushing the raw provider `msg` object**. It is tempting to write `messages.push(msg)` directly from `data.choices[0].message`. That works on Ollama, then fails with HTTP `400` on stricter OpenAI-compatible layers (such as Gemini or OpenRouter) that attach extra provider-specific fields like `refusal` or `annotations`, or omit `content` altogether when `tool_calls` is present. Always normalize the pushed assistant message to `{ role: 'assistant', content: msg.content ?? null, ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}) }`.

Second, **omitting or mismatching `tool_call_id`**. Every `{ role: 'tool' }` message must echo the exact `call.id` from the assistant's `tool_calls` entry. If you omit `tool_call_id` or generate a new ID yourself, the server rejects Turn 2 with `400 Bad Request`.

Third, **letting `ENOENT` crash `executeTool`**. Models regularly guess wrong filenames (`maths.ts` instead of `math.ts`) or emit malformed JSON arguments. If `readFileSync` throws `ENOENT` uncaught, your Node process exits and the user gets a stack trace. If you wrap both `JSON.parse` and `executeTool` in `try/catch` and return `"Error: ENOENT: no such file or directory..."` as the tool result, the model reads the error on the next turn and searches for the right file.

<!-- Screenshot: terminal output of mini-agent recovering from an ENOENT tool error on Turn 1 and reading the right file on Turn 2 -->

```text
[Turn 1] read_file({"path":"maths.ts"})
  <- Error: ENOENT: no such file or directory, open '.../maths.ts'
[Turn 2] search_files({"pattern":"add"})
  <- math.ts:1: export const add = (a: number, b: number) => a + b;
[Turn 3] read_file({"path":"math.ts","startLine":1,"endLine":20})
  <- 1: export const add = (a: number, b: number) => a + b;
```

### Prefix caching and why static prompts matter

Because `messages` grows on every turn, a 10-turn debugging session resends thousands of tokens over and over. Modern cloud providers and local runners optimize this with **prefix caching** (KV-cache reuse). If Turn `N + 1` starts with the **exact same byte-for-byte prefix** (system prompt + `tools` + earlier `messages`) as Turn `N`, the server reuses the cached attention states instead of recomputing them from scratch.

To see why that matters, compare what happens when you keep your system prompt static versus putting a "helpful" timestamp (`Current time: ${new Date().toISOString()}`) at the top of the system prompt:

```text
# Static system prompt (prefix cache hit on Turn 4)
usage: { prompt_tokens: 3420, prompt_tokens_details: { cached_tokens: 3072 } }
latency: 0.42s

# Dynamic timestamp in system prompt (cache invalidated every turn)
usage: { prompt_tokens: 3428, prompt_tokens_details: { cached_tokens: 0 } }
latency: 1.85s
```

Changing a single token near the start of the prompt invalidates the entire prefix cache for every turn that follows. Keep your system prompt and `toolDefinitions` completely static for the whole session.

> **NB:** Tool outputs also sit inside `messages` for the rest of the thread. If one unbounded `read_file` dumps `package-lock.json` into `messages`, you pay for those uncached tokens on every remaining turn and risk pushing earlier context out of `num_ctx`.

### Workspace-confined read and search tools

Before we let an LLM touch our disk in `mini-agent/src/tools.ts`, we need three guardrails for our read-only tools.

The first guardrail is **workspace confinement** via `resolveWorkspacePath(workspaceRoot, targetPath, { allowRoot = false } = {})`. Never capture `process.cwd()` at module load time, because tests and multi-project runs pass different `workspaceRoot` paths. Instead, resolve `path.resolve(workspaceRoot, targetPath)` and compute `const rel = path.relative(workspaceRoot, resolved)`:

```typescript
export function resolveWorkspacePath(
  workspaceRoot: string,
  targetPath: string,
  { allowRoot = false } = {},
): string {
  const root = path.resolve(workspaceRoot);
  const resolved = path.resolve(root, targetPath);
  const rel = path.relative(root, resolved);

  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new Error(`Path escapes workspace: ${targetPath}`);
  }
  if (!allowRoot && rel === '') {
    throw new Error('Target path must point to a file inside the workspace');
  }
  return resolved;
}
```

Look at what those two checks catch. Asking for `../../.env` or `/etc/passwd` produces a `rel` starting with `..` (or an absolute path on another Windows drive), so it throws immediately. Asking `read_file` for `'.'` produces `rel === ''`, which throws unless `{ allowRoot: true }` is passed, preventing `readFileSync` from trying to read a directory while still letting `search_files('.', ...)` scan from the workspace root. *(We will harden path resolution against symlinks in Chapter 5.)*

The second guardrail is **scoped `search_files(pattern, path?)`**. Recursively walk the directory (skipping `node_modules`, `.git`, and `dist`) and match lines using plain substring search (`line.includes(pattern)`) rather than `new RegExp(pattern)`. That way, if the model searches for `arr[0]` or `user.name`, special regex characters never throw a `SyntaxError`. Format matches as `relativePath:lineNumber: trimmedLine` and cap the list (for example at 100 matches).

The third guardrail is **line-bounded `read_file` and `12_000`-character truncation**. Give `read_file(path, startLine?, endLine?)` optional 1-indexed line bounds and prefix each returned line with its number (`42: const router = ...`) so the model can cite exact lines later. Pass every tool output through `truncateOutput(text, maxChars = 12_000)`, which slices past `MAX_TOOL_OUTPUT_CHARS = 12_000` and appends `\n... [truncated N chars]`.

Here is how the core loop in `mini-agent/src/agent.ts` ties those pieces together:

```typescript
export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

const fetchImpl = options.fetch ?? fetch;

for (let turn = 1; turn <= maxTurns; turn++) {
  const res = await fetchImpl(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, tools: toolDefinitions }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

  const data = (await res.json()) as { choices: Array<{ message: Message }> };
  const msg = data.choices[0]?.message;
  if (!msg) throw new Error('Empty choices from LLM');

  messages.push({
    role: 'assistant',
    content: msg.content ?? null,
    ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}),
  });
  if (!msg.tool_calls?.length) {
    return { finalText: msg.content ?? '', turns: turn };
  }

  for (const call of msg.tool_calls) {
    let output: string;
    try {
      output = executeTool(workspaceRoot, call.function.name, call.function.arguments);
    } catch (err) {
      output = `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }
}
throw new Error(`Reached maxTurns (${maxTurns})`);
```

---

### Exercise 15.4: Minimal Read-Only Agent Loop (`mini-agent/`)

Build the modular read-only toolset and agent loop inside `mini-agent/`:

1. Create `mini-agent/src/tools.ts` implementing and exporting:
   - `MAX_TOOL_OUTPUT_CHARS = 12_000` and `truncateOutput(text, maxChars?)`.
   - `resolveWorkspacePath(workspaceRoot, targetPath, { allowRoot?: boolean })` (defaulting `allowRoot` to `false`), accepting `workspaceRoot` explicitly, rejecting `..` traversal and outside absolute paths, and rejecting `rel === ''` unless `allowRoot` is `true`.
   - `search_files(pattern, path?)` passing `{ allowRoot: true }` to `resolveWorkspacePath`, recursively scanning non-ignored files (`node_modules`, `.git`, `dist` skipped), and returning bounded `file:line: text` matches via `truncateOutput`.
   - Line-bounded `read_file(path, startLine?, endLine?)` (using the default `allowRoot: false` so `''` and `'.'` are rejected) returning 1-indexed numbered lines truncated at `MAX_TOOL_OUTPUT_CHARS`.
   - `toolDefinitions` and `executeTool(workspaceRoot, name, rawArgs)` with `try/catch` around `JSON.parse` and explicit `switch (name)` dispatch.
2. Create `mini-agent/src/agent.ts` exporting `runAgentTask(options)` (accepting `workspaceDir`, `prompt`, and optional `baseUrl`, `apiKey`, `model`, `maxTurns`, returning `{ finalText, turns }`), normalizing pushed assistant messages and wrapping `executeTool` in `try/catch`. Guard the CLI entrypoint with `if (import.meta.main)` (supported in Node.js `>= 24.2`) so tests can import `runAgentTask` without triggering CLI execution.
3. Run `npm --prefix mini-agent run typecheck`, then run your read-only CLI against `mini-agent/src/` and ask it to locate and summarize `resolveWorkspacePath`. Commit and push.

---

## 2. Safe `edit_file`, Bounded `run_tests`, and Closing the Loop

Read-only tools let an agent diagnose code. To fix bugs reliably, it also needs a safe way to edit files and a deterministic way to check whether its edit actually worked.

### Why `write_file` truncates code (and why `edit_file` needs two guards)

If you give an early prototype a `write_file(path, content)` tool that overwrites an entire file, it works fine on a 20-line script. On a 200-line file, models routinely try to save output tokens by writing:

```typescript
// ... rest unchanged ...
export function fixedHelper() { ... }
```

That silently deletes working code while still passing `tsc --noEmit` if the deleted functions were not imported elsewhere.

Instead, we give `mini-agent/` one small, targeted **`edit_file(path, target, replacement)`** tool that replaces an exact snippet:

1. **Confine the path** through `resolveWorkspacePath(workspaceRoot, targetPath)`.
2. **Require a non-empty, unique match.** Reject empty `target` strings, then count how many times `target` appears in the file. If there are 0 matches, return `"Error: target not found; re-read the file first"` without touching disk so the model stops guessing stale lines. If there are 2 or more matches, return `"Error: target matched multiple locations; include more surrounding context"` so it never edits the wrong `return null;`. Only when there is exactly 1 match do we apply the replacement and write the file back.

There is one subtle JavaScript trap when applying that single replacement. Suppose `math.ts` contains `return a + b;` and the model wants to replace it with a line containing `'$&'` (for example, a regex replacement helper or a literal test string). Watch what `String.prototype.replace` does if you pass `replacement` as a raw string:

```typescript
const content = 'export const add = (a: number, b: number) => a + b;';
const target = 'a + b';
const replacement = "format('$&')";

// BUG: JavaScript treats $& as "insert the matched target"
content.replace(target, replacement);
// -> "export const add = (a: number, b: number) => format('a + b');"

// FIX: Callback replacer inserts the literal string
content.replace(target, () => replacement);
// -> "export const add = (a: number, b: number) => format('$&');"
```

In JavaScript, `'$&'`, `'$$'`, and `'$1'` are special replacement patterns when the second argument to `.replace()` is a string. Passing `() => replacement` disables pattern interpolation completely.

### Closing the loop with bounded `run_tests` and `maxTurns`

Without a test tool, an agent edits blind and announces *"All fixed!"* on broken code. At the same time, giving a small agent an unrestricted `run_command` tool (`exec(cmd)`) invites shell injection and accidental `rm -rf` surprises.

Instead, give `mini-agent/` a **bounded `run_tests()` tool** that runs `execFileSync('node', ['--test'], { cwd: workspaceRoot, encoding: 'utf8', timeout: 15_000 })`. Using `execFileSync` avoids shell interpolation completely, and the `15_000` ms timeout stops infinite loops. When `node --test` exits non-zero, `execFileSync` throws an error object that still holds `err.stdout` and `err.stderr`; catch it, format the exit status plus combined output, and pass it through `truncateOutput` so the model sees the exact failing assertion.

Finally, enforce a **`maxTurns` budget** (defaulting to `10`) in `runAgentTask`. If a model repeats a failing edit three times or gets stuck, `maxTurns` stops the loop deterministically instead of burning your API quota.

Let's watch what a full closed-loop run looks like when we point `mini-agent` at a broken `buggy-math/` fixture:

<!-- Screenshot: terminal output of mini-agent running search_files, read_file, run_tests (FAIL), edit_file, and run_tests (PASS) against buggy-math/ -->

```text
[Turn 1] search_files({"pattern":"test"})
  <- math.test.ts:4: test('averages positive numbers', () => {
[Turn 2] read_file({"path":"math.ts","startLine":1,"endLine":40})
  <- 1: export function average(nums: number[]): number {
  <- 2:   return nums.reduce((a, b) => a + b, 0) / nums.length;
  <- 3: }
[Turn 3] run_tests({})
  <- Exit 1: FAIL "returns 0 for empty array" (expected 0, got NaN)
[Turn 4] edit_file({"path":"math.ts","target":"return nums.reduce((a, b) => a + b, 0) / nums.length;","replacement":"if (nums.length === 0) return 0;\n  return nums.reduce((a, b) => a + b, 0) / nums.length;"})
  <- Edited math.ts
[Turn 5] run_tests({})
  <- Exit 0: PASS 3/3 tests
[Turn 6] Done (6 turns): Fixed empty-array handling in math.ts; all 3 tests pass.
```

> **NB:** Notice how `run_tests` runs *before* `edit_file` on Turn 3 and *after* `edit_file` on Turn 5. Observing the failing test first and verifying the pass afterward is what separates an agent loop from blind guessing.

---

### Exercise 15.5: Safe `edit_file`, Bounded `run_tests`, and Unit Tests

Add `edit_file` and `run_tests` to `mini-agent/` and verify your tools and turn budget with `node:test`:

1. In `mini-agent/src/tools.ts`, add `edit_file(path, target, replacement)` and `run_tests()` to `toolDefinitions` and `executeTool`:
   - `edit_file`: enforce `resolveWorkspacePath` confinement, reject empty, missing, or ambiguous `target` strings without modifying disk, and replace the unique match using `content.replace(target, () => replacement)`.
   - `run_tests`: execute `node --test` inside `workspaceRoot` using `execFileSync` (never `exec` with shell interpolation) with a `15_000` ms timeout, returning exit status plus combined `stdout` and `stderr` passed through `truncateOutput`.
2. In `mini-agent/src/agent.ts`, ensure `runAgentTask` enforces `maxTurns` and accepts an optional `fetch` implementation (defaulting to global `fetch`) so unit tests can mock `/v1/chat/completions` offline.
3. Create `mini-agent/src/agent.test.ts` using `node:test` and `node:assert/strict` proving:
   - `resolveWorkspacePath` rejects `..` traversal, outside absolute paths, and `''` / `'.'` by default, while allowing `'.'` when `{ allowRoot: true }` is passed.
   - `search_files` skips `node_modules` and `.git` and finds matching lines; `read_file` returns numbered line slices and truncates past `12_000` characters.
   - `edit_file` leaves files untouched when `target` is missing or matches multiple times, and replaces uniquely even when `replacement` contains `'$&'`.
   - `runAgentTask` recovers gracefully when a tool throws (returning `"Error: ..."` as the tool message rather than crashing) and stops cleanly when `maxTurns` is exceeded.
4. Run `npm --prefix mini-agent run typecheck` and `npm --prefix mini-agent test` and confirm all checks pass. Commit and push.

### Exercise 15.6: Live Closed-Loop Bug Fix with `mini-agent`

Watch your own agent close the **search, read, edit, test, verify** loop against a real LLM:

1. Inside `mini-agent/fixtures/buggy-math/`, create a small TypeScript module (`math.ts` with 2 to 3 deliberate edge-case bugs, such as integer division rounding or empty-array handling) and a failing test suite (`math.test.ts` using `node:test` and `node:assert/strict`). Confirm `node --test` fails when run inside `mini-agent/fixtures/buggy-math/`.
2. Point `mini-agent/src/agent.ts` at `mini-agent/fixtures/buggy-math/` (`workspaceDir`) and prompt it to diagnose and fix the failing tests without modifying `math.test.ts`.
3. Inspect the printed turn-by-turn tool calls (`search_files`, `read_file`, `edit_file`, `run_tests`), verify via `git diff` that `math.test.ts` is untouched and `math.ts` passes `node --test` and `tsc --noEmit`, and commit your fixture and agent trace summary in `reports/15-6-mini-agent-loop.md`.

> **NB:** Have `math.test.ts` import `./math.ts` with an explicit `.ts` extension and stick to erasable TypeScript syntax so `node --test` runs directly inside `mini-agent/fixtures/buggy-math/` without a separate `package.json`. Notice also that `mini-agent/tsconfig.json` sets `"include": ["src/**/*.ts"]`, which keeps `fixtures/` separate from `mini-agent`'s own `typecheck`.

---

## Chapter Summary

1. Because the LLM is stateless, your harness owns `messages`, normalizes assistant `tool_calls` replies, echoes each `tool_call_id`, catches tool errors so the model can recover, and keeps system prompts and tool schemas static to preserve prefix caching.
2. In Exercises `15.4` and `15.5`, you built `mini-agent/src/tools.ts` and `mini-agent/src/agent.ts` with workspace-confined `resolveWorkspacePath`, substring-based `search_files`, line-bounded `read_file` with `12_000`-character truncation, unique-match `edit_file` (`() => replacement` for `$&` safety), and full `node:test` coverage in `mini-agent/src/agent.test.ts`.
3. In Exercises `15.5` and `15.6`, you closed the self-verification loop with a bounded `run_tests` tool (`execFileSync`) and `maxTurns` guard, then ran `mini-agent` live against `mini-agent/fixtures/buggy-math/` and recorded the trace in `reports/15-6-mini-agent-loop.md`.

---

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)
