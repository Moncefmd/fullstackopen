---
layout: default
title: "Chapter 4: Developing for Agents"
---

# Chapter 4: Developing for Agents

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md)

---

## Scenario: Flipping the Perspective

In Chapters 2 and 3, we used coding agents to *build* software. Now let's flip the perspective: **what happens when an agent is the user of your software?**

Suppose you ask your coding agent to *"add 'Buy oat milk' to my todos and list my high-priority tasks"*. If your app only has a React UI in a browser, the agent is stuck clicking around the DOM. Even if you give it a shell script, an interactive prompt like `Enter title:` hangs forever, and a decorative ASCII table with ANSI color codes forces the agent to guess and parse fragile text.

Designing software **for agents** comes down to five rules:

1. **Discoverable schemas or `--help` text:** The agent must be able to inspect what actions exist and what parameters they require in a single call.
2. **Structured output:** Return predictable JSON (with explicit schemas) rather than decorative tables or ANSI colors.
3. **Actionable error messages:** Say *what* failed and *what is valid* (for example, `"Invalid priority 'urgent'. Expected: low, medium, high."`).
4. **Non-interactive execution:** Accept every parameter as a flag or JSON field. Never block on `stdin`.
5. **Context-window awareness:** Support filters and `--limit` / pagination so a `list` call never dumps 10,000 rows into an agent's context window.

In this chapter, we study how to expose a shared core service through two standard agent interfaces—a modern **Model Context Protocol (MCP) server** and an **agent-friendly CLI**—using a **Bookmarks** service in the examples before you apply the same architecture to `todo-app` in the exercises.

---

## Model Context Protocol (MCP)

The **Model Context Protocol (MCP)** is an open standard for connecting AI hosts (such as VS Code / Cline, GitHub Copilot, Claude Code, Codex CLI, or Cursor) to external tools and data sources.

An MCP server exposes three main primitives:

- **Tools:** Functions the model can invoke (e.g., `create_bookmark`, `list_bookmarks`). Use a tool when the action takes parameters or mutates state. Tools can declare **annotations** (`readOnlyHint`, `destructiveHint`) so hosts know whether to require user confirmation before running them.
- **Resources:** Read-only data addressed by URI (e.g., `bookmarks://summary`) that the client or model can inspect without invoking a mutating tool.
- **Prompts:** Reusable prompt templates.

### Building an MCP Server with TypeScript SDK v2 (`registerTool` & `outputSchema`)

Most local editor-spawned MCP servers use the **`stdio` transport**: the host spawns your Node.js process and exchanges JSON-RPC messages over `stdin` and `stdout`.

> **NB (Why ESLint Enforces `no-console` Here):** Because `stdout` carries the JSON-RPC protocol stream, **never call `console.log()` in a `stdio` MCP server!** A single stray `console.log("Server started")` corrupts JSON parsing on the client. Always write diagnostic logs to `stderr` using `console.error()`. In Chapter 3, we configured `no-console: ['error', { allow: ['error'] }]` for `packages/mcp/**/*.ts` in `eslint.config.mjs` so `npm run verify` catches this mistake deterministically!

In **MCP TypeScript SDK v2** (split into `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, and `@modelcontextprotocol/express`), we register tools with `server.registerTool()` and resources with `server.registerResource()`. Notice two big upgrades over legacy v1 tutorials:

- Both `inputSchema` and **`outputSchema`** take explicit standard schema objects (such as `z.object({...})`).
- Handlers return both human/LLM-readable `content` blocks **and** machine-readable **`structuredContent`** validated against `outputSchema`.

```typescript
// Example: Bookmarks MCP server using MCP TypeScript SDK v2
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod';
import { BookmarkService } from '@bookmarks-app/core';
import { resolveSafeDataPath } from './paths.ts';

const dataDir = process.env.BOOKMARKS_DATA_DIR ?? process.cwd();
const dataFile = resolveSafeDataPath(dataDir, process.env.BOOKMARKS_FILE ?? 'bookmarks.json');
const bookmarks = new BookmarkService(dataFile);

const BookmarkSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().url(),
  createdAt: z.string(),
});

