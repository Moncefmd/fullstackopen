---
layout: default
title: "Chapter 2: Coding Agents Under the Hood"
---

# Chapter 2: Coding Agents Under the Hood

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)

---

In Chapter 1, you drove an existing coding agent in `vibe-lab/` and saw how fast it can build—and how quickly long threads or missing tests go off the rails. In this chapter, we open the black box by finishing `mini-agent/`, building your own minimal TypeScript coding agent from scratch and watching it close a real **edit → test → fix** loop.

## Learning Objectives

After completing this chapter, you will be able to:

1. Explain the stateless LLM message loop, the `/v1/chat/completions` `tool_calls` / `tool_call_id` contract, and how system prompts, tool schemas, and prefix caching affect token budgets.
2. Build a minimal TypeScript coding agent with workspace-confined read/search tools (`resolveWorkspacePath`, `search_files`, line-bounded `read_file`) and a unique-match `edit_file` tool that handles tool errors gracefully instead of crashing the loop.
3. Close the agent self-verification loop by adding a bounded `run_tests` tool and `maxTurns` budget, then running `mini-agent` live to fix a failing test fixture.

---

## 1. The Stateless LLM Loop & Prefix Caching

If you paste a bug report into a browser chat window, the model cannot inspect your repository or run your tests. A **coding agent** replaces manual copy-pasting with a **harness**:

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

Look closely at the boundary: the **LLM is completely stateless**. It remembers nothing between HTTP calls unless the harness resends `messages`, and it never touches your filesystem directly. The **harness** owns `messages`, executes tools on disk, and enforces safety and context limits.

### The `/v1/chat/completions` Tool-Calling Contract

When you include a `tools` array of JSON Schema function definitions in `POST /v1/chat/completions`, the model can respond with `message.tool_calls` instead of a final answer. Each tool call carries an `id`, a `function.name`, and a JSON-encoded `function.arguments` string.

To continue the loop, the harness appends:
1. A **normalized** assistant message (`{ role: 'assistant', content: msg.content ?? null, ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}) }`). Do not push the raw provider `msg` object blindly—some OpenAI-compatible layers (such as Gemini or OpenRouter) include extra provider fields or omit `content` on `tool_calls`, which strict endpoints reject with HTTP `400` on the next turn.
2. One `{ role: 'tool', tool_call_id: call.id, content: resultString }` message for each tool call.

Never let a tool failure crash the Node process. Wrap both `JSON.parse(rawArgs)` and `executeTool(...)` in `try/catch` so missing files (`ENOENT`), path-confinement rejections, or malformed JSON arguments return `"Error: ..."` as the tool output—allowing the model to recover on the next turn.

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

