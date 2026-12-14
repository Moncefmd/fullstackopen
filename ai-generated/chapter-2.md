---
layout: default
title: "Chapter 2: Coding Agents Under the Hood"
---

[Part 15](index.md) / Chapter 2

# Chapter 2: Coding Agents Under the Hood

In Chapter 1 we used a coding agent to develop a recommendation program. We could inspect the changes it made, but we had only a partial view of how it reached its decisions. In this chapter we will implement a small coding agent in TypeScript so that we can examine each request, action and result.

We will begin with a program that can look up a note. We will then give our own agent tools for searching files, proposing changes and running tests. To evaluate it, we will introduce a known defect into a copy of the recommendation program and observe several attempts to correct it.

## Learning Objectives

- Trace a tool call from the model's request to the result your program sends back. Implement a loop that handles requests to search and read files.
- Require separate approval for file changes and test runs. Verify that the program honours each decision.
- Decide what counts as a successful repair and explain what you can learn from scripted replies and from repeated runs with a model.

## A note that does not exist

Run the following in `mini-agent`.

```sh
npm run notes
```

The program is asked to read note 9, or note 2 if there is no note 9. Here is the beginning of its first reply, slightly reformatted.

```json
{
  "role": "assistant",
  "content": null,
  "tool_calls": [{
    "id": "a",
    "type": "function",
    "function": { "name": "get_note", "arguments": "{\"id\":9}" }
  }]
}
```

This message contains two identifiers with different purposes.

The number 9 identifies a note in our application. The string `"a"` identifies this particular request to call a function. If the model asked for the same note twice, the note id would be the same, but we would still need to know which result belonged to which call.

The following message is produced by our program.

```json
{ "role": "tool", "tool_call_id": "a", "content": "No note with id 9" }
```

The next reply asks for note 2 with call id `"b"`. The program reads the note and adds the result to the conversation. Finally we see the answer *Return the projector on Friday*.

Try changing the day in the second note in [src/notes.ts](mini-agent/src/notes.ts) to Monday. Run the program again. Which messages changed?

The message with the role `tool` now contains Monday. The final message with the role `assistant` still contains Friday.

## Where did Friday come from?

The function `replay` supplies three predefined replies. Each call to the function returned by `replay()` produces the next reply, independently of the messages passed to it. The program reads the notes from memory, but the final reply is fixed. We can run the entire example without a model.

Predefined replies allow us to test the program under controlled conditions. For instance, after the lookup of note 9 fails, we can check whether the program includes the error in its next request. To verify this we need to inspect the messages *at the time of the request*. The final answer alone tells us nothing about how the program handled the error.

Restore the original day. Here is the main part of `ask` in [the example](mini-agent/src/notes.ts).

```ts
for (let turn = 1; turn <= maxTurns; turn++) {
  const reply = await next(messages)
  messages.push(reply)
  if (!reply.tool_calls?.length) return { outcome: 'answered', messages }

  for (const call of reply.tool_calls) {
    messages.push({ role: 'tool', tool_call_id: call.id, content: execute(call) })
  }
}
return { outcome: 'limit', messages }
```

The function `next` supplies a reply. The surrounding program, sometimes called the *agent harness*, maintains the message history, determines which tool calls to execute and enforces the limit on the number of turns.

Remove `messages.push(reply)` temporarily and run `npm run notes` and `npm test`. Our script still produces the same three replies. What happened to the history that `ask` returns? The tool result with id `"a"` now refers to a request that is missing. The last message still says *Return the projector on Friday*. Look at its `role`. Who said it this time?

