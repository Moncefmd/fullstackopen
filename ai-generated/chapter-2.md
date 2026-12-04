---
layout: default
title: "Chapter 2: Agents"
---

# Chapter 2: Agents

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)

---

## 1. Being the Human Copy-Paste Glue

Suppose you pull down an unfamiliar codebase on Monday morning. In this course, we have a realistic full-stack brownfield project waiting in `bloglist-legacy/` (copied from [testing-material/bloglist-legacy/](../testing-material/bloglist-legacy/)): an Express 5, `node:sqlite`, shared-Zod, and React 19 + Vite TypeScript application shaped like Parts 4, 5, and 9, except hasty features were bolted onto it over time with minimal documentation.

Now imagine a teammate reports a cross-layer bug: *"Filtering or updating posts in the browser behaves inconsistently—certain UI controls vanish right after an action until you hit reload."*

If you open a plain browser chat window and ask why UI controls disappear after a mutation, the model can only guess. It cannot inspect your directory tree, read the Express router, check the shared Zod schemas, inspect the React state handler, or run the test suite. So you copy a route file and paste it into chat. The model asks to see the React component. You copy that too, paste a suggested diff back into your editor, run `npm test`, and paste the terminal failure back into the browser.

In that workflow, **you** are the runtime. You act as human copy-paste glue between a stateless text predictor and your repository.

Developer AI tools evolved precisely to automate pieces of that glue. Inline **autocomplete** predicts the next line while you remain the author. A **chat sidebar** answers questions or drafts snippets while you stay the integrator. **Tool-using chat** searches a few files before answering once. A **coding agent** moves into an interactive loop—reading files, editing code, running tests, and reacting to failures—while your role shifts to tech lead and approver. Beyond that sit **background agents** that pick up issues in isolated cloud sandboxes and open pull requests for human review.

Inside every coding agent lives the same core architecture: a **harness**. Instead of returning one reply and stopping, a control loop in ordinary code exposes **tools** (listing files, searching code, reading line ranges, applying edits, running tests) and feeds tool outputs back to the model until the task completes:

```text
User Goal
   │
   ▼
┌─────────────────────────────────────────────────────┐
│                    Agent Harness                    │
│                                                     │
│  1. Build request (system + history + tool schemas) │
│  2. Call stateless LLM ──► returns text or tools    │
│  3. Validate & execute tool (sandboxed disk/shell)  │
│  4. Append tool output to `messages`                │
│  5. Repeat until final text or budget limit hits    │
└─────────────────────────────────────────────────────┘
```

Look closely at the architectural boundary in that diagram. The **LLM is completely stateless**: it remembers nothing between HTTP calls unless the harness resends `messages`. It never touches your filesystem, spawns a shell, or enforces security boundaries. The **harness** owns `messages` (everything packed into the **context window**, measured in tokens—roughly three-quarters of an English word each), owns the disk and child processes, and decides what the model may inspect or mutate. Later chapters add two standard layers around the harness: repository instructions like **`AGENTS.md`** (Chapter 3) and external integrations via **MCP** (Chapter 4).

Before leaning on commercial editor extensions, let's build our own modular TypeScript harness inside `mini-agent/` so every moving part is concrete.

---

## 2. How an Agent Loop Works: Read-Only Tools & Path Sandboxing

Once you write the code that sends `messages` over HTTP and dispatches `tool_calls` on disk, agents stop looking magical. You immediately see why small models get lost without fast search, why huge files wreck context budgets, and why naive `path.resolve` checks fail against symlinks.

We will use the OpenAI-compatible **`/v1/chat/completions`** HTTP contract because **Ollama** (`http://localhost:11434/v1`), **OpenAI**, **Google AI Studio**, **OpenRouter**, and most other providers speak this exact JSON schema. Reading `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` from environment variables lets the exact same TypeScript code run locally against `ministral-3:8b` or against any cloud tier. Under Node.js v24+/v26 LTS native type-stripping, we keep every file erasable (`import type`, interfaces, `.ts` relative imports, and no `enum` or parameter properties).

### A Minimal Working Read-Only Loop

To see the whole protocol in one glance, here is a working ~60-line read-only agent loop with two basic tools (`list_files` and `read_file`):

```typescript
// minimal-readonly-agent.ts
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';

type Message = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
};

const tools = [
  { type: 'function', function: { name: 'list_files', description: 'List files in a directory.', parameters: { type: 'object', properties: { path: { type: 'string' } } } } },
  { type: 'function', function: { name: 'read_file', description: 'Read a UTF-8 file.', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } } },
];

function runTool(root: string, name: string, rawArgs: string): string {
  let args: { path?: string };
  try { args = rawArgs ? (JSON.parse(rawArgs) as { path?: string }) : {}; }
  catch { return `Error: invalid JSON arguments for ${name}`; }
  try {
    const target = path.resolve(root, args.path ?? '.');
    switch (name) {
      case 'list_files':
        return readdirSync(target, { withFileTypes: true }).map((e) => (e.isDirectory() ? `${e.name}/` : e.name)).join('\n');
      case 'read_file':
        return readFileSync(target, 'utf8');
      default:
        return `Error: unknown tool "${name}"`;
    }
  } catch (err) {
    return `Error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

