# Spec: Note Tags & Dry-Run Deletion

## Why
Users and coding agents need to filter notes by exact tag and safely preview deletions without mutating stored data.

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

## Tasks
- [x] 1. Add Zod schemas and `NotesService` (`src/notes-service.ts`) with symlink-safe persistence (`src/paths.ts`).
- [x] 2. Expose `NotesService` via MCP (`src/mcp.ts`, `src/mcp-http.ts`) and `--json` CLI (`src/cli.ts`).
- [x] 3. Verify all paths with `node:test`, `InMemoryTransport`, Supertest, and `execFile` tests (`src/notes.test.ts`).
