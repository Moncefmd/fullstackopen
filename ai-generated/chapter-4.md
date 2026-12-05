---
layout: default
title: "Chapter 4: Spec-Driven Development and Multi-Agent Workflows"
---

# Chapter 4: Spec-Driven Development and Multi-Agent Workflows

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md) | [Next: Chapter 5 →](chapter-5.md)

---

In Chapter 3, we wrapped `bloglist-legacy/` in a non-root Dev Container, a concise `AGENTS.md`, a verify skill, and `guard-agent.ts`. Those guardrails stop an agent from leaking `.env` files, sneaking `any` past the linter, or quietly editing tests to turn a failing build green.

Yet even in a well-guarded repository, two everyday problems still trip teams up. First, handing an agent a vague one-sentence feature request (*"let users tag notes and preview deleting old ones"*) produces a sprawling diff full of unrequested design guesses. Second, running an entire task inside a single agent session means every file read and every draft edit accumulates inside one giant `messages` array—causing context rot while exploring, and rubber-stamped reviews when you ask that same session to critique its own code.

In this chapter, we solve both problems cleanly: first with **ambiguity discovery and plain-Markdown specs**, and then by building **two real programmatic subagents in TypeScript** on top of `mini-agent`'s `runAgentTask` loop from Chapter 2.

## Learning Objectives

After completing this chapter, you will be able to:

1. Run a read-only ambiguity-interview prompt to surface hidden design questions before writing code, and capture explicit decisions in a concise plain-Markdown spec (`specs/`).
2. Implement a full-stack feature in small, fresh-session vertical slices (`<300` LOC) anchored by shared Zod schemas (`shared/schemas.ts`).
3. Build programmatic context-isolated subagents in TypeScript: a read-only explorer tool (`delegate_research` / `delegate_explore`) that keeps raw file reads out of the parent `messages` array, and a zero-history adversarial diff reviewer (`review-diff.ts`).

---

## 1. Ambiguity Discovery & Plain-Markdown Specs

Let's see what happens when you hand a coding agent an underspecified one-sentence request on our *Notes* app:

> *"Let users tag notes and preview deleting old ones."*

Because the prompt leaves every edge case open, the agent guesses at every fork in the road. Five turns later, `git diff --stat` looks like this:

```text
$ git diff --stat
 src/app.ts           |  64 +++++++++++++++++++++++
 src/notes-service.ts |  91 ++++++++++++++++++++++++++++++--
 src/cli.ts           |  58 ++++++++++++++++++++
 src/tags-router.ts   |  49 +++++++++++++++++
 src/cleanup-cron.ts  |  42 ++++++++++++++
 src/notes.test.ts    |  31 ++++++++++-
 6 files changed, 326 insertions(+), 9 deletions(-)
```

It invented a background cleanup cron job nobody asked for, added a separate `/api/tags` router, matched tags with substring `.includes()` so `"mcp"` matched `"mcp-http"`, and returned `200 OK` when previewing deletion of a nonexistent note ID.

### Running an ambiguity-interview first

Before writing a spec or generating code, spend two minutes on a **read-only ambiguity-interview prompt**:

```text
Read the repository structure and src/notes-service.ts. Do NOT edit any files.
A stakeholder asked: "Let users tag notes and preview deleting old ones."
List the 4 most important design ambiguities we must decide before writing code.
```

Instead of guessing silently, the agent surfaces the exact decisions you actually need to make:

```text
1. Tag normalization & matching: Should tags be lowercased and deduplicated, and should filtering by "mcp" match only exact tag "mcp" or also "mcp-http"?
2. Dry-run delete contract: Should previewing a delete return the note object with `{ deleted: false, dryRun: true, note }`, or only a boolean?
3. Missing IDs & invalid input: What should happen when deleting/previewing an unknown ID or passing empty/whitespace tags?
4. Scope boundary (Non-Goals): Are we adding a background cleanup scheduler or new HTTP routes, or only extending NotesService + existing adapters?
```

Now *you* make those four calls—not the model mid-edit.

### Building `specs/add-note-tags.md` incrementally

You do not need a heavy project-management tool to record those answers. A 35-to-60-line plain-Markdown spec committed under `specs/` constrains the solution space completely.

Start with **Why** and **Non-Goals**. The **Why** keeps the model oriented on the user problem; **Non-Goals** draw a hard fence so eager agents do not invent cron jobs or touch unrelated tables:

