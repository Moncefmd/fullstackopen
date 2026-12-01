---
layout: default
title: "Chapter 4: Developing for Agents"
---

# Chapter 4: Developing for Agents

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md)

---

## Scenario: Flipping the Perspective

In Chapters 2 and 3, we used coding agents to *build* software. Now let's flip the perspective: **what happens when an agent is the user of your software?**

Suppose you ask your coding agent to *"add 'Buy oat milk' to my todos and list my high-priority tasks"*. If your Todo app only has a React UI in a browser, the agent is stuck. Even if you give it a shell script, an interactive prompt like `Enter title:` or a pretty ASCII table with ANSI color codes makes the agent guess and parse fragile text.

Designing software **for agents** comes down to four rules:

1. **Discoverable schemas or `--help` text:** The agent must be able to inspect what actions exist and what parameters they require.
2. **Structured output:** Return predictable JSON rather than decorative tables or ANSI colors.
3. **Actionable error messages:** Say *what* failed and *what is valid* (for example, `"Invalid priority 'urgent'. Expected: low, medium, high."`).
4. **Non-interactive execution:** Accept every parameter as a flag or JSON field. Never block on `stdin`.

In this chapter, we expose our `packages/core` Todo service from Chapter 3 through two standard agent interfaces: an **MCP server** and a **CLI**.

---

## Model Context Protocol (MCP)

The **Model Context Protocol (MCP)** is an open standard for connecting AI hosts (such as VS Code / Cline, Claude, or Cursor) to external tools and data sources.

An MCP server exposes three main primitives:

- **Tools:** Functions the model can invoke (e.g., `create_todo`, `list_todos`). Use a tool when the action has parameters or mutates state.
- **Resources:** Read-only data addressed by URI (e.g., `todo://summary`) that the client or model can inspect without calling a mutating action.
- **Prompts:** Reusable prompt templates.

### Building a Minimal MCP Server in TypeScript

Most local MCP servers use the **`stdio` transport**: the host (Cline) spawns your Node.js process and exchanges JSON-RPC messages over `stdin` and `stdout`.

> **NB:** Because `stdout` carries the JSON-RPC protocol stream, **never call `console.log()` in a `stdio` MCP server!** A single stray `console.log("Server started")` breaks JSON parsing on the client. Always write diagnostic logs to `stderr` using `console.error()`.

Here is a minimal working skeleton using `@modelcontextprotocol/sdk` and `zod` that exposes both a **Tool** (`create_todo`, returning `isError: true` on validation/runtime errors instead of crashing) and a **Resource** (`todo://summary`):

```typescript
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { TodoService } from '@todo-app/core';

const dataDir = process.env.TODO_DATA_DIR ?? process.cwd();
const dataFile = path.resolve(dataDir, process.env.TODO_FILE ?? 'todos.json');
const todos = new TodoService(dataFile);

const server = new McpServer({
  name: 'todo-mcp',
  version: '1.0.0',
});

server.tool(
  'create_todo',
  'Create a new todo item',
  {
    title: z.string().min(1),
    priority: z.enum(['low', 'medium', 'high']).optional(),
  },
  async ({ title, priority }) => {
    try {
      const created = todos.create({ title, priority });
      return {
        content: [{ type: 'text', text: JSON.stringify(created) }],
      };
    } catch (err) {
      return {
        content: [{ type: 'text', text: err instanceof Error ? err.message : 'Unknown error' }],
        isError: true,
      };
    }
  },
);

server.resource('todo-summary', 'todo://summary', async (uri) => {
  const all = todos.list();
  const open = all.filter((t) => !t.completed).length;
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify({ total: all.length, open }),
      },
    ],
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('todo-mcp server running on stdio');
```

When Cline connects, it sends a JSON-RPC `tools/list` request and receives your tool schemas:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "create_todo",
    "arguments": { "title": "Read Chapter 4", "priority": "high" }
  }
}
```

### Debugging with MCP Inspector & Automated Tests

Before wiring your server into VS Code, you can test it in isolation—just like testing an Express API with `curl` before connecting a React frontend:

1. **Interactive debugging (MCP Inspector):** Run the official inspector in your terminal to browse tools, read `todo://summary`, and send test calls in a browser UI:
   ```bash
   npx @modelcontextprotocol/inspector node packages/mcp/src/index.ts
   ```
