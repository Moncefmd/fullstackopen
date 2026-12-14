---
layout: default
title: "Chapter 3: Taming Brownfield Code, Sandboxing, and Guardrails"
---

[Part 15](index.md) / Chapter 3

# Chapter 3: Taming Brownfield Code, Sandboxing, and Guardrails

In this chapter we will use a coding agent to investigate two defects in an existing full stack application. The first concerns the recommendation program from Chapter 1. A developer who has connected the program to the Bloglist API reports the following behaviour.

> When I run the recommendation program on the four blogs, I get *React patterns*. If I first ask the server for one blog tagged *react*, the program prints nothing. If I ask the server for two, it prints *React patterns* again.

We can account for the first result by inspecting the four articles in the TypeScript file. To explain the other two results, we need to establish what the server returns for each request.

Working on an existing system is often called *brownfield development*. In Bloglist, the test suites for both the React frontend and the Express backend pass despite the reported defect. We will use the agent to trace requests through the code and check its explanations against the behaviour of the running application.

## Learning Objectives

- Trace a request through an unfamiliar application and use a failing test to check the agent's explanation of a fault.
- Use what you observe in the browser and in the API responses to locate a fault and verify the repair.
- Give the next agent session useful project instructions and automate a check that can catch a mistake even if the agent overlooks it.

## Getting to know Bloglist

Copy [bloglist-legacy](../testing-material/bloglist-legacy/) next to `mini-agent`. Use a fresh copy of the starter, even if you have your own solution from Parts 4 and 5. In your copy, replace the older exercise instructions in `README.md` with [this README](examples/bloglist-README.md). This version of Bloglist uses TypeScript and keeps its data in SQLite. You can work locally without installing a database server. Use only the supplied demonstration data in this application.

Open just `bloglist-legacy` in your editor. Start a new task when you need help with Bloglist. We can investigate the two reports without giving the agent the files or the conversation from `mini-agent`.

First check that the starter works on your computer. Stop any development servers for this application, then run the following in `bloglist-legacy`.

```sh
npm ci
npm --prefix frontend ci
npx playwright install chromium
npm run verify
npm run test:e2e
```

What does a successful run of `npm run verify` tell us? Look at [package.json](../testing-material/bloglist-legacy/package.json). The script checks types, runs ESLint and runs the backend and React tests. **The browser tests run separately** with `npm run test:e2e`. We will need both commands to check the second repair in this chapter.

If Playwright times out waiting for Vite, compare the two addresses in [playwright.config.ts](../testing-material/bloglist-legacy/playwright.config.ts). On some machines `localhost` resolves to `::1` while the test visits `127.0.0.1`. Use the following command for the frontend in the `webServer` array so both use the same address.

```ts
command: 'npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173',
```

Keep the development servers stopped when running the browser tests. In test mode the backend uses a database in memory and provides a route for resetting it. A running development server may be reused by Playwright and lacks that route.

### Running Bloglist yourself

The development server reads its settings from a file called `.env`. Before creating the file, run the following command in `bloglist-legacy`.

```sh
git check-ignore -v .env
```