```markdown
# Spec: Note Tags & Dry-Run Deletion

## Why
Users and coding agents need to filter notes by exact tag and safely preview deletions without mutating stored data.

## Non-Goals
- Do not add a background scheduler or automatic expiration job.
- Do not add a separate `/api/tags` endpoint or alter existing note ID formats.
```

Next, lock down the **Data Model** and concrete **`WHEN` / `THEN` Scenarios** (each scenario maps straight to a `node:test` assertion):

````markdown
## Data Model
```ts
Note {
  id: string;
  content: string;       // non-empty trimmed string
  important: boolean;
  tags: string[];        // normalized lowercase, trimmed, deduplicated
  createdAt: string;     // ISO-8601 timestamp
}
```

## Scenarios

### Requirement: Exact case-insensitive tag filtering
- **WHEN** `list({ tag: "mcp" })` is called on notes tagged `["mcp", "cli"]` and `["mcp-http"]`
- **THEN** only the note with exact tag `"mcp"` is returned

### Requirement: Safe dry-run deletion
- **WHEN** `delete(id, { dryRun: true })` is called with an existing note ID
- **THEN** the service returns `{ deleted: false, dryRun: true, note }` without removing the note from storage
````

Finally, for any HTTP or multi-user feature, add a small **Error & Authorization Matrix** so status codes are never left to chance:

```markdown
## Error & Status Matrix
| Operation | Invalid input | Unknown ID | Unauthorized | Success |
| :--- | :--- | :--- | :--- | :--- |
| `list({ tag })` | `400` | N/A | N/A | `200` (exact tag match) |
| `delete(id, { dryRun: true })` | `400` | `404` | `401` / `403` | `200` (`deleted: false`) |
| `delete(id)` | `400` | `404` | `401` / `403` | `200` (`deleted: true`) |
```

You can inspect the final runnable *Notes* implementation built from this spec in [`testing-material/notes-reference/`](../testing-material/notes-reference/) (including its concise [`specs/add-note-tags.md`](../testing-material/notes-reference/specs/add-note-tags.md)).

When you move from spec to implementation, keep each slice small—under **300 LOC** excluding lockfiles—and start a **fresh agent session** for each slice. In a full-stack repo like `bloglist-legacy/`, `shared/schemas.ts` acts as the hinge on disk: once your backend slice commits the Zod schemas and routes and passes `npm run verify`, a fresh frontend session reads `specs/`, `AGENTS.md`, and `shared/schemas.ts` and builds the React UI against exact types instead of stale chat memory.

---

## 2. Real Multi-Agent Workflows: Programmatic Subagents & Context Isolation

In Chapter 2, you built `mini-agent/` and saw that an LLM is stateless: on every turn, your harness resends the entire `messages` array. That design has a subtle side effect as tasks grow.

Suppose your parent coding agent needs to answer one quick question before editing a route: *"How does this repository format validation errors across routes and middleware?"* To answer that, the agent runs `search_files` and calls `read_file` on six different files. Even though the final answer is two sentences long, all **8,000 tokens** of raw file contents stay pinned inside the parent's `messages` array for the rest of the session—burning tokens on every future turn and drowning out your actual spec.

The exact same context problem hits code review. If you finish a 20-turn coding session and ask that same session *"review your own diff"*, its `messages` array is packed with its own earlier reasoning. It already rationalized every shortcut it took, so it happily replies *"Looks great!"*

**Subagents** solve both problems with one simple idea: **context isolation**. Instead of cramming everything into one `messages` array, we spawn a second, isolated `runAgentTask` call with a **fresh empty `messages` array** and a **narrower toolset**, and return only its compact conclusion.

```text
Parent Agent (full edit + test tools)
  │  messages: [system, user, ..., tool_call: delegate_research("How are errors formatted?")]
  │
  ├──► Child Explorer Subagent (FRESH empty messages[], read-only tools ONLY)
  │       Turn 1: search_files("errorHandler")   -> 400 tokens
  │       Turn 2: read_file("src/middleware.ts") -> 3,200 tokens
  │       Turn 3: read_file("src/routes/...")    -> 4,400 tokens
  │       Turn 4: finalText (120-token summary)
  │                                               (child messages[] discarded!)
  ◄── tool result: "Validation errors return 400 { error: string } via errorHandler in src/middleware.ts:18."
```

