---
name: verify-pr
description: Run deterministic verification and audit git diffs before opening a PR.
---

# Verify PR Checklist

1. Run `npm run verify` (`tsc --noEmit && eslint . && node --test`) and confirm exit code `0`.
2. Inspect `git diff -- '*.test.ts'` to confirm no existing assertions were weakened or deleted.
3. Inspect `git diff -- package.json package-lock.json` to ensure no unexpected dependencies were added.
4. Run `git status` to verify no `.env` files, temp databases, or stray artifacts are staged.