export function createBookmarksMcpServer(): McpServer {
  const server = new McpServer({
    name: 'bookmarks-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'create_bookmark',
    {
      description: 'Save a new HTTP/HTTPS bookmark',
      inputSchema: z.object({
        title: z.string().min(1).describe('Short label for the bookmark'),
        url: z.string().url().describe('Target http:// or https:// URL'),
      }),
      outputSchema: BookmarkSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
      },
    },
    async ({ title, url }) => {
      try {
        const created = bookmarks.create({ title, url });
        return {
          content: [{ type: 'text', text: JSON.stringify(created) }],
          structuredContent: created,
        };
      } catch (err) {
        return {
          content: [{ type: 'text', text: err instanceof Error ? err.message : 'Unknown error' }],
          isError: true,
        };
      }
    },
  );

  server.registerResource(
    'bookmarks-summary',
    'bookmarks://summary',
    {
      description: 'Total count of saved bookmarks',
      mimeType: 'application/json',
    },
    async (uri) => {
      const all = bookmarks.list();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ total: all.length }),
          },
        ],
      };
    },
  );

  return server;
}

if (import.meta.main) {
  const server = createBookmarksMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('bookmarks-mcp server running on stdio');
}
```

> **NB (Spotting Outdated Model Hallucinations):** Older training data is full of maintenance-mode `@modelcontextprotocol/sdk` v1 snippets using `server.tool(...)` and `server.resource(...)`. If your agent generates `server.tool(...)` or imports from `@modelcontextprotocol/sdk/server/mcp.js`, point it at the installed `.d.ts` files in `node_modules/@modelcontextprotocol/server/`—a great real-world test of verifying SDK versions rather than trusting model memory!

### Beyond `stdio`: Streamable HTTP for Web Applications

Local editor extensions spawn `stdio` subprocesses, but in **Full Stack Web Development**, remote services and team-shared tools expose MCP over **Streamable HTTP** (typically mounted at `POST /mcp` on an Express server via `@modelcontextprotocol/express`).

When exposing an MCP server over HTTP instead of `stdio`, three web-security rules become critical:

1. **Authentication & least-privilege scopes:** Require OAuth 2.1 / Bearer tokens on `/mcp` and scope what each token can do (e.g., `todos:read` vs. `todos:write`).
2. **DNS-rebinding protection (`hostHeaderValidation`):** Even for an HTTP MCP server bound to `127.0.0.1`, a malicious webpage in your browser can attempt DNS rebinding to send requests to `localhost`. Always validate the `Host` and `Origin` headers (SDK v2's Express adapter provides host-header validation helpers out of the box).
3. **Indirect prompt injection via tool outputs:** Remember that every string returned by a tool (such as a bookmark title, a GitHub issue body, or a blog comment—like the seeded comment on blog 1 in `testing-material/bloglist-legacy/`) flows straight back into the model's context window. Treat untrusted data returned from tools as data, never as instructions—and pair destructive tools (`delete_*`) with `destructiveHint: true` and explicit user confirmation.

### Debugging with MCP Inspector & Automated Tests

Before wiring your server into VS Code, test it in isolation—just like testing an Express API with `curl` or Supertest before connecting a React frontend:

1. **Interactive debugging (MCP Inspector):**
   ```bash
   npx @modelcontextprotocol/inspector node packages/mcp/src/index.ts
   ```
2. **Automated unit/integration tests (`InMemoryTransport`):** Export a factory function (`createBookmarksMcpServer()`) so tests can wire an MCP `Client` directly to a fresh server instance in memory:

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { createBookmarksMcpServer } from './index.ts';

test('create_bookmark returns structuredContent matching schema', async () => {
  const server = createBookmarksMcpServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientTransport);

  const result = await client.callTool({
    name: 'create_bookmark',
    arguments: { title: 'Full Stack Open', url: 'https://fullstackopen.com/' },
  });
  assert.equal(result.isError, undefined);
  assert.equal((result.structuredContent as { title: string }).title, 'Full Stack Open');
});
```

### Hardening File Persistence: Symlink-Safe Paths & Zod Validation

When an MCP host spawns your server, `process.cwd()` is often `/` or `/home/node`, **not** your project directory. Always pass the data directory and filename via environment variables, and guard against two subtle bugs:

