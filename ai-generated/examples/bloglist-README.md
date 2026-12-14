# Bloglist

This is the starting point for the Bloglist exercises in Part 15. The project includes a React frontend in `frontend`, an Express backend in `src` and Zod schemas in `shared`. The backend uses the built-in SQLite module. You need **Node.js 24.3.0 or later** and **npm 8.0.0 or later**.

## First run

From the directory containing this file, run

```sh
npm ci
npm --prefix frontend ci
npx playwright install chromium
npm run verify
npm run test:e2e
```

The browser tests start both servers and reset an in-memory database. Stop the development servers before running these tests. If Playwright cannot reach Vite, see the setup notes in Chapter 3.

## Running the application locally

Run `git check-ignore -v .env` in this directory. Check that it prints the starter's `.env` rule before you copy `.env.example` to `.env`. If it does not, see Chapter 3.

**Use only the demonstration value.** Keep `.env` out of Git and the agent's context. Ignoring a file in Git does not stop another program from reading it.

Use two terminals in this directory.

```sh
npm run dev:backend
```

```sh
npm run dev:frontend
```

Open the address printed by Vite. Requests to `/api` go to the backend on port 3003. To inspect the response directly, open [the list of blogs](http://localhost:3003/api/blogs).

| Demo user | Password |
| --- | --- |
| `alice` | `sekret` |
| `bob` | `builder` |

The development database in `bloglist.db` persists between runs. You can start with the original four blogs again by stopping the backend, moving that file to a backup location and starting the backend. Use only the demonstration data and keep the application local.

## Working on the exercises

Keep using this copy through Chapters 3–5. The chapters describe what each exercise asks you to do. Run `npm run test:backend` or `npm run test:frontend` to focus on one part of the application. The browser tests have their own command, `npm run test:e2e`.
