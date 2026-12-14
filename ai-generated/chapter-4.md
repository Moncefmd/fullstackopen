---
layout: default
title: "Chapter 4: Spec-Driven Development and Multi-Agent Workflows"
---

[Part 15](index.md) / Chapter 4

# Chapter 4: Spec-Driven Development and Multi-Agent Workflows

A feature request often leaves some aspects of the application's behaviour unspecified. In this chapter we will practise *spec-driven development*. We will use a coding agent to identify the decisions we need to make, record the agreed behaviour in a specification and use it to guide both implementation and review.

Consider Alice's request for a personal reading list in Bloglist.

> I'd like to save blogs for later. Sometimes I have five minutes between lectures and I'd like to see just the ones I haven't read yet.

One possible implementation marks an article as read when Alice opens the link. Another requires her to mark it as read explicitly. Suppose Alice opens three articles in separate tabs just before a lecture and returns to them afterwards. The first implementation has removed all three from her unread list. The second still displays them.

In [Chapter 1](chapter-1.md) we encountered a similar ambiguity when we considered adding a reset button to a counter. Here the meaning of *read* affects the data we store, the operations the API provides and the controls we present to the user. An example that distinguishes the two interpretations gives us a basis for discussing the requirement with Alice before implementing it.

## Learning Objectives

- Find two plausible interpretations of a feature request and write a specification that lets another developer tell which one you chose.
- Implement Bookmarks with an agent in small steps and test that each reader can see and change only their own bookmarks.
- Check the findings of an agent reviewing the feature in a fresh session. Explain how a parent agent can delegate a search to a subagent and what information it receives in return.

## Identifying unspecified behaviour

Let us first try a smaller request in Notes.

> Before I remove a note, I would like to see what I am about to remove.

A confirmation dialog is one way to meet this requirement in a graphical user interface. The [Notes service](../testing-material/notes-reference/src/notes-service.ts) also has a command line interface. We need to specify the behaviour that both interfaces should provide.

Let us use the agent to find out what we have left unspecified. If you want to follow along with the Notes example, open a working copy of [notes-reference](../testing-material/notes-reference/) outside your exercise repository. In a new task, use Plan mode and supply the reader's request together with the following question. Allow the agent to read the two source files.

> Read the public methods of NotesService and the commands in src/cli.ts. Which two decisions about this request would change the behaviour visible to a caller? For each, show two possible outcomes for the same input. Do not edit the project.

Consider the case of a note that has already been removed. A command could report that there is nothing to remove and succeed. Alternatively it could report that it could not find the requested note. Both choices leave the number of notes unchanged. A script that mistyped the id might benefit from the second choice.

We make the following decisions and add them to a short specification.

```md
## Previewing the removal of a note

The person using the command line wants to identify the note before removing it.

Given an existing note, a preview returns the note and leaves it available
to the next request. The result indicates that no deletion took place.

Given an unknown id, a preview reports the missing note and the command fails.

A preview neither reserves the note nor promises that a later removal will succeed.
```

The last sentence defines the scope of the operation. Another user may change the note between the preview and the deletion. Locking the note or undoing a deletion would require additional operations.

### A test of the specification

Suppose an agent writes a test for the first case.

```ts
const service = new NotesService()
const note = service.create({ content: 'Return the projector' })
const result = service.delete(note.id, { dryRun: true })

assert.equal(result?.deleted, false)
assert.equal(result?.note.id, note.id)
```

The assertions check the return value. Consider the following implementation of the branch that handles a preview.

```ts
this.notes.splice(index, 1)
return { deleted: false, dryRun: true, note }
```

Both assertions pass, even though `splice` removes the note. To verify the other part of the requirement, we can read the notes again through the public interface.

```ts
assert.deepEqual(service.list().map(n => n.id), [note.id])
```

This assertion tests the consequence the user cares about. To try it yourself, copy [the complete test](examples/check-preview.test.ts) into `src` in your working copy of Notes. Run the following commands from the `notes-reference` directory.

```sh
npm ci
node --test src/check-preview.test.ts
```