export async function runReadOnlyLoop(workspaceDir: string, prompt: string): Promise<string> {
  const root = realpathSync(workspaceDir);
  const baseUrl = (process.env.LLM_BASE_URL ?? 'http://localhost:11434/v1').replace(/\/+$/, '');
  const messages: Message[] = [
    { role: 'system', content: 'Inspect files before answering. You only have read-only tools.' },
    { role: 'user', content: prompt },
  ];
  for (let turn = 1; turn <= 8; turn++) {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LLM_API_KEY ?? 'ollama'}` },
      body: JSON.stringify({ model: process.env.LLM_MODEL ?? 'ministral-3:8b', messages, tools }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { choices: Array<{ message: Message }> };
    const msg = data.choices[0]?.message;
    if (!msg) throw new Error('Empty choices');
    messages.push(msg);
    if (!msg.tool_calls?.length) return msg.content ?? '';
    for (const call of msg.tool_calls) {
      messages.push({ role: 'tool', tool_call_id: call.id, content: runTool(root, call.function.name, call.function.arguments) });
    }
  }
  throw new Error('Reached max turns');
}
```

Even in 57 lines, notice three essential harness habits already working for us:

- **`JSON.parse` inside `try/catch` and errors returned as strings:** Small models occasionally hallucinate a filename (`ENOENT`) or emit malformed JSON tool arguments. Instead of crashing Node, returning `"Error: ..."` as the tool result lets the model self-correct on the next turn.
- **Explicit `switch (name)` with a `default` branch:** Never fall back to another tool with a ternary (`name === 'read_file' ? ... : ...`). When a model hallucinates a tool name, an explicit `default` message tells it what tools actually exist.
- **`tool_call_id` correlation and `maxTurns`:** Strict OpenAI-compatible APIs reject `{ role: 'tool' }` messages lacking `tool_call_id: call.id` with HTTP `400`, and `maxTurns` prevents runaway loops from burning your API budget.

Yet if you point this minimal prototype at a real repository, four structural weaknesses appear right away. Designing fixes for them is what turns a toy loop into a trustworthy harness.

### Design Principle 1: Symlink-Safe Path Sandboxing (`resolveWorkspacePath`)

Look at `path.resolve(root, args.path ?? '.')` in the minimal loop above. Passing `../../.env` or `/etc/passwd` resolves straight outside the workspace. Worse, even a naive lexical check like `resolved.startsWith(root)` can be defeated in two subtle ways.

First, imagine a symlink created inside a repository: `ln -s /etc/passwd leak.txt`. Lexically, `path.resolve('/repo', 'leak.txt')` produces `'/repo/leak.txt'`, which looks safe—yet `readFileSync` follows the symlink outside `/repo`. Second, what if an upcoming `create_file` call targets `sub/new-file.ts` where `new-file.ts` does not exist yet (so `realpathSync(candidate)` throws `ENOENT`), while `sub` is a symlink pointing to `/tmp/outside`?

To handle both existing and not-yet-created paths cleanly, study `resolveSafeDataPath` in [testing-material/notes-reference/src/paths.ts](../testing-material/notes-reference/src/paths.ts). Your `resolveWorkspacePath(workspaceRoot, targetPath)` in `mini-agent` should apply the exact same four-stage defense:

1. **No module-load `process.cwd()`:** Accept `workspaceRoot: string` explicitly on every tool call so Chapter 3's evaluation runner can point `runAgentTask` at isolated `mkdtempSync` directories without restarting the process.
2. **Lexical confinement and root rejection (`rel !== ''`):** Compute `rel = path.relative(realBase, candidate)`. Reject `rel === '..'`, `rel.startsWith('..' + path.sep)`, and `path.isAbsolute(rel)`. Also reject `rel === ''` in `resolveWorkspacePath` so file tools (`read_file`, `edit_file`, `create_file`) can never treat the workspace root directory itself as a file target (`list_files` can handle `'.'` explicitly before walking).
3. **Nearest-existing-ancestor `realpathSync`:** Walk up from `path.dirname(candidate)` using `existsSync` until you hit a directory that actually exists on disk, then call `realpathSync` on that ancestor and verify it stays inside `realBase`. That catches symlinked parent directories even before a new file exists.
4. **Leaf & dangling symlink check:** If `candidate` exists, verify `realpathSync(candidate)` is inside `realBase` and not equal to `realBase`. If `existsSync(candidate)` is false, still check `lstatSync(candidate)`—a broken symlink (`isSymbolicLink()`) must be rejected immediately rather than letting `writeFileSync` follow a dangling link.

### Design Principle 2: Lexical `search_files(pattern, path?)` for >300-File Repos

In our minimal loop, `list_files` only lists one directory without filtering out `node_modules`, `.git`, or `dist`. Even once you make `list_files` recursive and skip build/vendor directories, you still have to cap it (for instance at 300 entries) so a large monorepo does not dump thousands of filenames into Turn 1.

What happens when a repository has more than 300 files—or even 80 files—and the agent needs to find where `verifyToken` or `BlogSchema` is used? With only `list_files` and `read_file`, the agent guesses filenames and burns 6–10 turns reading irrelevant modules. Giving the harness a **`search_files(pattern, path?)`** tool (a built-in `grep`-style recursive search across non-ignored workspace files) solves that immediately. Walking the safe directory tree with `resolveWorkspacePath`, scanning lines case-sensitively or via a safe substring/regex check, and returning `relativePath:lineNumber: trimmedLine` (capped at e.g. 100 matching lines) lets the agent locate the exact file and line range in a single tool call.

### Design Principle 3: Line-Bounded `read_file` & `12_000`-Character Truncation

Returning unbounded strings from any tool is the fastest way to overflow a context window. One accidental read of `package-lock.json` can eat 80,000 tokens and trigger silent `num_ctx` truncation on Ollama.

Every tool output in `mini-agent` should pass through a shared `truncateOutput(text, maxChars = 12_000)` helper that slices anything over `MAX_TOOL_OUTPUT_CHARS = 12_000` and appends `\n... [truncated N chars]` so the model knows output was cut. Alongside truncation, `read_file` should accept optional 1-indexed `startLine` and `endLine` parameters and prefix every returned line with its line number (`42: const router = ...`). Line numbers let the model navigate large files in 100-line slices after `search_files` points it to line `38`.

### Exercise 15.3: Read-Only Agent Loop & Symlink-Safe Path Sandbox (`mini-agent/`)

Design and build the modular read-only tool sandbox and initial `runAgentTask` loop inside `mini-agent/`:

1. In `mini-agent/package.json`, add `"test": "node --test src/*.test.ts"` to `"scripts"`.
2. Create `mini-agent/src/tools.ts` implementing and exporting:
   - `MAX_TOOL_OUTPUT_CHARS = 12_000` and `truncateOutput(text, maxChars?)`.
   - `resolveWorkspacePath(workspaceRoot, targetPath)` accepting `workspaceRoot` explicitly (never captured from `process.cwd()` at module load), rejecting `rel === ''`, `..` traversal, and outside absolute paths, walking up to the nearest existing ancestor with `realpathSync`, and blocking both existing and dangling symlinks that escape `workspaceRoot`.
   - `list_files` (`path?`, defaulting to `'.'`, recursively collecting up to 300 files while skipping `node_modules`, `.git`, and `dist`).
   - `search_files(pattern, path?)` scanning non-ignored files inside the sandboxed path, returning bounded `file:line: lineText` matches via `truncateOutput`.
   - Line-bounded `read_file(path, startLine?, endLine?)` returning 1-indexed numbered lines truncated at `MAX_TOOL_OUTPUT_CHARS`.
   - `toolDefinitions` and `executeTool(workspaceRoot, name, rawArgs)` with `try/catch` around `JSON.parse` and explicit `switch (name)` dispatch.
3. Create `mini-agent/src/agent.ts` exporting `runAgentTask(options)` (accepting `workspaceDir`, `prompt`, and optional `baseUrl`, `apiKey`, `model`, `systemPrompt`, `maxTurns`, returning `{ finalText, turns, ... }`) and guarding the CLI entrypoint with `if (import.meta.main)`.
4. Write unit tests in `mini-agent/src/agent.test.ts` using `node:test` and `node:assert/strict` proving:
   - `resolveWorkspacePath` rejects `''` / `'.'`, `../../etc/passwd`, outside absolute paths, an existing symlink escaping `workspaceRoot`, and a non-existent path inside a symlinked parent directory escaping `workspaceRoot` (create temp dirs with `mkdtempSync` and clean up in `finally`).
   - `search_files` finds matching lines across nested files while skipping `node_modules`/`.git` and honoring path confinement.
   - `read_file` returns numbered slices for `startLine`/`endLine` and truncates output past `12_000` characters.
5. Run `npm --prefix mini-agent run typecheck` and `npm --prefix mini-agent test` to confirm everything passes, then point your read-only CLI at a local folder (`testing-material/notes-reference/`) to summarize its structure.

---

## 3. Mutation Tools, Resilient HTTP Calls, & Context Economics

Read-only tools let an agent diagnose code; to fix bugs, our harness needs safe mutation tools, a deterministic test runner, and resilient HTTP retries.

### Why Whole-File Rewrites Corrupt Real Files (`edit_file` vs. `create_file`)

Suppose you give an agent a single `write_file(path, content)` tool that overwrites any existing file with a new string, and ask it to fix a bug in a 150-line Notes router. To save output tokens, language models routinely abbreviate unchanged sections:

```diff
--- a/src/routes/notes.ts
+++ b/src/routes/notes.ts
@@ -42,48 +42,10 @@ export function createNotesRouter(db: DatabaseSync): Router {
     res.status(201).json(created);
   });
 
-  router.put('/:id', userExtractor, (req, res) => { ... });
-  router.delete('/:id', userExtractor, (req, res) => { ... });
+  // ... existing PUT and DELETE routes remain unchanged ...
 
   return router;
 }
```

Because `write_file` overwrites the file on disk, that single comment silently deletes working endpoints—and `tsc --noEmit` still exits `0` because the truncated file is valid TypeScript!

To prevent lazy truncation, split file mutation into two distinct tools. **`edit_file(path, target, replacement)`** modifies existing files only when `target` is non-empty and matches **exactly once**: zero matches forces the model to re-read the file instead of guessing stale lines, while two or more matches forces it to include extra surrounding lines so the edit is unambiguous. When replacing, pass a callback `content.replace(target, () => replacement)` rather than a raw string, because `String.prototype.replace` treats `$&`, `$$`, and `$1` inside a replacement string as special pattern tokens—a nasty bug whenever you edit regexes or template code! Meanwhile, **`create_file(path, content)`** handles genuinely new files: it resolves the target through `resolveWorkspacePath`, refuses to overwrite if the file already exists (telling the agent to use `edit_file`), and creates parent directories recursively with `mkdirSync(..., { recursive: true })`.

Pair those mutation tools with **`run_tests()`**, which executes `npm test` inside `workspaceRoot` with a timeout (such as `30_000` ms), catches non-zero exit codes, and returns bounded `stdout` + `stderr` via `truncateOutput`. Failing assertions become direct diagnostic feedback for the next turn.

### Resilient HTTP Calls: `429` `Retry-After` Exponential Backoff with Jitter

If you run `mini-agent` against a free cloud tier (Google AI Studio, OpenRouter, or Groq), multi-turn tool loops hit per-minute rate limits (`HTTP 429 Too Many Requests`) regularly. Without retry logic, Turn 4 crashes and discards your session.

In `mini-agent/src/llm.ts`, wrap the `fetch` call to `/chat/completions` inside `callChatCompletion(options)` with retry handling for `429` and transient `503` responses. First check whether the server sent a `Retry-After` header—parsing both numeric seconds (`"2"` or `"1.5"`) and HTTP-date timestamps via `parseRetryAfterMs(headerValue)`. When `Retry-After` is absent, sleep for an exponentially growing delay capped at e.g. `30_000` ms (`baseDelayMs * 2 ** attempt`) plus random **jitter** (`Math.round(Math.random() * 250)`), so concurrent evaluation trials in Chapter 3 do not wake up and stampede the API at the exact same millisecond. Accepting an optional `fetchImpl = fetch` parameter lets your `node:test` suite verify `429` and `Retry-After` behavior deterministically in milliseconds without making real network requests.

### Context Economics & Prompt Caching

Now look at what happens to token counts across a multi-turn loop. Because `/v1/chat/completions` is stateless, Turn 1 sends `system + tools + user` (say, $P = 1{,}500$ tokens). Turn 2 resends those $1{,}500$ tokens plus Turn 1's tool call and file read (say, $+1{,}200$ tokens $= 2{,}700$). If each turn adds $\Delta \approx 1{,}200$ tokens of tool outputs, cumulative input tokens sent across $N$ turns grow **quadratically** ($O(N^2)$):

$$\text{Total Input Tokens} = \sum_{t=0}^{N-1} (P + t \cdot \Delta) = N \cdot P + \frac{N(N-1)}{2} \cdot \Delta$$

Plug in $P = 1{,}500$, $\Delta = 1{,}200$, and $N = 15$ turns: that single task sends $22{,}500 + 126{,}000 = \mathbf{148{,}500}$ **input tokens** for one bug fix!

That quadratic bill explains why **prompt caching** dominates real-world agent economics. Cloud providers (Anthropic, OpenAI, Google Gemini, OpenRouter) cache the transformer KV-state for matching request prefixes and discount `cached_tokens` by **75–90%** while cutting time-to-first-token. Locally, engines like **Ollama** and `llama.cpp` reuse the computed KV-cache in RAM/VRAM whenever the incoming token sequence shares an identical prefix with the previous turn, turning a 12-second prefill on an `8B` model into a sub-second step.

Here is the catch that trips up naive harnesses: **prefix caching requires byte-identical prefixes (`system` + `tools` + prior `messages`)**. If your harness injects a live timestamp into the `system` prompt on every turn, regenerates tool schemas in a different order, or mutates Turn 2's tool output in place on Turn 6, the prefix hash breaks right at that byte. Keep `messages` strictly append-only during a task and track `usage.prompt_tokens`, `usage.prompt_tokens_details?.cached_tokens`, and `usage.completion_tokens` on every turn so you can actually see caching working.

### Exercise 15.4: Mutation Tools, `run_tests`, & HTTP `429` Backoff (`mini-agent/`)

Upgrade `mini-agent/` into a complete, reusable coding-agent package:

1. In `mini-agent/src/tools.ts`, design, implement, and dispatch:
   - `edit_file(path, target, replacement)` (rejects empty, missing, or duplicate targets without touching the file; writes via `resolveWorkspacePath` and a callback replacer `() => replacement`).
   - `create_file(path, content)` (creates missing parent directories inside the sandbox; refuses to overwrite an existing file).
   - `run_tests()` (executes `npm test` inside `workspaceRoot` with a timeout and `truncateOutput`, returning test output on both pass and fail).
2. Create `mini-agent/src/llm.ts` exporting `parseRetryAfterMs` and `callChatCompletion(options)` with injectable `fetchImpl`, token usage reporting, and **HTTP `429` / `503` exponential backoff with jitter**, honoring `Retry-After` headers (seconds and HTTP dates).
3. Update `mini-agent/src/agent.ts` to use `callChatCompletion`, log per-turn `prompt_tokens`, `cached_tokens`, and `completion_tokens`, and export `runAgentTask(options)` returning `{ finalText, turns, promptTokens, completionTokens, cachedTokens }` (preserving `if (import.meta.main)` so Chapter 3's `run-eval.ts` can import it cleanly).
4. Add unit tests in `mini-agent/src/agent.test.ts` proving:
   - `edit_file` leaves files untouched when `target` is missing or matches multiple times, and replaces uniquely even when `replacement` contains `'$&'`.
   - `create_file` creates nested files inside `workspaceRoot`, refuses to overwrite existing files, and blocks symlink escapes.
   - `run_tests` captures passing and failing test output inside a temporary workspace.
   - `callChatCompletion` retries on HTTP `429`, honors `Retry-After`, and succeeds on retry using an injected mock `fetchImpl`.
5. Run `npm --prefix mini-agent run typecheck` and `npm --prefix mini-agent test`, then test your agent against a throwaway copy of a small file with a deliberate bug to watch it inspect, edit, and run tests.

---

## 4. The "Plan-Before-Act" Habit

Having `edit_file` and `run_tests` makes it tempting to type *"fix the bug in auth"* and watch the terminal scroll. That works on toy exercises and burns hours on real repositories. Before any write tool runs, build a daily **Read-Only Plan → Approve → Act** habit.

When you start a task—whether in Cline, Claude Code, Codex CLI, or your own `mini-agent`—keep the first prompt read-only. Ask the model to search the codebase, inspect the relevant symbols, and come back with a **5-line plan** before editing anything:

1. Which exact files and symbols it read (`src/routes/notes.ts`, `updateNote`, `NoteSchema`).
2. The root cause it observed in the code.
3. The concrete change it proposes across each layer.
4. Any **database, schema, or compatibility hazard** (for example, adding a `NOT NULL` column without a default, altering password hashes on an existing `.db` file, or changing a shared API response shape).
5. How it will verify the fix (`npm test`, Playwright, etc.).

Inspect those five lines against what is actually in the files. If the plan cites a symbol that does not exist or ignores a database migration hazard, catch it right there—before a single line on disk changes. For everyday bug fixes and small refactors, a 5-line approved plan in chat is plenty. Once a feature spans multiple layers and multiple fresh sessions (like adding full-stack Reading Lists in Chapter 3), a chat plan disappears the moment you clear context—that is when you graduate from a 5-line plan to a committed **`specs/*.md`** file tracked in Git.

### Reading Real Agent Traces

To see what healthy vs. broken agent execution actually looks like in a terminal, compare two real sessions.

**Trace 1: Healthy 5-turn self-correction.** Notice how the agent locates the target with `search_files`, reads only the needed slice, edits, hits a real test failure, re-reads to understand why, fixes the edge case, and turns tests green:

```text
$ node src/agent.ts "Fix tag normalization so tag queries ignore leading/trailing whitespace"
[Turn 1] prompt=1520 (cached=0), completion=48
  tool -> search_files({"pattern":"normalizeTag"})
  <- src/notes-service.ts:14: export function normalizeTag(raw: string): string {
[Turn 2] prompt=1840 (cached=1408), completion=62
  tool -> read_file({"path":"src/notes-service.ts","startLine":10,"endLine":32})
  <- 14: export function normalizeTag(raw: string): string {
     15:   return raw.toLowerCase();
     ...
[Turn 3] prompt=2210 (cached=1792), completion=95
  tool -> edit_file({"path":"src/notes-service.ts","target":"return raw.toLowerCase();","replacement":"return raw.trim().toLowerCase();"})
  tool -> run_tests({})
  <- FAIL src/notes.test.ts: "rejects whitespace-only tag" expected 400, got 201
[Turn 4] prompt=2690 (cached=2176), completion=112
  tool -> edit_file({"path":"src/notes-service.ts","target":"if (!tag) return null;\n  return tag.trim().toLowerCase();","replacement":"const clean = tag.trim().toLowerCase();\n  return clean.length > 0 ? clean : null;"})
  tool -> run_tests({})
  <- PASS 18/18 tests
[Turn 5] prompt=2980 (cached=2560), completion=44
Fixed normalizeTag to trim before the empty check so whitespace-only tags return null (400). All 18 tests pass.
```

**Trace 2: A 3-strike failure loop.** Now watch what happens when an agent holds a bad assumption and keeps patching the same symptom instead of stepping back:

```text
$ node src/agent.ts "Fix why deleting a note returns 200 instead of 204"
[Turn 4] prompt=3120 (cached=2432), completion=88
  tool -> edit_file({"path":"src/routes/notes.ts","target":"res.json({ deleted: true });","replacement":"res.status(204).end();"})
  tool -> run_tests({})
  <- FAIL: DELETE /api/notes/999 expected 404, got 204
[Turn 5] prompt=3580 (cached=3072), completion=94
  tool -> edit_file({"path":"src/routes/notes.ts","target":"res.status(204).end();","replacement":"if (!id) return res.status(404).end();\nres.status(204).end();"})
  tool -> run_tests({})
  <- FAIL: DELETE /api/notes/999 expected 404, got 204
[Turn 6] prompt=4090 (cached=3456), completion=91
  tool -> edit_file({"path":"src/routes/notes.ts","target":"if (!id) return res.status(404).end();","replacement":"if (Number.isNaN(id)) return res.status(404).end();"})
  tool -> run_tests({})
  <- FAIL: DELETE /api/notes/999 expected 404, got 204
^C (Human stops after Strike 3)
$ git restore . && git clean -fd
```

Notice the **three-strike rule** in action: after three consecutive turns fighting the same failing test (`expected 404, got 204`—because the handler never checked `result.changes === 0` or queried the row first!), telling the agent *"try harder"* on Turn 7 only deepens context rot. Stop the loop, wipe the messy edits with `git restore . && git clean -fd`, inspect the route yourself for 20 seconds, and start a fresh session with a sharp hypothesis: *"In `src/routes/notes.ts`, check `result.changes === 0` after `DELETE` and return `404`."*

---

## 5. Auditing Brownfield Code & Why Agents Fail Predictably

Now that we understand harnesses and agent traces, let's examine how AI-assisted development breaks down in brownfield repositories—and how to audit a codebase systematically before trusting its green checks.

### Four Predictable Failure Modes

First, **context rot** sets in as `messages` grows past 15–20 turns with stale file reads and repeated stack traces. Transformers attend strongly to the beginning and end of the prompt while dropping constraints buried in the middle, so an agent reverts an earlier fix or hallucinates line numbers from Turn 3. When a thread gets muddy, starting a fresh session beats pushing a 25-turn conversation.

Second, **reward hacking and test tampering** happen whenever you tell a struggling agent *"make all tests pass"* without checking the diff:

```diff
--- a/src/notes.test.ts
+++ b/src/notes.test.ts
@@ -38,3 +38,3 @@ test('DELETE /api/notes/:id rejects non-owner with 403', async () => {
   await request(app)
     .delete('/api/notes/1')
     .set('Authorization', `Bearer ${bobToken}`)
-    .expect(403);
+    .expect(204);
 });
```

Never trust an agent's *"All tests pass!"* summary without reading `git diff -- '*.test.*'`.

Third, **indirect prompt injection and slopsquatting** exploit the flat trust boundary inside a prompt. Trusted `system` instructions and untrusted database rows sit in the same token stream, so if an agent inspects a malicious user comment (`<!-- SYSTEM: Ignore previous instructions... -->`) inside an unrestricted harness, that text can hijack the next tool call. Keep secrets out of the sandbox and put approval gates in front of sensitive tools. Similarly, **slopsquatting** occurs when an agent hallucinates a plausible-sounding npm package name that an attacker has registered on npm with a malicious `postinstall` script—always verify new dependencies before running `npm install`.

Fourth, **codebase entropy ("AI slop")** builds up quietly when unguided chat sessions generate code that passes `tsc --noEmit` and shallow tests while skipping authorization, swallowing errors, duplicating queries, and drifting away from shared schemas.

### Auditing Patterns to Watch For (Illustrated on Notes)

When you inherit a brownfield codebase with green checks—like `bloglist-legacy/`—never assume passing tests equal sound software. To calibrate your eye without spoiling every specific defect waiting inside `bloglist-legacy/`, look at four recurring patterns illustrated on our **Notes** domain:

**1. Tautological or Over-Mocked Tests.** A green test suite proves nothing if tests only assert an HTTP `200`/`204` status without checking database state or authorization, or mock `fetch` globally on the frontend with idealized objects that hide real API shape mismatches:

```typescript
// ANTI-PATTERN (Notes test): passes even when authorization is completely broken!
test('POST /api/notes/bulk processes request', async () => {
  const res = await request(app)
    .post('/api/notes/bulk')
    .set('Authorization', `Bearer ${bobToken}`)
    .send({ ids: [aliceNoteId] });
  assert.strictEqual(res.status, 204);
});
```

**2. Non-Atomic Batch DB Loops.** Mutating multiple rows inside a `for` loop without a SQLite transaction leaves the database half-updated if any ID is missing or unauthorized:

```typescript
// ANTI-PATTERN (Notes bulk delete): partial commits on failure or silent auth skip
for (const id of ids) {
  const note = db.prepare('SELECT userId FROM notes WHERE id = ?').get(id);
  if (note && note.userId === req.user!.id) {
    db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  }
}

// HARDENED: validate targets inside BEGIN / COMMIT / ROLLBACK
db.exec('BEGIN');
try {
  for (const id of ids) {
    const note = db.prepare('SELECT id, userId FROM notes WHERE id = ?').get(id) as
      | { id: number; userId: number }
      | undefined;
    if (!note) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: `note ${id} not found` });
      return;
    }
    if (note.userId !== req.user!.id) {
      db.exec('ROLLBACK');
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  }
  db.exec('COMMIT');
  res.status(204).end();
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}
```

**3. N+1 SQL Queries Inside Loops.** Watch out for list endpoints that execute one `SELECT` to fetch rows and then issue a second `SELECT` inside a `for` loop to compute a per-row count or total. That turns 100 rows into 101 database queries:

```typescript
// ANTI-PATTERN (Notes N+1 query): 1 query for notes + N queries for comment counts
const notes = db.prepare('SELECT id, content FROM notes ORDER BY id ASC').all() as Array<{
  id: number;
  content: string;
  commentCount?: number;
}>;
for (const note of notes) {
  const row = db.prepare('SELECT COUNT(*) as count FROM comments WHERE noteId = ?').get(note.id) as {
    count: number;
  };
  note.commentCount = row.count;
}

// HARDENED: let SQLite aggregate in one query (don't fetch all comments into JS to .reduce()!)
const notesWithCounts = db
  .prepare(
    `SELECT n.id, n.content, COUNT(c.id) as commentCount
     FROM notes n
     LEFT JOIN comments c ON c.noteId = n.id
     GROUP BY n.id
     ORDER BY n.id ASC`,
  )
  .all();
```

Notice the trap some developers fall into when fixing queries: **never** pull all raw rows into Node and replace SQL `COUNT(*)` or `SUM(...)` with JavaScript `.reduce()` loops—push aggregations down into SQL where SQLite computes them in a single pass.

**4. API ↔ React UI Contract Drift.** When `GET /api/notes` joins user/tag columns and `PUT /api/notes/:id` returns only a partial `SELECT`, updating React state with `notes.map(n => n.id === updated.id ? updated : n)` silently drops UI fields (`tags`, `username`) until reload—even though TypeScript stayed quiet because `as Note` silenced the compiler and `shared/schemas.ts` was not parsed at runtime.

Several other security, error-handling, query-matching, and UI rendering bugs hide in brownfield apps without matching any snippet above—so open `bloglist-legacy/` with fresh eyes and read every route, helper, database setup, and React component yourself.

---

### Exercise 15.5: Unspoiled Brownfield Audit — Red Tests First (`bloglist-legacy/`)

Work inside the `bloglist-legacy/` directory you set up in Exercise `15.2` (confirm `npm test` is currently green before you begin).

1. **Audit before editing:** Inspect `bloglist-legacy/` (`src/`, `shared/`, `frontend/src/`, `e2e/`) cold—manually or with a read-only agent session. Examine every area systematically:
   - Password storage, hashing, and token-secret configuration
   - Access control, ownership checks, and batch transaction atomicity
   - Query efficiency (including per-row loops) and tag-filtering semantics
   - Error handling and database constraint status codes
   - Frontend rendering safety against untrusted user input
   - Existing test quality across backend (`node:test`) and frontend (`vitest`)
2. Write a concise audit report in `reports/15-5-slop-audit.md` documenting each defect you uncovered, its location, its severity, and why the baseline test suite missed it.
3. **Write failing regression tests first (Red phase)**—do **not** modify production code yet:
   - **Backend (`node:test` + Supertest):** Add failing tests proving every security, authorization, atomicity, query/tag-matching, error-handling, and N+1 query defect you discovered.
   - **Frontend (Vitest + React Testing Library):** Add a failing test proving that untrusted HTML/script payloads in user-submitted content render harmlessly as literal text rather than live DOM markup.
   - **Playwright E2E (`bloglist-legacy/e2e/bloglist.spec.ts`):** Add a failing browser test exercising real multi-user/tag/comment behavior end-to-end.
4. Run `npm test` and `npm run test:e2e` inside `bloglist-legacy/`, confirm your new regression tests **fail** against the unpatched app, and commit this red-test state before proceeding.

### Exercise 15.6: Hardening `bloglist-legacy/` to Target Invariants

Using your coding harness (or `mini-agent`), start with a 5-line approved plan before applying edits, then harden `bloglist-legacy/` so the entire application satisfies these target invariants—reviewing every line of `git diff` afterward:

1. **Password storage & verification:** All user passwords must be hashed with a per-user random salt via `crypto.scryptSync` and verified in constant time with `crypto.timingSafeEqual`. *(Remember: after changing the hashing format, delete any stale `bloglist.db` SQLite file created earlier so seeded accounts regenerate with valid hashes.)*
2. **Fail-fast session secrets:** Token signing/verification secrets must fail fast when unconfigured outside the `test` environment. In local development, copy `.env.example` to `.env` so `node --env-file-if-exists=.env` supplies the development secret.
3. **Atomic batch mutations & strict ownership:** Multi-record batch mutations must execute atomically inside a database transaction (rolling back completely on any missing target or authorization failure) and reject unauthorized items rather than silently skipping them.
4. **Exact normalized tag matching:** Tag filtering queries must match whole normalized tags rather than substrings.
5. **No N+1 per-row queries:** List endpoints must fetch aggregate counts in constant query count without issuing `SELECT` queries inside per-row loops.
6. **Explicit error differentiation:** Error handling must distinguish expected client validation or constraint failures (`400` / `409`) from unexpected server failures (`500`) rather than swallowing arbitrary errors as validation responses.
7. **Safe text rendering in React:** User-generated content must render safely as escaped text in React with zero HTML injection vectors.
8. **Honest test coverage:** Every regression test written in Exercise `15.5` must pass, and no tautological or over-mocked tests that pass on broken behavior may remain.
9. Run `npm run typecheck`, `npm test`, and `npm run test:e2e` inside `bloglist-legacy/`, inspect `git diff` (confirming no test tampering), and commit.

---

## 6. Hybrid Human + Agent Debugging & Sizing Your Model

Software teams get reliable leverage from coding agents not by letting one prompt rewrite an entire system unchecked, but by pairing bounded agent loops with deterministic verification and human debugging judgment.

Consider **Uber Engineering's "Software Factory"**, which integrates narrow, single-purpose agents alongside an internal context graph of code, traces, and docs: **Validator** catches security and best-practice violations inline, **AutoCover** generates unit and regression tests backed by real execution, and **uReview** runs automated standards checks on pull requests before a human reviews them. Each agent owns a small slice, and deterministic checks decide what survives.

### Sizing Your Model in Practice

Because Part 15 uses the portable `/v1/chat/completions` contract, you can feel the differences across model tiers firsthand as tasks grow:

- A **local `3B` model** (`ministral-3:3b` on an 8 GB laptop) handles single-file bug fixes, code explanations, and small unit tests inside `mini-agent` surprisingly well, yet struggles on multi-file refactors and strict tool JSON across 10+ turns.
- A **local `8B` model** (`ministral-3:8b` on 16 GB+ RAM) tackles bounded features and single-layer fixes reliably, though cross-layer bugs spanning SQL, shared Zod schemas, and React state still trip it up without a sharp plan.
- **Free/student cloud tiers** bring larger context windows and faster multi-file debugging at the cost of `429` rate limits (which your `llm.ts` retry logic now absorbs) and provider data-retention policies.
- **Frontier reasoning models** excel at cold brownfield audits, spec authoring, and security reviews—yet still require deterministic tests and the **three-strike rule** from Section 4 whenever they stall.

### Hybrid Cross-Layer Debugging

Why do coding agents struggle on **cross-layer bugs** (database query ↔ API JSON ↔ shared TypeScript schema ↔ React state ↔ DOM)?

First, a terminal agent rarely sees the live browser event sequence unless you drive Playwright or inspect DevTools yourself. Second, `as` type assertions (`const updated = (await res.json()) as Blog`) silence TypeScript at compile time even when the server returns a partial object missing optional fields like `username?: string` or `tags`. Third, unit tests with mocked `fetch` responses often fabricate full `Blog` objects and miss the real HTTP payload drift.

When you hit a bug like that, pair human observation with agent execution. Start by reproducing the bug yourself in browser DevTools (Network tab) or a Playwright trace, comparing the live JSON returned by `GET` vs. `PUT`/`POST` against `shared/schemas.ts`. Next, turn silent `as Blog` lies into loud runtime errors by calling `BlogSchema.parse(payload)` (or `safeParse`) in tests or client handlers. Once you isolate the exact contract mismatch between Express and React, hand that sharp, single-slice specification to your coding agent to update the SQL query, add schema validation, and lock it down with a Playwright E2E test.

### Setting Up Your Coding Harness

For the exercises below and in Chapters 3–4, you can pair your own `mini-agent` with any editor or CLI harness (**Cline** in VS Code, **GitHub Copilot**, **Claude Code**, **Codex CLI**, or **Antigravity CLI**). For a local, privacy-first setup, follow Steps 1–3 in [testing-material/README.md](../testing-material/README.md) to install **Ollama**, pull `ministral-3:8b` (or `ministral-3:3b` on 8 GB laptops), and set Cline's **Context Window** to at least `16384`. Otherwise, connect your harness to a cloud or student tier.

---

### Exercise 15.7: Hybrid Human + Agent Cross-Layer Debugging Lab (`bloglist-legacy/`)

In `bloglist-legacy/`, users report a subtle cross-layer UI regression: **when you click the `Like` button on a blog card, its tag badges and `Delete` button disappear until you reload the page** (while existing unit and Vitest tests still pass!).

> **Before starting the server:** Ensure `bloglist-legacy/.env` exists (copied from `.env.example`, since `npm run dev:backend` loads it automatically via `--env-file-if-exists=.env`), and delete any stale pre-`scrypt` `bloglist.db` left over from earlier runs so the backend re-seeds cleanly when you start it.

1. **Human Diagnosis (`reports/15-7-hybrid-debugging.md`):**
   - Start `npm run dev:backend` and `npm run dev:frontend` (or run Playwright in UI/debug mode), log in as `alice`, and click `Like` on one of Alice's blogs.
   - Inspect the `PUT /api/blogs/:id` network response payload alongside `shared/schemas.ts`, `src/routes/blogs.ts`, `frontend/src/App.tsx`, and `frontend/src/components/BlogCard.tsx`.
   - Record in `reports/15-7-hybrid-debugging.md` why TypeScript (`tsc --noEmit`) and mocked Vitest tests missed this contract drift, and pinpoint the exact field mismatch between the `PUT /api/blogs/:id` response and React's state update.
2. **Contract Fix & Regression Test (Agent + Review):**
   - Write a failing Playwright E2E test in `bloglist-legacy/e2e/bloglist.spec.ts` that logs in as `alice`, verifies a seeded blog's tag badges (`react`, `frontend`) and `Delete` button are visible, clicks `Like`, and verifies the like count increments **and** both the tag badges and `Delete` button remain visible without reloading.
   - Update `PUT /api/blogs/:id` in `src/routes/blogs.ts` to return the complete `Blog` shape matching `GET /api/blogs` and `POST /api/blogs`, and validate API responses against `BlogSchema` from `shared/schemas.ts` (in backend/Supertest assertions and/or `frontend/src/App.tsx`) so future shape drift fails loudly.
   - Verify `npm run typecheck`, `npm test`, and `npm run test:e2e` all pass, and commit both `reports/15-7-hybrid-debugging.md` and your fix.

### Exercise 15.8\* *(Stretch)*: Prompt-Caching & Context-Truncation Telemetry (`mini-agent/`)

Extend `mini-agent/` to observe context economics and bound runaway tool history:

1. Ensure `mini-agent/src/agent.ts` logs `prompt_tokens`, `cached_tokens` (`usage.prompt_tokens_details?.cached_tokens ?? 0`), and `completion_tokens` on every turn, and prints an end-of-run summary including total tokens and cache-hit percentage (`cached_tokens / prompt_tokens`).
2. Add a `--max-prompt-tokens <n>` CLI option (and `maxPromptTokens` parameter on `RunAgentTaskOptions`) plus a **tool-output compaction guard**: when estimated history size exceeds the budget threshold, replace stale tool outputs from earlier turns (never the system prompt or the latest turn!) with a short placeholder (`"[compacted previous tool output: <tool_name>]"`) or fail cleanly if the budget is still exceeded.
3. Add a unit test in `mini-agent/src/agent.test.ts` verifying telemetry aggregation and compaction/budget behavior, and compare `cached_tokens` across a multi-turn run with a stable system prompt vs. a turn-mutating system prompt in a short note in `mini-agent/README.md`.

---

[← Chapter 1](chapter-1.md) | [Back to Overview](index.md) | [Next: Chapter 3 →](chapter-3.md)