export const toolDefinitions = [{
  type: 'function' as const,
  function: {
    name: 'read_file',
    description: 'Read a 1-indexed line slice of a workspace file.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string' }, startLine: { type: 'integer' }, endLine: { type: 'integer' } },
      required: ['path'],
    },
  },
}];
```

### Prefix Caching & Token Economics

Because `messages` grows on every turn, sending 10 turns of 3,000+ tokens can get slow and expensive fast. Modern inference providers and local runners optimize this with **prefix caching** (KV-cache reuse): if Turn $N+1$ begins with the **exact same byte-for-byte prefix** (system prompt + `toolDefinitions` + earlier `messages`) as Turn $N$, the server reuses the cached key-value attention states instead of recomputing them.

Two practical rules follow from prefix caching:
- **Keep system prompts and tool schemas static:** Never inject timestamps, random IDs, or changing file trees into the system prompt mid-session—mutating an early token invalidates the entire prefix cache for every remaining turn.
- **Keep tool outputs bounded:** A single unbounded `read_file` on `package-lock.json` floods `messages` with tens of thousands of uncached tokens and pushes earlier context out of the window.

### Three Essential Guardrails for Read-Only Tools

Before letting a model read files in `mini-agent/src/tools.ts`, build three guardrails:

1. **Workspace confinement (`resolveWorkspacePath`):** Define `resolveWorkspacePath(workspaceRoot, targetPath, { allowRoot = false } = {})`. Resolve `path.resolve(workspaceRoot, targetPath)` and compute `const rel = path.relative(workspaceRoot, resolved)`. Reject `rel === '..'`, `rel.startsWith('..' + path.sep)`, and `path.isAbsolute(rel)` so `../../.env` or `/etc/passwd` cannot escape the workspace. Unless `allowRoot` is `true` (used by `search_files` when searching from `'.'`), also reject `rel === ''` so `read_file` and `edit_file` never open the workspace root directory itself as a file. *(We will harden against symlinks in Chapter 5.)*
2. **Scoped `search_files(pattern, path?)`:** Recursively scan non-ignored files (skipping `node_modules`, `.git`, and `dist`) using substring matching (so special characters like `[` or `.` never throw `SyntaxError`) and return `relativePath:lineNumber: trimmedLine` (capped at e.g. 100 matches).
3. **Line-bounded `read_file` & `12_000`-char truncation:** Pass every tool output through `truncateOutput(text, maxChars = 12_000)`, slicing past `MAX_TOOL_OUTPUT_CHARS = 12_000` and appending `\n... [truncated N chars]`. Give `read_file(path, startLine?, endLine?)` optional 1-indexed line bounds and prefix each line with its line number (`42: const router = ...`).

Here is how the core loop in `mini-agent/src/agent.ts` ties those pieces together:

```typescript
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
   - `resolveWorkspacePath(workspaceRoot, targetPath, { allowRoot?: boolean })` (defaulting `allowRoot` to `false`), accepting `workspaceRoot` explicitly (never captured from `process.cwd()` at module load), rejecting `..` traversal and outside absolute paths, and rejecting `rel === ''` unless `allowRoot` is `true`.
   - `search_files(pattern, path?)` passing `{ allowRoot: true }` to `resolveWorkspacePath`, recursively scanning non-ignored files (`node_modules`, `.git`, `dist` skipped), and returning bounded `file:line: text` matches via `truncateOutput`.
   - Line-bounded `read_file(path, startLine?, endLine?)` (using the default `allowRoot: false` so `''` and `'.'` are rejected) returning 1-indexed numbered lines truncated at `MAX_TOOL_OUTPUT_CHARS`.
   - `toolDefinitions` and `executeTool(workspaceRoot, name, rawArgs)` with `try/catch` around `JSON.parse` and explicit `switch (name)` dispatch.
2. Create `mini-agent/src/agent.ts` exporting `runAgentTask(options)` (accepting `workspaceDir`, `prompt`, and optional `baseUrl`, `apiKey`, `model`, `maxTurns`, returning `{ finalText, turns }`), normalizing pushed assistant messages and wrapping `executeTool` in `try/catch`. Guard the CLI entrypoint with `if (import.meta.main)` (which requires Node.js `>= 24.2`) so tests can import `runAgentTask` without triggering CLI execution.
3. Run `npm --prefix mini-agent run typecheck`, then run your read-only CLI against `mini-agent/src/` and ask it to locate and summarize `resolveWorkspacePath`. Commit and push.

---

## 2. Safe `edit_file`, Bounded `run_tests`, and Closing the Loop

Read-only tools let an agent diagnose code; to fix bugs reliably, it needs both a safe way to edit files and a deterministic way to see whether its edit worked.

### Why `edit_file` Beats Whole-File Rewrites

Giving an early prototype a `write_file(path, content)` tool that overwrites an entire file invites silent data loss: to save output tokens, LLMs routinely abbreviate unchanged sections with `// ... existing code ...`, deleting working routes while still passing `tsc --noEmit`.

Instead, give `mini-agent/` one simple, safe **`edit_file(path, target, replacement)`** tool:

1. **Confine the path** through `resolveWorkspacePath(workspaceRoot, targetPath)`.
2. **Require a non-empty, unique match:** Reject empty `target` strings. Count occurrences of `target` in the file:
   - **0 matches:** Return `"Error: target not found; re-read the file first"` so the model stops guessing stale lines.
   - **2+ matches:** Return `"Error: target matched multiple locations; include more surrounding context"`.
   - **1 match:** Apply the edit and write the file back.
3. **Use a callback replacer:** Write `content.replace(target, () => replacement)` rather than `content.replace(target, replacement)`. Passing a raw string causes JavaScript's `String.prototype.replace` to treat `$&`, `$$`, and `$1` inside `replacement` as special pattern tokens, silently corrupting regexes or template strings.

### Closing the Loop with Bounded `run_tests` and `maxTurns`

Without a test tool, an agent edits blind and says *"Done!"* on broken code. Rather than handing `mini-agent/` an unrestricted shell tool (`exec("rm -rf ...")`), give it a **bounded `run_tests()` tool** that runs `execFileSync('node', ['--test'], { cwd: workspaceRoot, encoding: 'utf8', timeout: 15_000 })` (capturing `stdout` + `stderr` on both pass and non-zero exit codes, and truncating via `truncateOutput`).

Finally, enforce a **`maxTurns` budget** (defaulting to `10`) in `runAgentTask`. If a model repeats a failing tool call or gets stuck, `maxTurns` stops the loop deterministically instead of burning API quota.

---

### Exercise 15.5: Safe `edit_file`, Bounded `run_tests`, and Unit Tests

Add `edit_file` and `run_tests` to `mini-agent/` and verify your tools and turn budget with `node:test`:

1. In `mini-agent/src/tools.ts`, add `edit_file(path, target, replacement)` and `run_tests()` to `toolDefinitions` and `executeTool`:
   - `edit_file`: enforce `resolveWorkspacePath` confinement, reject empty/missing/ambiguous `target` without modifying disk, and replace the unique match using `content.replace(target, () => replacement)`.
   - `run_tests`: execute `node --test` inside `workspaceRoot` using `execFileSync` (never `exec` with shell interpolation) with a `15_000` ms timeout, returning exit status + combined `stdout`/`stderr` passed through `truncateOutput`.
2. In `mini-agent/src/agent.ts`, ensure `runAgentTask` enforces `maxTurns` and accepts an optional `fetch` implementation (defaulting to global `fetch`) so unit tests can mock `/v1/chat/completions` offline.
3. Create `mini-agent/src/agent.test.ts` using `node:test` and `node:assert/strict` proving:
   - `resolveWorkspacePath` rejects `..` traversal, outside absolute paths, and `''` / `'.'` by default, while allowing `'.'` when `{ allowRoot: true }` is passed.
   - `search_files` skips `node_modules`/`.git` and finds matching lines; `read_file` returns numbered line slices and truncates past `12_000` characters.
   - `edit_file` leaves files untouched when `target` is missing or matches multiple times, and replaces uniquely even when `replacement` contains `'$&'`.
   - `runAgentTask` recovers gracefully when a tool throws (returning `"Error: ..."` as the tool message rather than crashing) and stops cleanly when `maxTurns` is exceeded.
4. Run `npm --prefix mini-agent run typecheck` and `npm --prefix mini-agent test` and confirm all checks pass. Commit and push.

### Exercise 15.6: Live Closed-Loop Bug Fix with `mini-agent`

Watch your own agent close the **search → read → edit → test → verify** loop against a real LLM:

1. Inside `mini-agent/fixtures/buggy-math/`, create a small TypeScript module (`math.ts` with 2–3 deliberate edge-case bugs—for example, integer division rounding or empty-array handling) and a failing test suite (`math.test.ts` using `node:test` and `node:assert/strict`). Confirm `node --test` fails when run inside `mini-agent/fixtures/buggy-math/`.
2. Point `mini-agent/src/agent.ts` at `mini-agent/fixtures/buggy-math/` (`workspaceDir`) and prompt it to diagnose and fix the failing tests without modifying `math.test.ts`.
3. Inspect the printed turn-by-turn tool calls (`search_files`, `read_file`, `edit_file`, `run_tests`), verify via `git diff` that `math.test.ts` is untouched and `math.ts` passes `node --test` and `tsc --noEmit`, and commit your fixture and agent trace summary in `reports/15-6-mini-agent-loop.md`.

---

## Chapter Summary

1. **Stateless LLM loop, tool-calling contract, and prefix caching:** You traced how the harness owns `messages`, normalizes assistant replies, catches tool errors so the model can recover, and keeps system prompts and tool definitions static to preserve prefix caching.
2. **Workspace-confined read/search tools and safe `edit_file`:** In Exercises `15.4` and `15.5`, you built `resolveWorkspacePath`, `search_files`, line-bounded `read_file` with `12_000`-char truncation, and unique-match `edit_file` (`() => replacement` for `$&` safety) with full `node:test` coverage.
3. **Closed-loop self-verification with `run_tests` and `maxTurns`:** In Exercises `15.5` and `15.6`, you added a bounded `run_tests` tool (`execFileSync`) and `maxTurns` guard to `mini-agent/`, then ran your agent live against `mini-agent/fixtures/buggy-math/` to watch it locate, patch, test, and verify a real bug fix end-to-end.

---

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)
