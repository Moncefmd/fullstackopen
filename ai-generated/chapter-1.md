---
layout: default
title: "Chapter 1: Getting Started"
---

# Chapter 1: Getting Started

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)

---

## Why Are We Talking About Agents?

Throughout Full Stack Open, we have focused on building software by hand: writing React components, wiring up Express endpoints, writing Jest or Vitest suites, and debugging Dockerfiles when something refuses to start.

Those fundamentals still matter—in fact, they matter *more* now. In modern software teams, **coding agents** (AI systems that read repositories, edit multiple files, run tests, and iterate on compiler errors) handle a growing share of routine implementation work.

Here is the catch: an agent is only as reliable as the engineering environment around it. Give an agent vague instructions and no tests, and it will happily generate plausible-looking code that silently breaks your app. Give it clear specifications, a sandbox, and fast automated tests, and it becomes a genuinely useful teammate.

---

## Ground Rules: Yes, AI Is Allowed Here

In earlier parts of the course, asking an AI to solve exercises for you defeats the purpose of learning syntax and architecture. **In Part 15, using AI agents is explicitly encouraged**—they are the subject we are studying.

Still, two rules apply to every exercise you submit:

1. **You own every line you commit.** "The agent wrote it" is never an acceptable explanation for broken tests, leaked `.env` files, or code you cannot explain in a review.
2. **Verify deterministically.** Every exercise requires concrete proof—passing tests, clean `tsc --noEmit` output, or recorded transcripts—that your solution actually works.

---

## Your First Five Minutes: Checking the Toolchain

Before we touch any AI models, let's make sure the base tools on your machine are ready. We will use **Node.js v26 LTS**, **TypeScript**, **Git**, **VS Code**, and **Docker** (Docker will be used to sandbox our agent in Chapter 3).

Open a terminal and check your versions:

```bash
$ node --version
v26.x.x
$ npm --version
11.x.x
$ git --version
git version 2.x.x
$ docker --version
Docker version 27.x.x
```

Let's also run a quick sanity check to confirm Docker can actually start a container on your machine (not just print its version):

```bash
$ docker run --rm hello-world
```

If you see `Hello from Docker!`, your container runtime is ready.

> **NB:** If `docker run` fails with `permission denied while trying to connect to the Docker daemon socket` on Linux, remember to add your user to the `docker` group (`sudo usermod -aG docker $USER`) and log out and back in, or start Docker Desktop on macOS/Windows.

Let's also verify what a minimal TypeScript setup looks like on Node.js `v26 LTS`. Modern Node supports running `.ts` files directly via type-stripping, while `tsc --noEmit` still handles full type checking. Here is a clean `tsconfig.json` we can use as a baseline:

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"]
}
```

Notice `"erasableSyntaxOnly": true`—that ensures we don't accidentally use TypeScript syntax (like `enum` or parameter properties) that Node's built-in type stripping rejects.

---

### Exercise 15.1: Repository and Environment Setup

Let's set up the GitHub repository you will use for all Part 15 exercises.

1. Create a new GitHub repository (for example, `fullstack-open-part15`) and clone it locally.
2. Inside `exercise15_1/`, initialize a TypeScript Node.js `v26 LTS` project (`package.json` with `"type": "module"`, `tsconfig.json`, and `src/index.ts` that prints your Node version).
3. Verify that `node src/index.ts` runs cleanly and `npx tsc --noEmit` exits with `0` errors.
4. Add a root `README.md` documenting your OS, Node.js version, and Docker status, then commit and push to GitHub.

---

[← Back to Overview](index.md) | [Next: Chapter 2 →](chapter-2.md)
