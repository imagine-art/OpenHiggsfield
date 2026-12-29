# Agent decisions and project history

The public agent guide (`/creator-hub/help-center/tools/how-do-i-use-supercomputer`) describes a conversational planner, connected services and generated outputs. An account's private decisions and projects are unavailable to inspect publicly. These controls use the existing [Fuobe](https://github.com/workingprototype/Fuobe) MIT planner and project history. We checked [LangGraph JS](https://github.com/langchain-ai/langgraphjs) and [assistant-ui](https://github.com/assistant-ui/assistant-ui). Their interruption and conversation components would require a second state store or adapter to preserve Fuobe's pending project decisions, server-side cost checks and scheduler. The check and decision binding here extend the existing planner.

## How approval works

A hosted model turn, website read, connector access, paid run or uncertain estimate waits for a decision. Automatic mode can proceed with known free local work. The review names the relevant model, services, steps and estimates where available. Only the decision attached to that card can release its request. Replacing a message or changing the connection, project or planned work invalidates the earlier decision. Each new external turn needs its own decision. The timer and Run now use the same guard. The trusted programmatic helpers still support their existing budget and automation contracts.

The browser check uses a temporary project with an offline planner on an isolated local server. The check schedules one memory request, launches it through Run now, reloads its pending review, declines the first proposal and approves a different one. It verifies that the first saved nothing and the second created one project note, absent from personal memory. The result link opens that project's Memory panel even after reload. A read-only sample response verifies the output inspector and its Library and project Assets links. No generated result is claimed for this sample. The check removes only its temporary task, chat and project.

| Screen | 390 × 844 | 1440 × 900 |
| --- | --- | --- |
| Scheduled and Make | Compact menu, 16 px gutters, 358 px decision card, full-width bottom navigation | 256 px chat rail, 760 px centered card, visible project and schedule actions |
| Memory and Assets | Active panel survives reload, back navigation and inspector links remain reachable | Active panel survives reload, inspector links open the selected project |

Both widths passed on the illustrated production build. The scheduled, waiting, skipped, approved, memory, sample output and assets views all fit the viewport width. The signed-in comparison is based on the guide. Independent checks cover stale and duplicate replies, changed connectors, model turns, website input and timer execution. Test doubles stand in for remote services. No credentials, hosted calls or paid generations are part of this check.

## Reproduce

Run the browser pass only against a temporary, owner-only, credential-free local studio. Supply the port of that disposable server and the local Chromium executable. The command without arguments validates the resulting facts, screenshot dimensions and file digests offline.

```sh
CHROMIUM_PATH=/path/to/chrome node scripts/check-agent-approvals.mjs --disposable 3435
node scripts/check-agent-approvals.mjs
node_modules/.bin/vitest run tests/assist-studio-review.test.ts tests/assist-input-links.test.ts --maxWorkers=1
```

## Chat and saved work

The public Chat entry (`/chat`) leads to the conversational workspace. Authenticated threads, personal notes, skills, schedules and project tabs are private. We compared the flow to the public guide (`/creator-hub/help-center/tools/how-do-i-use-supercomputer`). The [Fuobe](https://github.com/workingprototype/Fuobe) chat engine supplies the chat history, local drafts, planner, character shelf and task editor. [assistant-ui](https://github.com/assistant-ui/assistant-ui) is a possible headless chat UI, but replacing the existing controls would lose this studio's draft and approval bindings.

Chat now plans a first media request from the home form through the same planner as an existing conversation. A local installation with no configured paid provider uses the open planner. Make it checks every step's current quote before any step starts. The decision covers the exact saved plan. Individual provider requests still need their own matching one-use receipts. A hosted text reply needs a separate decision before sending the conversation. A pending free reply cannot pick up a subsequently selected paid model. No extra paid summary is sent automatically.

| Route | 390 px | 1440 px | Browser exercise |
| --- | --- | --- | --- |
| /chat | Swipeable tabs and one message field | Centered chat area beside the chat rail | Cycle six modes, retain the draft on return |
| /chat/[id] | Bottom composer and stacked decision buttons | Composer and modal within the desktop workspace | Fail a send, restore the draft after reload, cancel a hosted reply, test a confirmed retry against a blocked endpoint |
| /chat/make/start/[id], /chat/make | Wide illustrated preview above the brief | Preview beside a summary and template action | Open the starter, load its words in the planner without submitting |
| /chat/skills | One card per row | Three cards per row | Simulate a list outage, retry, search, clear an empty result and reload a skill directly |
| /chat/memory | Scrollable filters | Inline filters | Select a category with a temporary local note |
| /chat/projects/[id] | Scrollable panel tabs | Inline project controls | Open Sources and reload its deep link |
| /chat/scheduled | Compact task form | Centered scheduling dialog | Inspect repeat options and cancel, then use the separate approval check above for a real local task |

The browser script requires an isolated local server with no saved credentials and empty personal memory. It creates a temporary project, a blank chat and a single test note. The browser cannot start any job. The reply failures and hosted review are intercepted examples. Independent route tests cover the decision, edited draft, model changes, stale replies and duplicate submissions with inert adapters. The development pass can use `FUOBE_DEV_REVIEW=1` to ignore unrelated live code updates. The illustrated starter uses a generated SVG in place of the optional photograph.

```sh
CHROMIUM_PATH=/path/to/chrome node scripts/check-studio-chat.mjs --disposable 3435
node scripts/check-studio-chat.mjs
node_modules/.bin/vitest run tests/chat*.test.ts tests/paid-review.test.ts --maxWorkers=1
```

## Shared conversation

The `/c/[token]` page shows only an explicitly shared snapshot. Its reader offers a separate conversation. A character copied from the page uses the public name, tagline and shared opening line. The creator’s hidden persona, scenario, omitted greeting, later changes and private messages stay out of that copy. A partial share never exposes the original title. A request naming messages that were removed fails before replacing the old link.

The existing Fuobe links and Chat history are used here. We checked [Vercel Chat](https://github.com/vercel/chat), which adapts bots to messaging services. That approach did not fit a revocable, read-only snapshot served on the owner's own installation. There is no public reference for an individual private share.

The isolated browser check creates only a built-in character’s prewritten greeting. Both widths show the included illustration and two links into a new chat, with the reading column capped at 760 px. The original link stops displaying the conversation after replacement. Revoking the new link removes the conversation and returns 404 for its portrait. The unavailable screen offers a route back to Chat. The test removes its own temporary records. It never connects to a public host or sends a link to anyone.

```sh
CHROMIUM_PATH=/path/to/chrome node scripts/check-chat-share.mjs --disposable 3435
node scripts/check-chat-share.mjs
node_modules/.bin/vitest run tests/chat-share-review.test.ts tests/chat.test.ts --maxWorkers=1
```
