# AGENTS.md

## Project Overview
TypeScript Todo monorepo running on Node.js v26 LTS (ESM, native type-stripping).
State lives in memory or a Zod-validated local JSON file.

## Commands
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Test: `npm test`
- Verify all: `npm run verify`

## Rules
- Keep `packages/core` free of HTTP, MCP, or CLI imports.
- Do not use `any` casts; validate external JSON with Zod.
- Never use `console.log` in `packages/mcp` (`stdio` uses stdout for JSON-RPC; ESLint enforces this).
- Always run `npm run verify` after editing code.