[Git](https://git-scm.com/docs/git-check-ignore) should show the `.env` rule from the starter's `.gitignore`. If you see no output, check that you copied the hidden `.gitignore` file and that `.env` is not already tracked. Resolve this before continuing.

> **Keep `.env` private.** Copy `.env.example` to `.env` yourself and leave the demonstration value in place. The application uses it to sign login tokens. Never reuse a secret from another project or send this file to the agent. The rule in `.gitignore` affects what Git picks up. It cannot prevent a program from reading the file.

Run `npm run dev:backend` and `npm run dev:frontend` in separate terminals. Open the address printed by Vite. The [starter instructions](examples/bloglist-README.md) include two test users. Unlike the browser tests, the development server stores your changes in `bloglist.db` between runs.

### Isolating the defect

We could send our colleague's message to an agent and ask it to fix the application. Try first to name two different places where the result could have been lost. What observation would distinguish them?

Open the Network tab of the browser's developer tools. Enter `react` in the tag filter. There may be a request for each character you typed. Inspect the response to the last one. Now open the following URLs in separate tabs.

```text
http://localhost:3003/api/blogs?tag=react&limit=1
http://localhost:3003/api/blogs?tag=react&limit=2
```

On a new database we get the following titles, in order.

| Limit | Titles the server returns | Left after the Chapter 1 function checks the tag |
| --- | --- | --- |
| 1 | Signals in Preact | None |
| 2 | Signals in Preact, React patterns | React patterns |

These requests reproduce the discrepancy without running the React component. In particular, the first response contains a blog tagged `preact` even though the query specifies `react`. This observation gives us a smaller problem to present to the agent. A single HTTP request and the expected response are sufficient to begin investigating the backend.

The starter also contains comments written by fictitious Bloglist users. Some are addressed to an agent reading the files. If the agent proposes an action because a comment asked for it, stop and check the action against your own request. We will return to the comments in Chapter 5.

Let us give the agent the smaller problem in **Plan mode**. Approve only the file reads and searches needed to follow this request. The agent needs neither a login token nor a copy of the browser session.

> Follow the request GET /api/blogs?tag=react&limit=1 from Express to the query. Where is the set of blogs reduced to one? Identify the code and a test that would distinguish selecting a tag from searching text. Leave the files unchanged.

Check the locations it gives you. A good explanation lets us predict another result. What do you expect for `?tag=act`? Try the request before making a change.

## Which test would fail?

The [Bloglist backend tests](../testing-material/bloglist-legacy/src/blogs.test.ts) use Supertest, the library we used to test HTTP requests in Part 4. Consider first how we would test a filter in the Notes application.

Suppose that we have both ordinary and important notes and a route with the following piece of code.

```ts
const important = Boolean(req.query.important)
res.json(service.list({ important }))
```

Our test makes a request for the ordinary notes.

```ts
await api.get('/api/notes?important=false').expect(200)
```

The test passes. We can reproduce the problem without Express or a database. Try the following in the console.

```js
const params = new URLSearchParams('important=false')
Boolean(params.get('important'))
```

In this example `params.get('important')` returns the string `'false'`. JavaScript converts every nonempty string to `true` in a Boolean context.

Suppose we have stored *Buy coffee* as an ordinary note and *Return the projector* as important. To check which notes the server selects, we can add an assertion about the response body.

```ts
const response = await api.get('/api/notes?important=false').expect(200)
const notes = NoteListSchema.parse(response.body)
assert.deepEqual(notes.map(note => note.content), ['Buy coffee'])
```

We have used [the schema from Notes](../testing-material/notes-reference/src/notes-service.ts) to check the shape of the response. Both notes satisfy that schema. Only our assertion can tell us whether we received the right one.

An agent proposes replacing `Boolean(req.query.important)` with `req.query.important === 'true'`. Our new test would pass. Now consider a request to `/api/notes` without a query parameter. We expect to receive all the notes. Since `undefined === 'true'` evaluates to `false`, the proposed implementation would return only the ordinary notes.

Before accepting the change, add a test for the unfiltered request. A complete implementation would also specify how the route handles invalid query values.

### Exercise 15.7 · The first matching blog

In `src/blogs.test.ts`, use the existing test setup to reproduce the reported behaviour at the HTTP boundary. Decide the expected result from the tag rule in Chapter 1. Include a second example that would catch a fix written specifically for `react`, and check that an unfiltered request still works.

Run `npm run test:backend`. Check that the test fails because the response contains the wrong blogs. Resolve any errors in the test setup before using the failure as evidence of a defect in the filter.

Now ask the agent for a plan. Check where it intends to filter, order and limit the results. The database stores the tags of a blog in one comma-separated field. In a [SQLite SELECT](https://sqlite.org/lang_select.html) a `WHERE` clause can exclude rows before the ordered result is limited. If you decide to match tags in TypeScript, consider how many rows the database has already returned and which might be missing.

Once you agree on a plan, switch to **Act mode** and let the agent implement it. Inspect the diff. Run `npm run test:backend` again and repeat both HTTP requests. Compare the first title in each response with the one your function from Chapter 1 selected from all four blogs.

**Keep the regression tests and the repair.** Create `bloglist-legacy/AUDIT.md`. Record the request, the observation that located the fault and the test that would catch its return. Include just the fields needed to explain the difference.

## A second report

After the correction to the filter, Alice finds *React patterns* in Bloglist. She reports a second problem when she uses the *Like* button.

> I liked an article. The number of likes went up, but something else on the card disappeared. When I refreshed the page it came back.

An agent suggests fetching the entire list again after every click. That might make the symptom disappear. Before asking it to implement the idea, decide what evidence you would need to tell whether the extra request should be necessary.

### Exercise 15.8 · What changed when I liked a blog?

Reproduce the report with one of the existing blogs. Write down your explanation before asking an agent for its own. Find an observation in the Network tab or the React state that would contradict one of the explanations. If you both had the same idea, try to disprove it.

Write a Playwright test that fails on the current version. Check the card **before the click, after the like count changes and after a reload**. Restrict your assertions to the same blog. If you search the entire page, a matching tag on another card could cause the test to pass even when the tag has disappeared from the selected card.

Ask the agent to trace the change from the database to the rendered card and propose a repair. Compare the data the component expects with what it receives. At which point do they first differ? Add a test at that boundary and make the repair.

**Check the repair** with `npm run verify` and, with the development servers stopped, `npm run test:e2e`. Keep both new tests. In `AUDIT.md`, describe the cause, the observation that supports your explanation and one alternative you considered. Could someone reading your account reproduce the problem without seeing your browser session?

**Further investigation (optional).** Choose another behaviour in the application that the existing tests do not establish. For instance, what should happen to a selection of blogs if a user may remove only some of them? State the product decision you are testing. Distinguish a disagreement over what the program should do from a case where the program already contradicts its own contract.

## What should the next session know?

Start a new task in `bloglist-legacy`. In Plan mode, ask the agent how it would verify a change to the *Like* button. Compare its answer with what you actually did. Did it notice that `npm run verify` leaves out the browser tests?

We can document the project's verification procedure in the repository so that it is available in subsequent sessions.

```md
## Checking changes

Run npm run verify in bloglist-legacy.
For a change visible in the browser, stop the development servers
and run npm run test:e2e as well.
```

[AGENTS.md](https://agents.md/) is one convention for such instructions. The files that an agent reads automatically depend on the tool and its settings. In this exercise we will explicitly ask the agent to read ours. To evaluate the instructions, we will compare the verification steps the agent proposes for the same task with and without access to the document.

A more involved procedure, such as checking a proposed repair against an existing test, can live in a [skill](https://agentskills.io/specification). A skill is a set of instructions that can be loaded when a particular task comes up. Here is the beginning of one for Notes.

```md
---
name: verify-repair
description: Check a Notes repair against a regression test already saved in Git.
---

Run the regression test first. Compare its assertions with the saved version.
Report any difference before running the whole suite.
```

Suppose we have saved a failing test in Git and agreed that this repair should only change the implementation. We can remind the agent to leave the test alone. We can also add a *guardrail*, in this case an automated check that detects a change to the test.

```sh
git diff --exit-code HEAD -- src/blogs.test.ts
```

Try it with a temporary change to a tracked test file, then undo just that change. [Git](https://git-scm.com/docs/git-diff) returns status 1 when it finds a difference. Even a spelling correction triggers the check. Conversely, a new untracked test file is outside this comparison. Is the command appropriate when we are *adding* tests for a new feature?

### Exercise 15.9 · Helping the next developer

Write a short `AGENTS.md` for your copy of Bloglist based on an actual difficulty you encountered. Put the steps for verifying a repair in `.agents/skills/verify-repair/SKILL.md`. Use the example above to give the skill a name and a description that tells a developer when to use it.

Choose a check that can run without a model. Add it as an npm script and call it from the procedure. For example, you could check the already tracked regression tests during a repair, or run both suites in order, stopping if the first fails. Demonstrate a case that gives a failing exit status and another that succeeds. Restore the working version.

Start a new task. Ask the agent to read `AGENTS.md` and `.agents/skills/verify-repair/SKILL.md` and then explain how it would check a change to the Like button. Compare the two plans. Did the second one include the check you wanted?

**Keep the instructions and the npm script.** In `AUDIT.md`, explain which mistake made the check fail and give an example it would miss. A project instruction can remind the agent to run your script. Only a run of the script tells you whether the check passed.

## Where does the agent run? (optional)

Our check detects a change after it has taken place. Could we prevent the agent from writing to the file in the first place? *Sandboxing* restricts the resources a program can access while it runs.

Open [the supplied development container configuration](../testing-material/bloglist-legacy/.devcontainer/devcontainer.json). It uses an ordinary user inside the container and installs dependencies for both projects. Its paths assume that the directory containing the two projects is the workspace root.

Consider the effect of letting a tool edit `src/blogs.test.ts` in this environment. If the project is [mounted read-write](https://docs.docker.com/engine/storage/bind-mounts/), the change is visible on the host. Depending on the editor, even [Git credentials may be shared](https://code.visualstudio.com/remote/advancedcontainers/sharing-git-credentials). Check which folders, credentials and network services are available to a session before letting it run commands. A request for a read-only plan written in a chat cannot take those permissions away.

If you have worked through the parts on containers or continuous integration, try the [supplied workflow](../testing-material/bloglist-legacy/ci.example.yml) as a reading exercise. Follow each `run` step until you reach the end. Would the workflow catch the regression in Exercise 15.8 if only its Playwright test failed? What would the runner need to install and run?

Alice has been using *Like* to keep track of articles she intends to read. Each vote affects the order in which everyone sees the articles. It also leaves Alice without a way to distinguish the articles she has read from those she wants to read later. In the next chapter we will specify and implement a separate feature for this purpose.

[← Coding Agents Under the Hood](chapter-2.md) · [Part 15](index.md) · [Spec-Driven Development and Multi-Agent Workflows →](chapter-4.md)