Notice what happened to those 8,000 tokens of raw file reads: they lived inside the child subagent and were garbage-collected the moment the child returned its 120-token summary.

Let's build **two real multi-agent tools** incrementally in TypeScript on top of `mini-agent`'s `runAgentTask` from Chapter 2.

### Mechanism 1: Read-Only Explorer Subagent (`delegate_research`)

First, let's make two small upgrades to `runAgentTask` in `mini-agent/src/agent.ts` so a caller can override `tools` and `systemPrompt`, and so tool execution can be `async` (since a tool that invokes `runAgentTask` returns a `Promise<string>`):

```typescript
// mini-agent/src/agent.ts
export interface RunAgentOptions {
  workspaceDir: string;
  prompt: string;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  maxTurns?: number;
  fetch?: typeof fetch;
  // highlight-start
  systemPrompt?: string;
  tools?: ToolDefinition[];
  executeToolFn?: (name: string, rawArgs: string) => Promise<string> | string;
  // highlight-end
}
```

Inside the loop, pass `activeTools` (`options.tools ?? toolDefinitions`) to the API request and `await` tool execution:

```typescript
// mini-agent/src/agent.ts
// highlight-start
const activeTools = options.tools ?? toolDefinitions;
const runTool =
  options.executeToolFn ??
  ((name: string, rawArgs: string) => executeTool(workspaceRoot, name, rawArgs));
// highlight-end

const messages: Message[] = [
  { role: 'system', content: options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT },
  { role: 'user', content: options.prompt },
];

for (let turn = 1; turn <= maxTurns; turn++) {
  const res = await fetchImpl(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    // highlight-line
    body: JSON.stringify({ model, messages, tools: activeTools }),
  });
  // ... parse msg, push normalized assistant message ...
  for (const call of msg.tool_calls) {
    let output: string;
    try {
      // highlight-line
      output = await runTool(call.function.name, call.function.arguments);
    } catch (err) {
      output = `Error: ${err instanceof Error ? err.message : String(err)}`;
    }
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }
}
```

Now we define a strictly read-only tool subset (`search_files` and `read_file` only—no `edit_file`, no `run_tests`, and no recursive `delegate_research` so subagents cannot spawn infinite nested subagents) and add `delegate_research`:

```typescript
// mini-agent/src/tools.ts
// highlight-start
export const readOnlyToolDefinitions = toolDefinitions.filter(
  (tool) => tool.function.name === 'search_files' || tool.function.name === 'read_file',
);

export const delegateResearchDefinition: ToolDefinition = {
  type: 'function',
  function: {
    name: 'delegate_research',
    description: 'Spawn an isolated read-only subagent to search and read files and return a concise summary.',
    parameters: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'Specific codebase question to investigate.' },
      },
      required: ['question'],
    },
  },
};
// highlight-end
```

When the parent agent calls `delegate_research`, our handler spawns `runAgentTask` with a **fresh empty `messages` array**, `readOnlyToolDefinitions`, and a tight `maxTurns: 5` budget, returning only `child.finalText`:

```typescript
// highlight-start
async function runDelegateResearch(
  question: string,
  parentOptions: RunAgentOptions,
): Promise<string> {
  const child = await runAgentTask({
    ...parentOptions,
    prompt: question,
    systemPrompt:
      'You are a read-only codebase explorer. Use search_files and read_file to answer concisely with file paths and line numbers. Do not propose edits.',
    tools: readOnlyToolDefinitions,
    executeToolFn: (name, rawArgs) => {
      if (name !== 'search_files' && name !== 'read_file') {
        throw new Error(`Tool not allowed in read-only subagent: ${name}`);
      }
      return executeTool(parentOptions.workspaceDir, name, rawArgs);
    },
    maxTurns: 5,
  });
  return truncateOutput(child.finalText);
}
// highlight-end
```

Notice how easy this is to verify deterministically in a unit test! If you pass a mocked `fetch` into `runAgentTask` that records every outgoing request body, you can assert directly that:
1. The child request only receives `search_files` and `read_file` in `body.tools`.
2. When the child calls `read_file`, that raw file content appears in the child's Turn 2 `messages`—and **never** appears in the parent's Turn 2 `messages`, which receives only the child's compact `finalText`.

### Mechanism 2: Adversarial Fresh-Context Diff Reviewer (`review-notes-diff.ts`)

