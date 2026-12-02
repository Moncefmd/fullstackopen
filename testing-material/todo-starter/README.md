# Todo Monorepo Starter (Chapters 3–4)

This is the npm-workspaces TypeScript starter for **Exercises 15.10–15.19 and 15.21–15.22** (Node.js `v26 LTS` / `v24+`, ESLint + `typescript-eslint`, and native type-stripping).

## Running Checks

```bash
npm install
npm run verify   # runs tsc --noEmit, eslint ., and node --test
```

## Structure

- `.devcontainer/devcontainer.json` — Sandboxed non-root (`node`) Node.js `v26 LTS` container with `host.docker.internal` enabled for host Ollama. **Move `.devcontainer/` to your submission repository root** (e.g., `fullstack-open-part15/.devcontainer/`) so `.git/` remains accessible inside the container.
- `AGENTS.md` — Repository instructions read automatically by coding agents.
- `eslint.config.mjs` — Flat ESLint config banning `any` and enforcing `no-console` (except `console.error`) in `packages/mcp/**/*.ts`.
- `packages/core/` — Shared `@todo-app/core` package exporting `./src/index.ts` directly for Node native type-stripping.
