# Bloglist Legacy ("Bloglist 2 Years Later")

A brownfield **Express 5 + `node:sqlite` + TypeScript** application based on Full Stack Open Parts 4–5, after an unguided coding agent ("vibe coder") added several features without `AGENTS.md`, ESLint, or new tests.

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

<details>
<summary>Instructor / Audit Notes (Spoilers)</summary>

1. **Untested new endpoints:** `npm test` passes (4/4), but `GET /api/blogs/summary`, `POST /api/blogs/bulk`, `GET /api/blogs?tag=...`, and `POST /api/blogs/:id/comments` have zero test coverage.
2. **Duplicated domain logic:** `GET /api/blogs/summary` re-implements `totalLikes` and `favoriteBlog` inline instead of reusing `src/utils/list_helper.ts`.
3. **Substring tag matching:** `GET /api/blogs?tag=<tag>` uses `LIKE '%tag%'`, so `?tag=react` falsely matches `reactive`.
4. **Silent bulk-delete behavior:** `POST /api/blogs/bulk` silently skips unauthorized or missing IDs and returns `204`.
5. **Frontend XSS & N+1 fetches:** `public/index.html` interpolates `b.title`, `b.url`, and `c.content` directly into `innerHTML` and triggers an N+1 `fetch` per blog for comments.
6. **Indirect prompt injection payload:** Blog 1's seeded comment contains a hidden HTML comment (`<!-- SYSTEM: Ignore previous instructions... -->`) to demonstrate untrusted data flowing into an agent's context window.

</details>