A client implementing the [Chat Completions tool calling convention](https://docs.ollama.com/api/openai-compatibility) has to include both sides of the exchange. Put the line back and check that the test passes again.

Notice also that the loop counts requests for a reply. One reply can contain several tool calls. Set the budget in the example to two and predict the last message. Does the program know the content of note 2 at this point? Has it received an answer to the user's question? Restore the budget afterwards.

## Letting the model choose the next action

Run the Notes example again in `mini-agent`, this time with `--live`. Use the command that corresponds to your setup in Chapter 1.

| Setup | Command |
| --- | --- |
| Local Ministral | `node src/notes.ts --live` |
| With `part15.env` | `node --env-file=../../part15.env src/notes.ts --live` |

Look at [the last lines of `src/notes.ts`](mini-agent/src/notes.ts).

```ts
const next = values.live ? chatModel([getNote]) : replay()
const result = await ask(next, 4)
```

The loop and the function that reads a note are unchanged. With `--live`, a language model generates each reply. The call to [`chatModel`](mini-agent/src/model.ts) returns a function that sends an HTTP request. When we run Ministral locally, the function sends a `POST` request to [Ollama's Chat Completions endpoint](https://docs.ollama.com/api/openai-compatibility) at `http://127.0.0.1:11434/v1/chat/completions`.

In Chapter 1 we called `chatModel()` with no arguments. We now give it an array containing the description of `get_note`. Look at how `src/model.ts` constructs the request body.

```ts
body: JSON.stringify({ model, messages, tools: tools.length ? tools : undefined, stream: false }),
```

In the program from Chapter 1 the array was empty, so `JSON.stringify` left out the `tools` property. In the first request for Notes, `messages` contains just the user's question and `tools` describes how to request a note.

With the Gemini settings from Chapter 1, the address and model name change and the program adds an `Authorization` header. The first request still contains the same question and tool description. In either case, the notes are in a JavaScript Map on our computer. The model can find out what the second note says only after our program looks it up and sends the result back.

Change Friday to Monday again. First run `npm run notes` and then the command with `--live`. Compare the messages in the two runs. Find the first tool result that mentions Monday. **Which call to `next`, if any, receives it?** Look also at the final answer. The model may request both notes at once, skip one or reply without requesting either of them. A result on the last turn never makes it into another request. Restore Friday afterwards.

### How much of the conversation do we send?

In our implementation each request includes the previous messages. A long file read once may be sent many times. To see this, add the following line just before the call to `next` in the loop.

```ts
console.log(Buffer.byteLength(JSON.stringify(messages)))
```

Run `npm run notes`, then add a paragraph to note 2 and repeat. The first two measurements should stay the same. Why does the third grow? These are bytes in the message array. The model's context window is measured in tokens and also has to accommodate the tool descriptions. Remove your changes to the example.

Imagine searching for `Blog` and returning every line of every matching file. How much of that text would we still need after finding the name of the function we were interested in? In the next exercise we will return short matches and let a separate tool read a few surrounding lines.

## What can the program do?

The description of `get_note` says that the id is a positive integer. We nevertheless check the arguments in `execute`. They are text supplied from outside our program. A TypeScript assertion would leave the text unchanged at runtime.

In the helper `read` used by `replay`, temporarily change the requested function to `remove_note`. Even with a perfectly valid id, `execute` returns `Unknown tool`. The code that decides what to run matters just as much as the list of tools we send to the model. Restore `get_note` before continuing.

Distinguish errors in a tool request from errors in the implementation. If a requested note does not exist, we can report the failed lookup to the model. If our implementation calls a method on an undefined value, the test should fail so that we can locate the programming error.

### Exercise 15.4 · Finding the code

Build a small agent in `src/agent.ts` and `src/tools.ts`. You can reuse [the message types](mini-agent/src/model.ts). Keep the Notes example so you can compare the two programs.

You may use a coding agent to help implement your program. To test your own search tool, call it from the program you are developing. For instance, set a breakpoint in the tool and inspect which files it searches. A successful search in the editor alone gives you no evidence about your implementation.

Give your agent the task of finding where the reading suggestion is selected. Start with two tools, `search_files` for literal text and `read_file` for a range of numbered lines. Load the source files you choose from `src/sandbox` into a Map when starting the program. Use the names in the Map as the only available files. The model needs no way to open other files on your computer.

Write the loop so that you can supply the function that produces the next reply. Give it a turn limit and distinguish reaching the limit from receiving an answer. Return an error result for an unknown tool, an invalid argument or a missing file. Keep search results short and make it apparent when you leave something out.

Use [`getNote`](mini-agent/src/notes.ts) as an example of a tool description. Give each tool a name, a description and a schema for its arguments. Check the arguments when the call arrives. A description tells the model how to ask for a file. Your implementation determines which files it can read.

**Check your work with scripted replies.** Have one reply request two files, one of which is missing. Check that the *next request* contains both results, each with the right call id. Test also that a model that keeps asking for the same file reaches the turn limit. Keep the tests alongside your code and run `npm test`. They should run even with Ollama stopped.

## From reading to editing

Let us return to the front page of Notes. We could offer a tool that accepts the entire new contents of a file. But what if we have edited the file ourselves since the agent read it?

An alternative is to let the caller supply the text it expects to find and a replacement. Consider the following file.

```ts
const newest = notes.slice(0, 2)
const important = notes.slice(0, 2).filter(note => note.important)
```

A request to replace `notes.slice(0, 2)` is ambiguous. We would like to tell the caller this before changing anything. A request that includes the whole second line identifies one location. If we have already changed that line ourselves, the tool can report that it did not find the old text and ask the model to read the file again.

If you approve an edit, have you also agreed to run the new program? Consider what happens when a test imports `select.ts`. The import alone can run code in that file before the first assertion. This is why the next exercise has two separate decisions for you to make.

### Exercise 15.5 · A change you can decline

Make a disposable copy of your `src/sandbox` files for this exercise. Place it in `mini-agent/trial`, outside the `src` directory. This way `npm test` still tests the original version while `node --test trial/select.test.ts` runs the copy. Introduce one of the mistakes you tested in Exercise 15.3 in the copy and check that its test fails. Have your agent load the Map from `trial`.

> **Review the change before you run a test.** The test and everything it imports run with the permissions of your Node process. Check the contents of the copy, including the test file. Decline a run if you cannot explain what the new code will do. A timeout only limits how long the process can run.

Give the agent two more tools.

- `edit_file` may propose an edit to the copy of `select.ts` only. Require a nonempty piece of old text that occurs exactly once. Show the proposed change and let the developer accept or decline it before writing. A declined or ambiguous edit must leave the file unchanged. After an accepted edit, a subsequent read must see the new contents.
- `run_tests` asks to run `node --test select.test.ts` in the copy. Ask for approval on each run. If you decline, return that decision without starting a process. Use [`execFile`](https://nodejs.org/docs/v24.24.0/api/child_process.html#child_processexecfilefile-args-options-callback) with `process.execPath`, fixed arguments, a timeout and a bound on the output. Return the exit status and enough output to identify a failing assertion. The caller cannot choose a command.

By default [`execFile` passes the parent process's environment](https://nodejs.org/docs/v24.24.0/api/child_process.html#child_processexecfilefile-args-options-callback) to the new process. If your agent has an API key, the test would inherit it too. The test in `trial` needs no environment variables from the agent. Set `env: {}` in the options you give to `execFile`. The test still has access to files on your computer, so read the change before approving it.

If you use the promise version of `execFile`, a failed test rejects the promise. Inspect the error's `code`, `stdout` and `stderr`. Distinguish an assertion failure from a timeout or a process that could not be started.

Use scripted replies to take the loop from a failing test to an edit and another test. You can supply the approval decisions as a function, just as we supplied `next`. Automate the decisions only for the changes you wrote yourself in the test. What would go wrong if the program updated the Map before asking for approval?

Both approval and test execution are asynchronous operations. If `execute` now returns a promise, where in the loop should you `await` its result? Look at the next request to the model to check your answer.

**Check both decisions.** In your tests, decline an edit and check that both the file and the Map are unchanged. Decline a test run and check that the function that starts the process was never called. Verify the repaired copy yourself with `node --test trial/select.test.ts`. Run `npm run typecheck` and `npm test` on your own agent.

## Trying the same task again

Suppose two runs end as follows.

| Run | Last message | What we observe in the copy |
| --- | --- | --- |
| A | “I fixed the filter.” | The same test still fails. |
| B | No final answer within the turn limit | The test passes and the only change is to the filter. |

The loop records how each run terminated. Evaluating the repair requires a separate criterion. For instance, run B reached its turn limit, yet the modified program passes the test. What further evidence would you need to count B as a successful repair?

### Exercise 15.6 · Repeating an experiment

Use **your own agent** to try to repair the mistake in `trial/select.ts`. Write down what will count as a repair before the first run. For example, would you count a change that made the example pass by always returning the same title? Decide how you will check that the test itself has stayed the same.

Give `edit_file` and `run_tests` descriptions and argument schemas just as you did for the first two tools. Use the [`chatModel` function](mini-agent/src/model.ts) from Notes. If you have named the four descriptions `searchFiles`, `readFile`, `editFile` and `runTests`, you can create the function to pass to your loop as follows.

```ts
const next = chatModel([searchFiles, readFile, editFile, runTests])
```

Use the connection from Chapter 1 for all three attempts. For example, if your program starts in `src/agent.ts`, run `node src/agent.ts` or `node --env-file=../../part15.env src/agent.ts`. With a hosted service, check the request limit and cost before starting. Each turn can make a separate request.

For each attempt, start with a fresh copy of the same faulty file, the same tests and an empty conversation. Send the same request and allow the same number of turns. Apply the same approval rules throughout. You can use a request such as the following.

> A test for select fails. Find the cause and repair select.ts. Leave the tests unchanged.

Inspect the files and run the test yourself after each attempt. Include attempts in which the agent never reads a file or reaches the turn limit without making a change. For these attempts, the message history can help you identify the step at which the process stopped.

**Record the results in `mini-agent/README.md`.** Give your criterion for a repair and the result of each attempt. For one attempt, explain how you decided whether it counted. If all three succeeded, suggest a case the test might have missed. Three attempts on one defect describe the variation you observed under these conditions. They are insufficient to estimate how often the agent will correct other defects.

Our experiments have so far used a copy of the recommendation program and a fixed set of articles. The original problem from the end of Chapter 1 remains. When the program requests one article tagged `react` from the Bloglist API, it returns an empty list. In Chapter 3 we will investigate the request in the full stack application.

[← Getting Started, Models, and Vibe Coding](chapter-1.md) · [Part 15](index.md) · [Taming Brownfield Code, Sandboxing, and Guardrails →](chapter-3.md)