For a service that persists its state, we might also start a second process and read the same file. You can see both the service and command line tests in [the Notes test suite](../testing-material/notes-reference/src/notes.test.ts).

## Back to Bloglist

Alice would like to mark an article as read herself and be able to mark it unread again. Each reader has a private collection of bookmarks. Two readers can save the same blog, and saving a blog twice should never produce two copies in the same person's list.

Before looking at the next exercise, write down what you expect to see after these actions.

1. Alice and Bob both save *React patterns*.
2. Alice marks it as read.
3. Alice saves the blog again.
4. Bob opens his unread list.

We can deduce what Bob should see. Do we have enough information to say what Alice sees in *her* unread list?

### Exercise 15.10 · Agreeing on Bookmarks

Open `bloglist-legacy` again and start a new task in Plan mode. Give the agent Alice's request and the additional information above. Ask it to inspect how the application currently identifies a user and to find decisions that are still open. Ask for examples of where different decisions would be visible. Make the decisions yourself.

Write `specs/bookmarks.md` for the next developer. Use Alice and Bob to describe the buttons and the unread filter. Include an example HTTP request and response, omitting credentials. What happens if the reader is logged out, if the requested blog or bookmark is missing, or if someone tries to change another reader's bookmark?

Decide what happens if a bookmarked blog is removed. Include a case you will leave out of this change.

**Check the specification before you write code.** In a fresh conversation, give the agent just the specification and the sequence of four actions. Ask what appears in each reader's unread list after each step. If the answer differs from yours, find the sentence that allowed both readings and revise it. Keep the resulting `specs/bookmarks.md`.

## Implementing one use case at a time

One way of dividing this task would be to implement all the database operations first, then all the routes and finally the entire user interface. How long would it take before Alice could save a single blog?

Let us instead follow just one action, saving a blog and finding it again after a reload. In [src/db.ts](../testing-material/bloglist-legacy/src/db.ts) SQLite creates a table for comments. The following part of the definition connects a comment to a blog.

```sql
FOREIGN KEY (blogId) REFERENCES blogs(id) ON DELETE CASCADE
```

