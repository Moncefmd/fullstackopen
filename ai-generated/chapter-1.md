---
layout: default
title: "Chapter 1: Getting Started, Models, and Vibe Coding"
---

[Part 15](index.md) / Chapter 1

# Chapter 1: Getting Started, Models, and Vibe Coding

In this chapter we will use a coding agent to develop a small command line program for Bloglist. The program will help Alice, a member of a study group, find an article to read on a given topic.

We will first check which article has the most likes. We will then put the same question to a language model and to a coding agent. Even if both give the correct answer, the information available to them may be quite different.

## Learning Objectives

By the end of this chapter, you will be able to

- configure a coding agent to request approval before editing files or running commands
- explain how a language model uses its context to generate a reply one token at a time
- assess whether a model received the current contents of a file by examining requests and tool calls
- identify assumptions in a prototype and refine the instructions you give the agent
- write a test that distinguishes between two plausible interpretations of a requirement
- justify accepting or rejecting an agent's changes using evidence from the code and your own tests.

## Getting started

The starter project includes a TypeScript file with data for four articles from Bloglist, the application we developed in Parts 4 and 5. You do not need to start the Bloglist server for this chapter.

Check your development environment before installing the dependencies.

```sh
node --version
npm --version
```

You need **Node.js 24.3.0 or later** and **npm 8.0.0 or later**. The starter tests use [`mock.property`](https://nodejs.org/en/blog/release/v24.3.0), which was introduced in Node.js 24.3.0. If either version is too old, install the [latest LTS release of Node.js](https://nodejs.org/en/download). It includes npm.

Create a directory for your work on Part 15. If it is not already a Git repository, run `git init` there.

[Download the course repository as a ZIP file](https://github.com/Moncefmd/fullstackopen/archive/65ca2531cf13ee64c780b3369cdba05f3133fca5.zip) and extract it. In the `ai-generated` directory you will find the [`mini-agent` starter project](https://github.com/Moncefmd/fullstackopen/tree/65ca2531cf13ee64c780b3369cdba05f3133fca5/ai-generated/mini-agent). Copy the entire `mini-agent` directory into your Part 15 directory, including `package-lock.json` and `.gitignore`.

Run the following commands in your copy of `mini-agent`.

```sh
npm ci
npm run typecheck
npm test
node src/sandbox/blogs.ts
```

The last command prints the contents of [`src/sandbox/blogs.ts`](mini-agent/src/sandbox/blogs.ts) as a table. Check which blog has the most likes. In the original data, *Canonical string reduction* comes first with 12 likes.

Node.js can [run these TypeScript files](https://nodejs.org/docs/v24.24.0/api/typescript.html) by removing the type annotations. For example, if we were to replace the number `12` with the string `'12'`, Node.js would still print the table. The separate command `npm run typecheck` would catch the mistake.

## Choosing a coding agent and a model API

A *language model* generates text by predicting how a sequence of words or code might continue. We will ask a model to identify the most popular blog in `src/sandbox/blogs.ts` in two ways.

- A TypeScript program will send the question directly to the model through an HTTP API. We can examine the program to see exactly what it sends.
- A coding agent in our editor can use *tools* such as a file reader. It can include the contents of the file in a request to the model.

In Chapter 2 you will use the same API to **write your own coding agent in TypeScript**. A subscription to a coding agent does not necessarily include API access for your own programs. Choose both an agent and a model API from the table below.

In the examples we use **Cline** as the coding agent in Visual Studio Code and **Ministral 3 8B** as the language model. **Ollama** runs the model on your computer and provides the HTTP API that Cline uses to send requests to it. The [model download](https://ollama.com/library/ministral-3:8b) is approximately 6 GB. This setup requires neither a subscription nor an API key.

| Configuration | Coding agent | Model API for your program | Practical considerations |
| --- | --- | --- | --- |
| Local | [Cline](https://docs.cline.bot/running-models-locally/overview) in VS Code | Ollama with Ministral 3 8B | A local model is useful when privacy matters. You can work without sending your prompts or source code to a hosted model provider. If memory is limited, try the [3B model](https://ollama.com/library/ministral-3:3b). |
| GitHub Education | [GitHub Copilot Student](https://docs.github.com/en/copilot/how-tos/copilot-on-github/set-up-copilot/enable-copilot/set-up-for-students) in VS Code | Ollama or the Gemini API | After GitHub verifies your student status, you still need to activate Copilot Student. |
| University of Helsinki | [OpenCode with CurreChat](https://studies.cs.helsinki.fi/ohtu/en/opencode/) | Ollama or the Gemini API | Check that your university account gives you access to the API key and OpenCode settings in CurreChat. |
| Google Gemini | [Cline with Gemini](https://docs.cline.bot/provider-config/google-gemini) | [Gemini API](https://aistudio.google.com/apikey) with Gemini 3.5 Flash-Lite | Check the [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [pricing](https://ai.google.dev/gemini-api/docs/pricing) for your project. One task can involve several requests. |

If you already use Codex or Claude Code, you can continue to use it for the programming tasks. Choose a model API from the table for your own agent. The exercises and submission requirements are the same for all configurations.

### Using a hosted service

> **Never send passwords, API keys, access tokens or session cookies to an agent.** Keep them out of your repository and your submission. Enter API keys only in the provider settings or the private `part15.env` file described below.

When asking a hosted agent for help, a good rule of thumb is to share only what you would show a stranger. The agent may also send source files and command output to the provider. Check which files it can read and exclude personal or confidential information.

For example, you can tell the agent that `POST /api/blogs` succeeds after sign-in but returns `401 Unauthorized` after a page reload. Copying the entire request from the browser's *Network* tab could expose your access token in the `Authorization` header.

Check your usage limits and billing settings before you start. Read the provider's terms, such as the [Gemini API terms](https://ai.google.dev/gemini-api/docs/terms), to find out how long it stores requests and whether it uses them to train models.

## Setting up the model and the agent

The TypeScript program in `mini-agent` can use either Ollama or the Gemini API. Follow the instructions for the one you chose. We will configure the coding agent separately.

The program uses Ministral 3 8B with Ollama by default. **You only need a settings file if you use the smaller local model or the Gemini API.** In that case, create a private text file called `part15.env` outside your repository. The examples assume the following directory structure.

```text
courses/
  part15.env
  fullstack-open-part15/
    mini-agent/
```

### Running Ministral locally

Install [Ollama](https://ollama.com/download) and start it. If you installed the command line tools without a running service, start `ollama serve` in a separate terminal. Download [Ministral 3 8B](https://ollama.com/library/ministral-3:8b) and check that it appears in the list of local models.

```sh
ollama pull ministral-3:8b
ollama list
```

If you run out of memory, download [the smaller model](https://ollama.com/library/ministral-3:3b) with `ollama pull ministral-3:3b`. Put just the line `PART15_MODEL=ministral-3:3b` in `part15.env`.

### Using the Gemini API

**Keep the settings file outside the repository and away from the agent.** Create it yourself. Check the address before adding a key. Use HTTPS for a remote service. Read any changes to the program before running it with the key. A program that receives the key can use it.

For the **Gemini API**, check the [limits for your project](https://ai.google.dev/gemini-api/docs/rate-limits) and create a key in [Google AI Studio](https://aistudio.google.com/apikey). Put the following three lines in `part15.env`, replacing the last value with your key. We are using Google's [OpenAI-compatible API](https://ai.google.dev/gemini-api/docs/openai) so we can keep the same TypeScript code.

```text
PART15_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
PART15_MODEL=gemini-3.5-flash-lite
PART15_API_KEY=replace-this-with-your-key
```

### Configuring the coding agent

Open only `mini-agent` in your editor. If you use Cline, install the [VS Code extension](https://docs.cline.bot/getting-started/installing-cline) and open the Cline sidebar. Select the gear icon to open *Settings*. Under *API Configuration*, choose your *API Provider*.

- For [Ollama](https://docs.cline.bot/running-models-locally/overview), leave *Use custom base URL* unchecked to use the default address `http://localhost:11434`. Under *Model*, select the model you downloaded, `ministral-3:8b` or `ministral-3:3b`.
- For [Google Gemini](https://docs.cline.bot/provider-config/google-gemini), enter the key in the provider settings and select [Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite).

If Cline has separate settings for Plan and Act, use the same provider and model for both. Select *Done* and check the name below the message box. In our example it reads `ollama:ministral-3:8b`.

![Cline with Ollama selected as the API provider and ministral-3:8b highlighted in the Model menu. The same model appears below the message box in a new task.](images/cline-model.png)

You can also use one of the other agents listed above. For instance, you can use Copilot in the editor while the TypeScript program uses Ollama.

### Exercise 15.1 · What did the agent read?

Compare the two requests below. Pay particular attention to what happens between asking the question and receiving the reply.

#### A request from TypeScript

Open [`src/probe.ts`](mini-agent/src/probe.ts). Here is the entire program apart from the import.

```ts
const next = chatModel()
const content = 'Give the title and like count of the most popular blog in src/sandbox/blogs.ts.'
const reply = await next([{ role: 'user', content }])
console.log(reply.content)
```

Before running the program, predict what information about `blogs.ts` will reach the model. You can find the definition of `chatModel` in [`src/model.ts`](mini-agent/src/model.ts).

Run the program in `mini-agent`. Use the first command if you are running Ministral 3 8B locally. If you created `part15.env`, use the second command [to load the file for this process](https://nodejs.org/docs/v24.24.0/api/cli.html#--env-filefile).

```sh
node src/probe.ts
```

```sh
node --env-file=../../part15.env src/probe.ts
```

Compare the reply with the table you printed earlier. The model might give a title, ask for the contents of the file or suggest how to find the answer. What evidence do you have that the model had access to the file?

If the local request fails, check that Ollama is running and that the model name agrees with `ollama list`. With the Gemini API, check the base URL and model name. For an HTTP 401 response, check the key. For an HTTP 429 response, check your usage limits before trying again.

#### The same request in the editor

With only `mini-agent` open, start a new task in your coding agent to begin a fresh conversation. In Cline, select [*Plan*](https://docs.cline.bot/core-workflows/plan-and-act) at the bottom right of the message box. If you use another agent, use the corresponding control.

Throughout this part we use *Plan* to inspect the project and discuss a change. We switch to *Act* when we are ready to consider edits.

> **Before you send the first message, turn off [Auto Approve](https://docs.cline.bot/features/auto-approve) and YOLO mode.** With other agents, check that you can review edits and commands before they run. See, for example, [VS Code's approval settings](https://code.visualstudio.com/docs/agents/run/approvals) and [OpenCode's permissions](https://opencode.ai/docs/permissions/). Allow only the file reads needed for this exercise. Decline requests to open settings files, run commands or change files.

Give the agent the same task.

> Give the title and like count of the most popular blog in src/sandbox/blogs.ts.

![Cline with Plan selected beside Act below the message box and Auto-approve set to None above it.](images/cline-plan.png)

Watch what happens **before** the answer appears. Did you see a request to read the file? Compare the result with `node src/sandbox/blogs.ts`. An editor may already have supplied information about the open files. A correct title alone cannot tell you how it got there.

If Cline reports that the request is too large for the model, enable [Use Compact Prompt](https://docs.cline.bot/running-models-locally/overview) and start a fresh task. We will examine what takes up this space shortly.

In `src/sandbox/blogs.ts`, change the number of likes for *React patterns* from 7 to 13. Leave the order of the array unchanged. Save the file and ask the agent the same question again. Did it read the file again? Check the answer by running `node src/sandbox/blogs.ts`. The first blog in the array is still the same, but it is no longer the most popular one.

What would change in the request if you ran `src/probe.ts` again? Restore the original number of likes after the experiment.

**Create `mini-agent/README.md`.** Describe what the TypeScript program sent and what you saw the agent do. Give one observation that supports your account. If you cannot tell whether the agent saw the change, explain why.

## What is a language model?

Suppose you had seen neither version of `blogs.ts`. How would you complete the following line?

```ts
{ title: 'React patterns', tags: 'react,frontend', likes:
```

We would expect a number after `likes:`. Both 7 and 13 would make sense. We can predict the kind of value that comes next even though we have no way of knowing which number is in the file.

A language model estimates how likely different continuations of a piece of text are. First the text is split into small units called *tokens*. A token can be a word, part of a word or a punctuation mark. Even a short expression such as `blog.likes` can consist of several tokens.

For our purposes we can think of the model as a function. Its input is the sequence of tokens so far. Its output is a probability distribution over the possible next tokens.

The function is implemented by a *neural network* with a large number of adjustable numerical values, called *parameters*. During [pretraining](https://en.wikipedia.org/wiki/Training_of_large_language_models#Pretraining), we ask the network to predict the next token in a text. Since we know which token actually follows, we can measure the error in the prediction. The lower the probability the network assigns to that token, the larger the error. The training program adjusts the parameters to reduce this error over a great many examples.

Source code provides many such examples. An expression like `blog.likes` might be followed by a comparison in one program and an addition in another. Further training on examples of instructions and responses can teach the model to follow instructions.

The result is a *large language model*, often abbreviated to **LLM**. The 8B in [Ministral 3 8B](https://docs.mistral.ai/models/model-cards/ministral-3-8b-25-12) refers to roughly eight billion parameters. The model we download includes the parameter values learned during training.

### From one token to a reply

How does a model that predicts one token at a time produce a whole reply? The program running the model selects a token using the probabilities, adds it to the input and asks for the next one. It repeats these steps until, for instance, the model produces a token that ends the reply or the program reaches a limit.

Using a trained model to make predictions is called [*inference*](https://en.wikipedia.org/wiki/Large_language_model#Inference). The program can sample from several likely continuations. This is one reason why you may get different replies to the same question.

Suppose the two digits in `likes: 13` are separate tokens. In the example below, the program samples `1` even though `7` is more likely. It then samples `3` from a new distribution, calculated with `1` already in the input. The probabilities are illustrative.

![The program selects 1 (35%) over 7 (45%). With 1 in the input, it selects 3 (55%). The input now ends in likes: 13.](images/next-token.png)

The input available to the model when it generates a reply is called its *context*. Changing a file on your computer leaves the parameters of the model unchanged. Whether the change affects the context depends on the program making the request.

Our TypeScript program included the name `src/sandbox/blogs.ts` in a message. It never read the file. The request would therefore have been identical before and after we changed the number of likes. The two replies could still have differed.

If the agent read the file before the change, the conversation may still contain the old value of 7. Reading the file again would allow the agent to include the new value of 13 in the context. An editor could also supply the updated contents automatically. The reply alone does not tell us which of these took place.

### How much fits in the context?

There is a limit to how much text the model can work with at a time. We call this its *context window*. Instructions, earlier messages, tool descriptions, file contents and the reply all take up space in that window. We measure the size of a model in parameters and the size of its context window in tokens.

Suppose the context window holds 32,768 tokens and our request takes up 8,192 of them. How much space is left once the model has generated 4,096 tokens?

![Of the 32,768 tokens in the context window, the request occupies 8,192 and the reply so far occupies 4,096, leaving 20,480 tokens unused.](images/context-window.png)

Even a short question can result in a large request. Cline includes instructions about how to use its tools. If you use Ollama, run `ollama ps` in a terminal the next time you are waiting for a reply. Compare the size of the context window in the `CONTEXT` column with the token count Cline reports.

If your request still exceeds the available space with the compact prompt, [increase the context length](https://docs.ollama.com/context-length) in Ollama's settings. Try again and check the `CONTEXT` column. A larger window requires more memory.

## Vibe coding

Let us now give the agent its first programming task. Alice would like to find an article on a topic of her choice.

In exploratory programming, we can describe a feature to an agent, try the resulting program and refine the request based on the behaviour we observe. The term *vibe coding* is often used when a developer relies primarily on this feedback and pays little attention to the implementation.

What happens when we leave some of the requirements open? Consider the counter application from Part 1. It counts clicks on two buttons, *left* and *right*, and displays the sequence of clicks. Suppose we give the agent the following task.

> Add a button that resets both counters. Write a test for it.

We press *left*, *right*, *left*, *reset* and finally *right*. The counters show 0 and 1. Should the history now read `R` or `L R L R`?

An agent might clear the history and write a test that checks that the history is empty after a reset. The test would pass. Our request specifies what happens to the counters, but leaves the history unspecified.

In Exercise 15.2 we will deliberately leave some decisions to the agent. **Give the agent only the instructions for this exercise.** In Exercise 15.3 we will examine the decisions it made on our behalf.

### Exercise 15.2 · A reading suggestion

Check the output of `git status --short` and save a clean starting point in your exercise repository. We will use Git to examine the changes the agent makes.

Start a new task in **Act mode** or the equivalent in your agent. The agent can now suggest edits and commands. Keep automatic approval off. Check the proposed file names and read each change before accepting it.

The four blogs in `src/sandbox/blogs.ts` each have a list of tags. Start with a request such as

> In src/sandbox, make a command line program that recommends blogs for a given tag. Use the data in blogs.ts. Keep blogs.ts unchanged and use the packages we have.

Try the program with the tag `classic`. Ask the agent for one refinement. For example, you could allow the caller to limit the number of titles. If the program already supports a limit, choose another refinement. By the end of the exercise the following command should print one title.

```sh
node src/sandbox/recommend.ts classic 1
```

Keep the code that selects the titles in a function of its own. Export it from `src/sandbox/select.ts` so that importing it in a test does not run the command line program.

```ts
import type { Blog } from './blogs.ts'

export function select(blogs: Blog[], tag: string, limit: number): string[] {
  // the implementation you are trying out
}
```

Try `react` as well. Look at the titles the program prints. Which part of your request determined that you would get precisely these titles?

**Keep the prototype** in `recommend.ts` and `select.ts`. In `README.md`, record one decision the agent made that you had left open. Explain how that decision affects the output for one of the tags you tried.

## Reading the change

Before we decide whether to keep the implementation, let us examine the changes the agent made in Exercise 15.2.

```sh
git status --short
git diff
git diff --cached
```

If the agent created a new file, `git status` may list it with `??` while both diffs are empty. Open that file too. The first diff shows unstaged changes to tracked files. The second shows staged changes. If you have already saved the prototype in a commit, [`git show HEAD`](https://git-scm.com/docs/git-show) shows that commit.

Find the expression that compares the requested tag with the tags of a blog. Would a search for `art` include a blog whose only tag is `artificial-intelligence`? Both a substring search and a comparison of complete tags would find `art` in the list `music,art`. Only one would find it in `artificial-intelligence`.

For Alice's program we will use the following rules.

- A tag is one complete entry in a comma-separated list. We ignore spaces around each entry and differences in upper and lower case.
- We keep the order supplied by Bloglist and return at most the requested number of matching titles.

We may assume the caller supplies a single nonempty tag and a positive integer limit. Locate the code responsible for each rule in your prototype.

### Two notes on the front page

How could we tell whether the program applies the limit at the right point? Let us first consider a similar problem in the Notes application. There is room on the front page for two notes. We would like to show the first two important notes.

A coding agent suggests the following implementation.

```ts
type Note = { content: string, important: boolean }

const onFrontPage = (notes: Note[]) =>
  notes.slice(0, 2).filter(note => note.important)
```

We try it with three notes.

```ts
const notes = [
  { content: 'Return the projector', important: true },
  { content: 'Reserve a room', important: true },
  { content: 'Buy coffee', important: false },
]

console.log(onFrontPage(notes))
```

The function returns both important notes. Move *Buy coffee* to the beginning of the array. Predict the result before running the code again.

The function now returns only *Return the projector*. The order of the two operations explains the difference. `slice` first selects two notes, and `filter` then discards the unimportant one. To select the first two *important* notes, we need to reverse the operations.

```diff
-  notes.slice(0, 2).filter(note => note.important)
+  notes.filter(note => note.important).slice(0, 2)
```

Both implementations pass a test based on the original array. Moving an unimportant note should leave the result unchanged. A test based on that observation distinguishes the two implementations.

### Testing the reading suggestion

The same idea applies to our four blogs. If a blog does not have the requested tag, moving it to the beginning of the array should leave the reading suggestion unchanged.

Here is one possible test of a recommendation.

```ts
assert.equal(select(blogs, 'react', 1).length, 1)
```

A function that returns just *Signals in Preact* passes this test. Have a look at the tags of that blog in [blogs.ts](mini-agent/src/sandbox/blogs.ts). Which detail did we forget to check?

### Exercise 15.3 · Would you keep it?

Write a test yourself in `src/sandbox/select.test.ts`. Use `node:test` and `node:assert/strict` as in [the example tests](mini-agent/src/notes.test.ts). Check the actual titles. Include an example where taking the limit too early loses a match, and one where part of a tag would give the wrong result. Use at least one array of your own.

If you know which titles you expect but need help writing the assertion, try asking for a hint.

> Find an example in this project where a test compares two arrays. Explain the assertion and leave the new test to me.

Run the tests before asking for any changes. If the prototype passes, temporarily make a plausible mistake in `select.ts`. Check that a test fails for the reason you expected, then undo just your edit. If the prototype fails, use the failure to explain the problem to the agent. Ask for a change to the implementation and inspect the resulting diff. A suggestion to change the expected title deserves just as much scrutiny as a suggestion to change the function.

**Keep the tests and the implementation you chose.** Run `npm test` and `npm run typecheck` on that version. In `README.md`, give the input that helped you decide, the result you expected and your reason for keeping or replacing the code.

### When the conversation stops helping

Suppose the agent keeps changing the sort order. Our example is already sorted. We could send the same request again, but we have learned something more useful. Two blogs, their tags and the expected title are enough to reproduce the problem.

Pause the agent. Review the edits since your starting point and use your editor to discard only the unwanted changes. Try explaining the failure using those two blogs, first to yourself and then, if necessary, in a new session. Keep the test. It will still be there when the conversation is gone.

### Further practice (optional)

Let the agent ask the questions for a change.

> Choose an input that none of my tests cover. Ask me to predict what the function will return. Wait for my answer.

Then run the function and see for yourself.

## Connecting the prototype to Bloglist

Alice tries the program with the tag `react`. It suggests *React patterns*. We are ready to replace our four example blogs with data from Bloglist.

The Bloglist API supports filtering by tag and limiting the number of results. We can therefore ask the server for a single article and avoid transferring the entire list. Consider the following request.

```http
GET /api/blogs?tag=react&limit=1
```

Here are three fields from the only blog in the response.

```json
{
  "title": "Signals in Preact",
  "tags": "preact,ui",
  "likes": 8
}
```

There is no `react` tag in this response. If we pass the array to the `select` function we just tested, Alice gets an empty list. *React patterns* never makes it to our program.

Keep the prototype and your tests. In Chapter 2 we will use them to try out a coding agent of our own. We will be able to follow each request and tool call, including the steps that were hidden from us in Exercise 15.1. In Chapter 3 we will investigate the unexpected response from Bloglist.

[Part 15](index.md) · [Coding Agents Under the Hood →](chapter-2.md)