Our second subagent pattern applies context isolation to **code review**. Instead of asking the coding session to review its own work, we write a ~35-line standalone script that gathers `git diff main...HEAD` and `specs/add-note-tags.md` from disk and feeds them to a **zero-history, read-only reviewer**.

First, capture the diff and spec safely with `execFileSync` (no shell interpolation):

```typescript
// scripts/review-notes-diff.ts
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { z } from 'zod';

const spec = readFileSync('specs/add-note-tags.md', 'utf8');
const diff = execFileSync('git', ['diff', 'main...HEAD'], { encoding: 'utf8' });

if (!diff.trim()) {
  console.log('No diff against main; nothing to review.');
  process.exit(0);
}
```

Next, define a strict Zod schema for findings so the reviewer must return concrete `{ severity, file, specViolation }` items rather than vague praise, and send a single zero-history request to your OpenAI-compatible endpoint:

```typescript
// highlight-start
const FindingSchema = z.object({
  severity: z.enum(['high', 'medium', 'low']),
  file: z.string(),
  specViolation: z.string(),
});
const ReviewResponseSchema = z.object({
  findings: z.array(FindingSchema),
});

const baseUrl = (process.env.LLM_BASE_URL ?? 'http://localhost:11434/v1').replace(/\/+$/, '');
const apiKey = process.env.LLM_API_KEY ?? 'ollama';
const model = process.env.LLM_MODEL ?? 'ministral-3:8b';

const res = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify({
    model,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are a skeptical code reviewer. Compare the git diff against the spec. Return ONLY JSON matching {"findings":[{"severity":"high|medium|low","file":"path","specViolation":"concrete defect"}]}. Return {"findings":[]} if none.',
      },
      {
        role: 'user',
        content: `SPEC:\n${spec}\n\nGIT DIFF:\n${diff.slice(0, 24_000)}`,
      },
    ],
  }),
});

if (!res.ok) throw new Error(`Reviewer HTTP ${res.status}: ${await res.text()}`);
const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
const parsed = ReviewResponseSchema.parse(JSON.parse(data.choices[0]?.message.content ?? '{}'));

for (const f of parsed.findings) {
  console.log(`[${f.severity.toUpperCase()}] ${f.file}: ${f.specViolation}`);
}
if (parsed.findings.some((f) => f.severity === 'high')) {
  process.exit(1);
}
// highlight-end
```

Because `review-notes-diff.ts` starts with zero conversation history, it reads your diff like a teammate seeing the PR for the first time:

```text
$ node scripts/review-notes-diff.ts
[HIGH] src/notes-service.ts: list({ tag }) uses substring matching instead of exact tag equality required by spec.
[MEDIUM] src/app.ts: DELETE /api/notes/:id?dryRun=true returns 200 even when the note ID does not exist (spec requires 404).
```

### Practical companions: `git worktree` and Playwright traces

Two standard developer tools pair naturally with these isolated workflows:

- **`git worktree`** lets you check out a second branch into a sibling directory backed by the exact same `.git` repository (`git worktree add ../bloglist-review feat/bookmarks`), so you can run a reviewer or `npm run verify` on another branch without stashing uncommitted work, then clean up with `git worktree remove ../bloglist-review`.
- **Playwright traces** (`npx playwright test --trace on`) record DOM snapshots, console logs, and network payloads at the exact moment a UI test fails. Inspecting the trace (`npx playwright show-trace test-results/.../trace.zip`) gives both you and your agent concrete browser evidence instead of guessing why a React button did not update.

---

### Exercise 15.10: Ambiguity Discovery & Plain-Markdown Spec (`bloglist-legacy/specs/bookmarks.md`)

A product stakeholder hands you this brief for `bloglist-legacy/`:

> *"Logged-in users want to bookmark blogs on Bloglist to read later and filter to see only their unread bookmarks. Saving should not create duplicate bookmarks for the same user, and users must not be able to view or modify someone else's bookmarks."*

Notice that this brief intentionally does **not** dictate table names, columns, endpoints, or HTTP status codes. That is your engineering job before any code is generated:

