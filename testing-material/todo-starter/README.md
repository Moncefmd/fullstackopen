# Todo Monorepo Starter (Chapters 3–4)

This is the minimal npm-workspaces TypeScript starter for **Exercises 15.6–15.14** (Node.js `v26 LTS`, zero external runtime dependencies required to start).

## Running Checks

```bash
npm test
```

## Structure

- `.devcontainer/devcontainer.json` — Sandboxed Node.js `v26 LTS` container with `host.docker.internal` enabled for host Ollama.
- `AGENTS.md` — Repository instructions read automatically by coding agents.
- `packages/core/` — Shared `@todo-app/core` package exporting `./src/index.ts` directly for Node `v26` native type-stripping.