2. **Automated unit/integration tests (`InMemoryTransport`):** Wire a `Client` directly to your `McpServer` inside `node --test`:

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

test('create_todo tool returns created todo JSON', async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientTransport);

  const result = await client.callTool({
    name: 'create_todo',
    arguments: { title: 'Test MCP', priority: 'high' },
  });
  assert.equal(result.isError, undefined);
});
```

### MCP Security Basics

Because an MCP server gives an LLM direct access to local files or actions, keep two rules in mind:

- **Validate file paths:** When Cline spawns your MCP server, `process.cwd()` is often `/` or `/home/node`, **not** your workspace. Configure the data file path explicitly via an environment variable (such as `TODO_FILE`) and verify it stays inside an allowed base directory before reading or writing:

```typescript
import path from 'node:path';
import { readFileSync } from 'node:fs';

export function resolveSafeDataPath(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, targetPath);
  const rel = path.relative(resolvedBase, resolvedTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Refusing path outside data directory: ${targetPath}`);
  }
  return resolvedTarget;
}

export function loadJsonOrEmpty<T>(filePath: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw err;
  }
}
```

- **Least-privilege tools:** Expose narrow, typed tools (`create_todo`, `delete_todo`) rather than a generic `run_sql` or `eval` tool, and keep tool descriptions factual (untrusted tool descriptions from third-party servers are a common vector for prompt injection).

---

### Exercise 15.11: Build the Todo MCP Server

Create `packages/mcp/` inside `todo-app/` (with `"@todo-app/core": "*"` in its `package.json`, and install `@modelcontextprotocol/sdk` and `zod` via `npm install @modelcontextprotocol/sdk zod -w @todo-app/mcp`). Update `TodoService` in `packages/core` to accept an optional JSON file path (using `loadJsonOrEmpty` on startup and writing on mutations) so todos persist across tool calls:

1. Implement four MCP tools using `@modelcontextprotocol/sdk` and `zod`:
   - `list_todos` (optional `completed` boolean and `priority` filter)
   - `create_todo` (non-empty `title`, optional `priority`)
   - `toggle_todo` (toggles `completed` by `id`; returns `isError: true` if `id` is missing)
   - `delete_todo` (deletes by `id`; returns `isError: true` if `id` is missing)
2. Expose a read-only `todo://summary` resource returning `{ total, open }` as JSON.
3. Ensure zero `console.log()` calls exist—log only to `stderr` via `console.error()`.
4. Validate `TODO_FILE` against `TODO_DATA_DIR` with `resolveSafeDataPath` so it cannot escape your workspace or configured data directory.
5. Verify your server with `npx @modelcontextprotocol/inspector`, write automated tests using `InMemoryTransport` and `Client`, and confirm `npm run verify` passes.

> **NB:** Local `8B` models sometimes guess outdated `@modelcontextprotocol/sdk` method names. Paste the skeleton from this chapter into your prompt or tell Cline to read `node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.d.ts` before editing.

### Exercise 15.12: Connect VS Code to the Todo MCP Server

Configure **Cline** (running in VS Code with your local Ministral model or another provider) to use your `todo-mcp` server:

1. Add `todo-mcp` to Cline's MCP settings (`cline_mcp_settings.json`), passing `TODO_DATA_DIR` and `TODO_FILE` explicitly so the server does not rely on `process.cwd()` *(if you placed `.devcontainer/` at the repo root, prefix the paths with `/workspaces/fullstack-open-part15/todo-app/...` instead of `/workspaces/todo-app/...`)*:
   ```json
   {
     "mcpServers": {
       "todo-mcp": {
         "command": "node",
         "args": ["/workspaces/todo-app/packages/mcp/src/index.ts"],
         "env": {
           "TODO_DATA_DIR": "/workspaces/todo-app",
           "TODO_FILE": "todos.json"
         }
       }
     }
   }
   ```
2. Start a fresh chat and ask the agent to:
   - Create three todos with different priorities (`low`, `medium`, `high`)
   - List only the `high` priority todos
   - Mark one todo as completed
   - Summarize the remaining uncompleted tasks
3. Save the resulting transcript (showing the tool calls and JSON responses) to `script-answers/exercise15_12.md`.

---

## Designing CLIs for Agents

Before MCP existed—and often still today—the most universal interface for a coding agent is a **Command-Line Interface (CLI)**. Terminal agents already know how to execute shell commands, read `stdout`/`stderr`, and inspect exit codes.

Compare how a human-only CLI fails an agent versus an agent-friendly CLI:

```bash
# Bad for agents: interactive prompt + decorative table
$ todo add
Title: _   # <-- hangs forever!

# Good for agents: explicit flags + --json + clean exit codes + pipeable
$ todo add --title "Write CLI tests" --priority high --json
{"id":"a1b2...","title":"Write CLI tests","completed":false,"priority":"high","createdAt":"..."}
```

Follow these five rules when building a CLI for agents:

1. **Support `--json` with a stable schema:** Print valid JSON to `stdout` when `--json` is set, and never rename JSON keys casually—agents and scripts (such as `todo list --json | jq '.[].title'`) depend on them.
2. **Return standard exit codes:** `0` on success, non-zero (`1` or `2`) on invalid arguments or missing IDs.
3. **Send errors to `stderr`:** Keep `stdout` strictly for data so `JSON.parse(stdout)` never chokes on an error string.
4. **Make `--help` self-contained:** List every subcommand, flag, and one concrete example so an agent learns the entire CLI in one call.
5. **Never prompt on `stdin`:** Every input must be passable via flags.

Here is a minimal pattern using Node's built-in `parseArgs` from `node:util`, plus how to test the CLI as a real child process:

```typescript
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    title: { type: 'string' },
    priority: { type: 'string', default: 'medium' },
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

test('todo add --json outputs valid JSON and exits 0', async () => {
  const tmpDir = mkdtempSync(path.join(tmpdir(), 'todo-cli-'));
  try {
    const { stdout, stderr } = await execFileAsync(
      'node',
      [cliEntry, 'add', '--title', 'Write CLI tests', '--json'],
      { env: { ...process.env, TODO_DATA_DIR: tmpDir, TODO_FILE: 'todos.json' } },
    );
    assert.equal(stderr, '');
    const todo = JSON.parse(stdout);
    assert.equal(todo.title, 'Write CLI tests');
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
```

---

### Exercise 15.13: Build an Agent-Friendly Todo CLI

Create `packages/cli/` inside `todo-app/` (with `"@todo-app/core": "*"` in its `package.json`, an optional `"bin": { "todo": "./src/index.ts" }` entry, and `npm install` run at `todo-app/`), using the same JSON-file-backed `TodoService` from `packages/core`:

1. Implement these subcommands and flags (invoked via `node packages/cli/src/index.ts ...` or `npx todo ...`):
   - `todo list [--completed true|false] [--priority low|medium|high] [--json]`
   - `todo add --title "..." [--priority low|medium|high] [--json]`
   - `todo complete --id <id> [--json]`
   - `todo delete --id <id> [--json]`
   - `todo --help` (prints all subcommands, flags, and examples)
2. Return exit code `0` on success, `1` on errors, write errors only to `stderr`, and output valid JSON to `stdout` whenever `--json` is set.
3. Add child-process integration tests (using `node:child_process`) asserting on `exitCode`, `stdout` JSON, and `stderr`.

### Exercise 15.14: End-to-End Agent CLI Verification & Eval

Remember **evals** from Chapter 3? Let's test whether an agent can learn and operate your CLI without MCP, and measure how many turns it takes:

1. Disable the `todo-mcp` server in Cline and open a fresh chat.
2. Give the agent *only* the command to run your CLI (`node packages/cli/src/index.ts`) and ask it to add two todos, complete one, and list the remaining uncompleted todos using `--help` and `--json`.
3. Verify it succeeds without manual intervention, and record the transcript plus total turns taken in `script-answers/exercise15_14.md`. *(Optional: run the same prompt with both `ministral-3:3b` and `ministral-3:8b`, or tweak your `--help` text if the agent needed more than 5 turns.)*

---

[← Chapter 3](chapter-3.md) | [Back to Overview](index.md)