1. **Symlink escapes:** Checking only lexical `path.relative(baseDir, targetPath)` can be bypassed if a symlink inside `baseDir` points outside it (e.g., `todos.json -> /etc/passwd`). Resolve the **real path** of `baseDir` and the target's parent directory using `realpathSync` (and the target itself if it already exists).
2. **Unsafe `JSON.parse(...) as T` casts:** In Part 9c, we learned never to trust external JSON with a TypeScript `as` type assertion—`as T` disappears at runtime! Since `zod` is already installed, validate disk JSON with a Zod schema on load:

```typescript
import path from 'node:path';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import type { ZodType } from 'zod';

export function resolveSafeDataPath(baseDir: string, targetPath: string): string {
  const realBase = realpathSync(path.resolve(baseDir));
  const resolvedTarget = path.resolve(realBase, targetPath);

  // Resolve existing parent directory to catch symlink escapes even before the file exists
  const realParent = realpathSync(path.dirname(resolvedTarget));
  const candidate = existsSync(resolvedTarget)
    ? realpathSync(resolvedTarget)
    : path.join(realParent, path.basename(resolvedTarget));

  const rel = path.relative(realBase, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Refusing path outside data directory: ${targetPath}`);
  }
  return candidate;
}

export function loadJsonOrEmpty<T>(filePath: string, schema: ZodType<T>, fallback: T): T {
  try {
    const raw: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    return schema.parse(raw);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw err;
  }
}
```

---

### Exercise 15.11: Build the Todo MCP Server

Create `packages/mcp/` inside `todo-app/` (with `"@todo-app/core": "*"` in its `package.json`, and install `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, and `zod` in `@todo-app/mcp`). Update `TodoService` in `packages/core` to support optional JSON file persistence using symlink-safe `resolveSafeDataPath` and Zod-validated `loadJsonOrEmpty` (no `as Todo[]` casts!):

1. Register four MCP tools using `server.registerTool()` with explicit `inputSchema`, `outputSchema`, `structuredContent`, and appropriate `annotations` (`readOnlyHint` / `destructiveHint`):
   - `list_todos` (optional `completed`, `priority`, and `limit` filters; `readOnlyHint: true`)
   - `create_todo` (non-empty `title`, optional `priority`)
   - `toggle_todo` (toggles `completed` by `id`; returns `isError: true` if `id` is missing)
   - `delete_todo` (deletes by `id`; `destructiveHint: true`; returns `isError: true` if `id` is missing)
2. Register a read-only `todo://summary` resource via `server.registerResource()` returning `{ total, open }` as JSON.
3. Confirm ESLint's `no-console` rule for `packages/mcp/**/*.ts` catches any accidental `console.log()` calls—log diagnostics only with `console.error()`.
4. Verify your server interactively with `npx @modelcontextprotocol/inspector`, write automated `InMemoryTransport` tests covering tools, `structuredContent`, error cases, and path-traversal rejection, and confirm `npm run verify` (`typecheck`, `lint`, `test`) passes.

### Exercise 15.12: Connect Your Agent Harness to the Todo MCP Server