1. Create a new feature branch from an up-to-date `main` (for example `feat/bookmarks`).
2. Run a strictly **read-only ambiguity-interview prompt** against `bloglist-legacy/` asking your coding agent to inspect `src/db.ts`, `src/app.ts`, `shared/schemas.ts`, `src/services/blog-service.ts`, and `frontend/src/` and list the key design ambiguities in the stakeholder brief.
3. Decide every open question explicitly and author `bloglist-legacy/specs/bookmarks.md` covering:
   - **Why & Non-Goals** (explicitly stating which existing tables, routes, or features must remain untouched),
   - **Data Model & Reset Safety** (your chosen SQLite table/constraints and how `/api/testing/reset` clears tables in foreign-key-safe order),
   - **Shared Zod Contracts** (`shared/schemas.ts`),
   - **API Routes & Authorization/Status-Code Matrix** (explicitly covering unauthenticated, non-owner, invalid/duplicate, missing-resource, and success cases), and
   - **`WHEN` / `THEN` Scenarios** covering both backend behavior and the React UI flow.
4. Review `bloglist-legacy/specs/bookmarks.md` carefully yourself and commit it **before** writing any implementation code.

### Exercise 15.11: Spec-Driven Bookmarks Implementation (`<300` LOC)

Implement `bloglist-legacy/specs/bookmarks.md` in clean, fresh-session vertical slices while keeping your implementation diff under **300 LOC** (excluding lockfiles):

1. **Shared contract & backend slice:** Implement your chosen Zod schemas in `shared/schemas.ts`, add the SQLite table and test-reset order in `src/db.ts` / `src/app.ts`, implement the service/route logic (`src/services/blog-service.ts` or a dedicated service + route), and add `node:test` + Supertest tests covering every row of your Authorization/Status-Code Matrix.
2. **Frontend & verification slice (fresh session):** Start a fresh agent session that reads `AGENTS.md`, `specs/bookmarks.md`, and `shared/schemas.ts`, add a focused React UI control to bookmark blogs, toggle read/unread, and filter unread bookmarks, and add Vitest + Playwright E2E coverage verifying persistence across page reload.
3. Run `node scripts/guard-agent.ts` (`npm run verify`) and `npm run test:e2e` (with `dev:backend` stopped), check `git diff --stat main...HEAD` to verify your implementation stays concise (`<300` LOC excluding lockfiles), and commit.

### Exercise 15.12*: Programmatic Subagents: `delegate_explore` & `review-diff.ts`

1. **Read-only explorer subagent in `mini-agent/`:**
   - Extend `mini-agent/src/tools.ts` and `mini-agent/src/agent.ts` with a `delegate_explore(question)` tool that spawns an isolated child `runAgentTask` using a **fresh empty `messages` array**, strictly read-only tools (`search_files`, `read_file`), and a bounded `maxTurns`.
   - Add a mocked-`fetch` unit test in `mini-agent/src/agent.test.ts` proving that: (a) the child subagent only receives read-only tool definitions, and (b) raw `read_file` tool results from the child subagent **never** appear in the parent agent's `messages` array—only the child's concise final summary does.
   - Verify `npm --prefix mini-agent run typecheck && npm --prefix mini-agent test` passes.
2. **Adversarial fresh-context diff reviewer in `bloglist-legacy/`:**
   - Create `bloglist-legacy/scripts/review-diff.ts` that reads `specs/bookmarks.md` and captures `git diff` (via `execFileSync('git', ...)`, no shell interpolation), runs a zero-history read-only review request (or loop) against an OpenAI-compatible endpoint, validates the structured `{ severity, file, specViolation }` findings with Zod, and prints concrete findings (exiting non-zero on `high`-severity findings).
   - Run `bloglist-legacy/scripts/review-diff.ts` against your Bookmarks diff (fixing any real spec or security finding it surfaces) and verify `npm --prefix bloglist-legacy run verify` passes.

---

## Chapter Summary

1. In Exercise `15.10`, you turned a vague three-sentence stakeholder brief into a concrete plain-Markdown spec (`bloglist-legacy/specs/bookmarks.md`) by running a read-only ambiguity interview before generating code.
2. In Exercise `15.11`, you implemented Bookmarks across `shared/schemas.ts`, SQLite, Express, React, and Playwright in fresh-session vertical slices under `300` LOC.
3. In Exercise `15.12*`, you built two real context-isolated subagents in TypeScript: a read-only `delegate_explore` tool in `mini-agent/` (tested with mocked `fetch`) and an adversarial zero-history `scripts/review-diff.ts` reviewer in `bloglist-legacy/`.

---

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md) | [Next: Chapter 5 →](chapter-5.md)
