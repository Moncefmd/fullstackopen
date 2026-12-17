---
layout: default
title: "Full Stack Open: Part 15 - Agentic Workflows"
---

# Full Stack Open: Part 15 - Agentic Workflows

Welcome to Part 15 of [Full Stack Open](https://fullstackopen.com/en/). In this part we study the use of **coding agents** in full stack development.

## Overview

By a *coding agent* we mean a program that can carry out a software development task without you having to specify every step. The agents we use in this part rely on a language model to decide what to do next and on tools to carry out those decisions.

For example, you can ask an agent to investigate a failing test. It might run the test, use the failure message to decide which files to examine and propose a change. If you approve the change, the agent can apply it and run the test again.

In this example, the test already specifies the expected behaviour. Now suppose you ask the agent to implement and test a rule that allows blog titles of *at most 100 characters*. The agent might reject a title of exactly 100 characters and write a test that expects the rejection. The test then passes while the defect is present and fails when you correct it.

As the developer, you are responsible for specifying the intended behaviour, deciding what the agent is authorised to do and verifying the result independently.

The part consists of **five chapters**. We will first familiarize ourselves with using a coding agent. We will then build a simple one of our own in TypeScript. We will then return to the Bloglist application from Parts 4 and 5 to investigate a defect and implement a new feature with an agent. In the final chapter we will develop interfaces through which an agent can use Bloglist and explore more complex workflows.

## How to study this part

**In this part, you are expected to use a coding agent.** Before asking the agent to implement a feature, decide what the program should do and how you will check the result. You can often describe a test case even if you do not yet know how to write the code. See also [Using LLMs](https://courses.mooc.fi/org/uh-cs/courses/full-stack-open-nextjs/chapter-1#7f84feeb-using-llms) in the Next.js material.

Use the learning objective of each exercise to decide which steps to carry out yourself and which to delegate to the agent.

If the aim is to practise regression testing, choose the input and work out the expected result yourself. In the example above, a title of exactly 100 characters distinguishes *at most 100* from *fewer than 100*. The requirement tells you that the application should accept this title. If you need help writing the assertion in TypeScript, you can ask the agent to find a similar test in the project and explain how it works.

We recommend the following working practices.

- **When investigating a defect**, try to explain it yourself before asking the agent. If your explanations differ, look for a way to tell them apart. If you suspect that the server omitted a value and the agent suggests that the frontend failed to display it, inspect the response in the browser's *Network* tab.
- **Before approving a change**, inspect the affected files and commands. Review changes to tests as carefully as changes to the implementation. This will help you get a better feel for what an LLM is or is not capable of doing.
- **If successive attempts fail**, reduce the problem to the smallest example that reproduces it. Use that example to decide what information the agent needs for another attempt: Sometimes a fresh context with different information can unlock breakthroughs.

Coding agents are non-deterministic by nature and will produce different solutions to the same task. Your solution can differ from the one in the material. You should be able to explain how it works, identify its limitations and demonstrate that it meets the requirements.

## Learning Objectives

By the end of this part, you should be able to use a range of language models, decide which development tasks to delegate to a coding agent and evaluate the resulting changes independently. The objectives below correspond to the five chapters.

1. [Getting Started, Models, and Vibe Coding](chapter-1.md) · 15.1–15.3<br>
   Set up a coding agent and explain what information reaches the model. Evaluate a prototype you develop with the agent by writing a test of your own.
2. [Coding Agents Under the Hood](chapter-2.md) · 15.4–15.6<br>
   Build your own coding agent in TypeScript. Trace a tool call, require approval for edits and test runs, and assess how reliably your agent repairs a defect.
3. [Taming Brownfield Code, Sandboxing, and Guardrails](chapter-3.md) · 15.7–15.9<br>
   Use an agent to investigate a defect across the frontend and backend. Write a regression test and document how to verify the correction.
4. [Spec-Driven Development and Multi-Agent Workflows](chapter-4.md) · 15.10–15.12<br>
   Specify and implement a feature, then check an agent's review against the running application. Explain how a parent agent and a subagent share information in a multi-agent workflow.
5. [Developing for Agents: Domain Cores, MCP, and CLIs](chapter-5.md) · 15.13–15.15<br>
   Give an agent access to an existing application through the Model Context Protocol (MCP) and a command line interface (CLI). Test which operations each interface permits.

## Prerequisites and Submissions

The exercises assume familiarity with React, Node.js, Express and automated testing at the level of **Parts 0–5**, as well as the TypeScript covered in [Part 9](https://courses.mooc.fi/org/uh-cs/courses/full-stack-open-typescript). We introduce SQLite as we need it. No previous experience with coding agents is required.

For the exercises you will need Git, **Node.js 24.3.0 or later** and **npm 8.0.0 or later**. The [latest LTS release of Node.js](https://nodejs.org/en/download) includes npm.

You can complete the exercises without a paid subscription. [Chapter 1 compares the available options](chapter-1.md#choosing-a-coding-agent-and-a-model-api).

### Exercise Summary (`15.1`–`15.15`)

Complete the exercises in order, as later exercises build on earlier solutions. Submit your work in **one Git repository**, for example `fullstack-open-part15`, with the following two project directories.

| Project | Exercises |
| --- | --- |
| [mini-agent](mini-agent/) | **15.1–15.6** · Use the same TypeScript project for the exercises in Chapters 1 and 2. |
| [bloglist-legacy](../testing-material/bloglist-legacy/) | **15.7–15.15** · Add Bloglist alongside `mini-agent` in Chapter 3. Continue working on this copy in Chapters 4 and 5. |

Chapters 1 and 3 explain how to set up each project. Use the supplied version of Bloglist even if you have completed the Bloglist exercises in Parts 4 and 5.

We use the [Notes application](../testing-material/notes-reference/) to illustrate techniques that you will apply to Bloglist. Notes is a reference application. Leave it out of your submission.

### What to submit

Include the source code, tests and written answers requested in the numbered exercises. The examples and questions in the text are for independent study.

**Do not submit chat transcripts.** Describe your reasoning in your own words and include enough information for another developer to repeat your checks. Compare the following two accounts of *fixing a test*.

> I asked the agent to fix the test and it passed.

> The test still passed when I removed the call to save the note. I added a check that the note appears in the list after a reload. The test now fails if I remove the call.

The second account identifies a defect the original test failed to detect. It also describes an experiment another developer can ***reproduce*** to verify that the revised test detects the defect.

[Chapter 1: Getting Started, Models, and Vibe Coding →](chapter-1.md)
