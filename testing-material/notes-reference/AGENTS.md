# AGENTS.md — Notes Reference App

## Commands
- Verify everything before finishing: `npm run verify` (`typecheck` + `lint` + `test`)
- Type-check only: `npm run typecheck`
- Lint only: `npm run lint`
- Run tests: `npm test`

## Architecture & Conventions
- Runtime: Node.js 24 LTS (`>= 24.2`) native TypeScript type-stripping (`"type": "module"`, `erasableSyntaxOnly: true`). Always include explicit `.ts` extensions on relative imports.
- Keep domain logic framework-free inside `src/notes-service.ts` so HTTP, MCP, and CLI adapters stay thin.
- Validate all external inputs and JSON files with `zod` — never use `as` type assertions or `any`.
- Never use `console.log()` in `src/mcp.ts` or `src/mcp-http.ts` (`stdout` is reserved for MCP JSON-RPC frames); use `console.error()` for diagnostics.
- Confine all file paths to `NOTES_DATA_DIR` using `resolveSafeDataPath()` from `src/paths.ts`.
- Never modify or weaken existing tests to make a failing check pass.
