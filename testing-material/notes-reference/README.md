# Notes Reference App (Prose Walkthrough Reference)

This directory holds the **final reference state of the "Notes" walkthrough application** used in the Part 15 prose examples (mirroring how Full Stack Open Parts 3–5 teach concepts on *Notes* while students build *Bloglist*).

> **For students:** You do **not** copy this folder into your submission repository. Your exercises live in your own two-folder repository (`mini-agent/` and `bloglist-legacy/`). Use `notes-reference/` only as a clean, runnable reference for the patterns taught in Chapters 3–5.

## What This Reference Demonstrates

- **Context & Specs (`AGENTS.md`, `specs/add-note-tags.md`, `.agents/skills/verify-pr/SKILL.md`):** Concise agent instructions, plain-Markdown specifications, and reusable Skills.
- **Deterministic Verification (`package.json`, `tsconfig.json`, `eslint.config.mjs`):** Node.js 24 LTS (`>= 24.2`) native TypeScript type-stripping paired with `tsc --noEmit`, type-checked ESLint (`recommendedTypeChecked` + `no-console` on `src/mcp*.ts`), and `node --test "src/**/*.test.ts"`.
- **Symlink-Safe Zod Persistence (`src/paths.ts`, `src/notes-service.ts`):** Path confinement via `realpathSync` and schema-validated JSON persistence with zero `as` casts.
- **MCP TypeScript SDK v2 (`src/mcp.ts`, `src/mcp-http.ts`, `.vscode/mcp.json`):** Both local `stdio` (including `--read-only` capability isolation that omits mutating tools) and Streamable HTTP `/mcp` with portless `allowedHosts` DNS-rebinding defense and Bearer token auth.
- **Untrusted Content Provenance (`src/untrusted-notes.ts`):** `wrapUntrustedNoteComment` wraps raw untrusted user content in a structured provenance envelope (`trustLevel`, `instructionPolicy`) instead of fragile regex stripping, pairing with `--read-only` capability isolation.
- **Agent-Friendly CLI (`src/cli.ts`):** `node:util` `parseArgs`, `--json`, `--dry-run`, `--help`, strict `stderr` errors, and zero `stdin` prompts.

## Running Verification

```bash
npm install
npm run verify   # tsc --noEmit && eslint . && node --test "src/**/*.test.ts"
```