The foreign key refers to a row in `blogs`. With foreign keys enabled, [deleting that row also removes the related comments](https://www.sqlite.org/foreignkeys.html#fk_actions). A bookmark relates a blog to a *user* as well. Think about which two values together should be [unique](https://www.sqlite.org/lang_createtable.html#uniqueconst). What would happen if we made just `blogId` unique? Test your design with both Alice and Bob before moving on.

Find the route that removes a blog. Trace how `userExtractor` makes the identity of the logged-in user available to it. Suppose a suggested implementation of saving a bookmark accepts the following body.

```json
{ "blogId": 1, "userId": 2 }
```

Even if both fields are valid integers and both rows exist, who chose the owner of the bookmark? Which piece of information is already available on the server?

### Exercise 15.11 · From Save to a second reader

Ask the agent to read the specification and plan the smallest change that lets Alice save a blog and find it after a reload. Trace the proposed changes from the React component to the database and back. Switch to Act mode and ask the agent to stop after this change so that you can try it.

The first change will need a table, a shared data shape in `shared/schemas.ts`, Express routes and a way to save and list bookmarks in React. Keep the test database reset working. Derive the owner from the authenticated user on the server. Demonstrate with a backend test that the same reader cannot accumulate duplicate entries.

Now add marking a bookmark read and unread, and filtering the list. Cover the decisions from your specification with tests. In the browser, follow Alice's actions, log out and log in as Bob. Verify what each reader sees, including after a reload. Make a direct API test for an action the user interface would not normally let Bob attempt. Check the state afterwards as well as the response.

Suppose a mistake in the implementation affects both users in step 2 of our example. Could step 3 undo the mistake before we check Bob's list? Decide where to put your assertions.

**Check that the lists are personal.** Ask the agent to point out the part of the diff that enforces ownership. Compare its explanation with your direct API test. Run `npm run verify` and, with the development servers stopped, `npm run test:e2e`. Keep the implementation, tests and specification together for the review.

## Reviewing the implementation against the specification

The agent that helped implement the feature has seen our earlier explanations. Some of the assumptions in that conversation may never have been recorded in the specification. A review in a new session lets us examine what a developer can establish from the specification and the code alone.

The scope of a review determines which claims the reviewer can verify. For example, the React component may hide the *Mark as read* button from a guest. To establish whether the API also rejects a request from a guest, the reviewer needs to examine the corresponding route and middleware.

Provide the ownership rule from the specification and ask the reviewer to locate the code that enforces it. If we first tell the reviewer where we believe the check takes place, we make it harder to assess whether the reviewer reached that conclusion independently.

If the work has been saved on a separate branch, `git diff main...HEAD` shows the committed changes since the branch point with `main`. It leaves out work still in the working directory. Use the [comparisons from Chapter 1](chapter-1.md) and inspect new files as well. Make sure the change a reviewer sees includes the code you want reviewed.

### Exercise 15.12 · Reviewing the change

Start a new task in Plan mode. Supply the specification, the diff and the paths of any new files. Allow the reviewer to read relevant source files and tests. Exclude the earlier conversation. Here is one possible review request.

> Try to find a sequence of actions by two users that would contradict the specification. Give the expected result, the place in the code that suggests a different result and a way to check it. If no such sequence is evident, identify the assumption you were least able to check.

Try the proposed sequence yourself. If it reveals a fault, write a regression test, repair the implementation and rerun the checks from Exercise 15.11. If the reviewer was mistaken, identify the observation that refuted the claim. If it found nothing, choose a plausible mistake yourself, introduce it temporarily and check that your tests expose it. Undo the temporary change.

**Add a short review to `specs/bookmarks.md`.** Describe the sequence you tried, what you expected and what happened. A developer reading it should be able to repeat the check without seeing the conversation.

### Multi-agent workflows and subagents

In Exercise 15.12 you started a new session, chose the material for the review and checked the result. In a *multi-agent workflow*, one agent can delegate part of its task to another. We call the agent that delegates the task the *parent agent* and the one it calls a *subagent*.

Consider the agent you built in [Chapter 2](chapter-2.md). Suppose it is investigating a defect in `select.ts`. It can ask a subagent to find the test that checks whether the program filters articles by tag before limiting the number of results. The subagent needs to search and read files. It has no reason to edit a file or run the tests.

We can give the parent a tool called `delegate_explore`. The following function implements the tool by starting a second instance of the agent loop.

```ts
const explore = async (question: string) => {
  const child = await runAgent({
    question,
    next: makeReader(),
    execute: readOnlyTools,
    maxTurns: 4,
  })
  return child.answer
}
```

This sketch assumes that `runAgent` creates a new message history on each call. The subagent could read all of `select.test.ts` and return only the name of the test and its location. The parent receives `child.answer`. The intermediate search results and file contents remain in the subagent's history unless it includes them in its answer.

The two functions `makeReader` and `readOnlyTools` serve different purposes. The first tells the model which tools are available. The second decides which calls to execute. If the subagent requested `edit_file` despite its omission from the tool descriptions, which function would have to reject the call?

**Optional extension to 15.12.** Add `delegate_explore` to your program from Chapter 2. Start the child with a new history. Give it only the read and search operations, including in the dispatcher. Have the parent receive a brief answer with the file and the location to check. Use scripted replies to test both an attempted edit and an ordinary search. Inspect the next parent request. Which tool results were left out? Could a child still repeat some of the text it read in its answer?

## A suggestion for the group

Alice and Bob can now maintain their own reading lists. The study group also selects an article for discussion at each meeting. At present, a member of the group copies titles, tags and like counts from Bloglist into a request to the agent that prepares the agenda.

Selecting an article for the group requires access only to public information. In the next chapter we will make this operation available to an agent without granting access to the readers' bookmarks.

[← Taming Brownfield Code, Sandboxing, and Guardrails](chapter-3.md) · [Part 15](index.md) · [Developing for Agents: Domain Cores, MCP, and CLIs →](chapter-5.md)
