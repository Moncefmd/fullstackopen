# Bloglist Legacy ("Bloglist, Two Years Later")

A brownfield **Express 5 + `node:sqlite` + TypeScript** application based on Full Stack Open Parts 4–5, after two years of unguided coding-agent ("AI slop") additions with no `AGENTS.md`, no ESLint, and minimal test coverage.

This is the **single continuous application project** you work on across Part 15 (Chapters 2–4):
- **Chapter 2:** Audit the codebase, prove defects with failing regression tests, and repair them cleanly.
- **Chapter 3:** Sandbox the repo in a Dev Container, add `AGENTS.md`, ESLint, specs, Reading Lists, CI, Skills, and run automated evals.
- **Chapter 4:** Expose Bloglist to agents via MCP (`stdio` + Streamable HTTP), defend against indirect prompt injection, and build an agent-friendly `--json` CLI.

## Running Locally

```bash
npm install
npm run typecheck
npm test
npm start   # http://localhost:3003
```

Seeded demo users:
- `alice` / `sekret`
- `bob` / `builder`
