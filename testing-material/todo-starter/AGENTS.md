# AGENTS.md

## Project Overview
TypeScript Todo monorepo running on Node.js v26 LTS (ESM, native type-stripping).
No database is used; state lives in memory or a local JSON file.

## Commands
- Typecheck: `npm run typecheck`
- Test: `npm test`
- Verify all: `npm run verify`

## Rules
- Keep `packages/core` free of HTTP, MCP, or CLI imports.
- Never use `console.log` in MCP servers (`stdio` uses stdout for JSON-RPC); use `console.error`.
- Always run `npm run verify` after editing code.
