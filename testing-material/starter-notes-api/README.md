# Starter Notes API (Chapter 3 Testbed)

This is a minimal, zero-dependency TypeScript HTTP API used in **Chapter 3 (Exercise 15.5)** to test adding a feature with an AI coding agent when a solid test suite is already in place.

## Running the Tests

Requires **Node.js v26 LTS** (or v24+ with native TypeScript type-stripping):

```bash
npm test
```

## Example Task for Your Agent

Once all 3 existing tests pass, ask your coding agent (for example, Cline with Ministral 3) to:

1. Add tag filtering to `GET /notes?tag=<tag>` (case-insensitive).
2. Add integration tests in `src/notes.test.ts` covering matching tags, non-matching tags, and missing `tag` query params.
3. Re-run `npm test` until everything is green.