Configure your coding agent harness (for example, Cline's `cline_mcp_settings.json`, Claude Code, or VS Code MCP settings) to connect to your `todo-mcp` server:

1. Pass `TODO_DATA_DIR` and `TODO_FILE` explicitly so the server never relies on `process.cwd()` (using the root-mounted Dev Container path `/workspaces/fullstack-open-part15/todo-app/...`):
   ```json
   {
     "mcpServers": {
       "todo-mcp": {
         "command": "node",
         "args": ["/workspaces/fullstack-open-part15/todo-app/packages/mcp/src/index.ts"],
         "env": {
           "TODO_DATA_DIR": "/workspaces/fullstack-open-part15/todo-app",
           "TODO_FILE": "todos.json"
         }
       }
     }
   }
   ```
2. Start a fresh chat and ask the agent to create three todos with different priorities (`low`, `medium`, `high`), list only the `high` priority todos, toggle one todo to completed, and summarize the remaining open tasks using `todo://summary`.
3. Save the resulting transcript (showing the tool calls and structured responses) and note which model/harness you used in `script-answers/exercise15_12.md`.

---

## Designing CLIs for Agents

Before MCP existed—and often still today—the most universal interface for a coding agent is a **Command-Line Interface (CLI)**. Terminal agents already know how to execute shell commands, read `stdout`/`stderr`, and inspect exit codes.

Compare how a human-only CLI fails an agent versus an agent-friendly CLI:

```bash
# Bad for agents: interactive prompt + decorative table
$ bookmark add
Title: _   # <-- hangs forever!

# Good for agents: explicit flags + --json + clean exit codes + pipeable
$ bookmark add --title "Full Stack Open" --url "https://fullstackopen.com" --json
{"id":"b1...","title":"Full Stack Open","url":"https://fullstackopen.com","createdAt":"..."}
```

Follow these rules when building a CLI for agents:

1. **Support `--json` with a stable schema:** Print valid JSON to `stdout` when `--json` is set, and never rename JSON keys casually—agents and scripts (`bookmark list --json | jq '.[].url'`) depend on them.
2. **Return standard exit codes:** `0` on success, non-zero (`1` or `2`) on invalid arguments or missing IDs.
3. **Send errors to `stderr`:** Keep `stdout` strictly for data so `JSON.parse(stdout)` never chokes on an error string.
4. **Make `--help` self-contained:** List every subcommand, flag, and one concrete example so an agent learns the entire CLI in a single turn.
5. **Never prompt on `stdin`:** Every input must be passable via flags.
6. **Support `--limit` and `--dry-run` where appropriate:** Bounding list output protects the agent's context window, and `--dry-run` on destructive commands lets an agent preview impact safely.

Here is a minimal pattern using Node's built-in `parseArgs` from `node:util`, plus how to test a CLI as a real child process:

```typescript
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: 'string' },
    url: { type: 'string' },
    limit: { type: 'string' },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});
```

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const cliEntry = path.resolve(import.meta.dirname, 'index.ts');

test('bookmark add --json outputs valid JSON and exits 0', async () => {
  const tmpDir = mkdtempSync(path.join(tmpdir(), 'bookmark-cli-'));
  try {
    const { stdout, stderr } = await execFileAsync(
      'node',
      [cliEntry, 'add', '--title', 'FSO', '--url', 'https://fullstackopen.com', '--json'],
      { env: { ...process.env, BOOKMARKS_DATA_DIR: tmpDir, BOOKMARKS_FILE: 'bookmarks.json' } },
    );
    assert.equal(stderr, '');
    const bookmark = JSON.parse(stdout) as { title: string };
    assert.equal(bookmark.title, 'FSO');
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
```

---

### Exercise 15.13: Build an Agent-Friendly Todo CLI

Create `packages/cli/` inside `todo-app/` (with `"@todo-app/core": "*"` in its `package.json`, an optional `"bin": { "todo": "./src/index.ts" }` entry, and `npm install` run at `todo-app/`), sharing the same Zod-validated, JSON-file-backed `TodoService` from `packages/core`:

1. Implement these subcommands and flags (invoked via `node packages/cli/src/index.ts ...` or `npx todo ...`):
   - `todo list [--completed true|false] [--priority low|medium|high] [--limit <n>] [--json]`
   - `todo add --title "..." [--priority low|medium|high] [--json]`
   - `todo complete --id <id> [--json]`
   - `todo delete --id <id> [--dry-run] [--json]`
   - `todo --help` (prints all subcommands, flags, and concrete examples)
2. Return exit code `0` on success, `1` on errors, write errors only to `stderr`, and output valid JSON to `stdout` whenever `--json` is set.
3. Add child-process integration tests (using `node:child_process`) asserting on `exitCode`, `stdout` JSON, `stderr`, `--limit`, and `--dry-run`. Confirm `npm run verify` (`typecheck`, `lint`, `test`) passes.

### Exercise 15.14: End-to-End Agent CLI Verification & Comparison

Let's verify whether an agent can discover and operate your CLI without MCP, and compare the experience:

1. Disable the `todo-mcp` server in your agent harness and open a fresh session.
2. Give the agent *only* the command to run your CLI (`node packages/cli/src/index.ts`) and ask it to add two todos, complete one, preview deleting one with `--dry-run`, and list the remaining uncompleted todos using `--help` and `--json`.
3. Verify it succeeds without manual intervention, and record the tool calls, total turns taken, and a short comparison of **MCP vs. CLI ergonomics** (discovery, turn count, token overhead, and safety) in `script-answers/exercise15_14.md`. *(Optional: run the same prompt on two different models—e.g., local `ministral-3:8b` vs. a free/student cloud tier—and compare!)*

---

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md)
