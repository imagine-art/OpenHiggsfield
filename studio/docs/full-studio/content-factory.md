# Content Factory

Open **Content Factory** and select a ready series, or choose a preset and type a subject. The mode control above the title chooses between the studio and a prompt handoff for Claude Code on an owner installation. The episode length, shape and count sit together. **Advanced** contains genre, animation and script review. Open **Style brief**, select **Edit** and save a change to create a local draft. **Open saved brief** previews that series before generation.

Closing and reopening a tab can discard local form choices. Reloading in the same tab preserves the topic, length, count, shape, genre, animation, review preference and style. The saved reference is kept in this viewer’s browser storage. No provider, credentials or voice samples are saved to this draft. A template link fills the form once. Reloading after making edits keeps them. Changing to another preset replaces the current unmade draft.

A preset can be edited and saved without a model. Uploading or linking a clip for analysis and starting production are separate actions that can run models. Check the selected engine and estimate first.

## Public and local review

We compared the signed-out `/content-factory` page and the local studio side by side in memory at 1440 × 960 and 390 × 844. The public introduction to Content Factory describes the series workflow. Both the destination and the tool open the same composer. The project preview and specific starter pages are self-hosted routes. No private series was accessed.

| Path | Desktop | Phone |
| --- | --- | --- |
| `/content-factory` | The public page places a mode switch above the heading, a compact prompt form and a style grid. The local form includes the reference, clip source, seconds, count, shape, voice and estimate in one centered column. This puts the styles farther down. | The public form puts the action below the prompt. The local form stacks clip access, topic, duration and narrator before a full-width action. The local bottom navigation takes additional space. |
| `/content-factory/start/[id]` | A preview sits beside the inputs, steps and action. | Preview above the handoff and steps. The three starter links were opened individually. |
| `/content-factory/[id]` | A saved brief displays subject and two columns of shot and narration notes, with a return link. | The same brief uses one column. Interrupted reads have a retry action. Missing records return 404 and link back to Content Factory. |

The mode control and episode selector were originally hidden in Advanced. They now sit above the title and next to duration respectively. The phone view also uses tighter intro spacing to leave room above navigation. The local engine remains the default. The local length choices are 30 seconds and 1–5 minutes. No signed-in visual match is claimed.

Reuse includes [Fuobe](https://github.com/workingprototype/Fuobe) for preset interpretation and episode workflows, [TanStack Query](https://github.com/TanStack/query) for request state and [Zod](https://github.com/colinhacks/zod) for input checks, all MIT. The existing studio editor already owns video editing. These changes address series setup and recovery.

## Replay

Use a disposable illustrated owner copy, with demo mode off. Set `CHROMIUM_PATH` when necessary.

```sh
node scripts/check-content-factory-drafts.mjs --run 3435
node scripts/check-content-factory-drafts.mjs
node_modules/.bin/vitest run tests/content-factory*.test.ts tests/faceless-drafts.test.ts tests/viewer-storage.test.ts tests/starters-catalog.test.ts tests/record-pages.test.ts --maxWorkers=1
```

The browser checks all three starter links, a refused local address, two 2-minute episodes at 16:9, History, Frame by frame and review before rendering. Each width includes three interrupted reads, an interrupted save followed by a successful retry, reopening the edited brief and returning from an invalid series. The only series created is a preset-only draft. The check deletes that specific unmade draft and blocks generation, analysis and external network requests. The 36 local screenshots and report live under `coverage/content-factory-review`. The second command validates those records offline. Server tests cover synthetic job states separately. The browser run does not claim generated episodes.

All 103 focused tests passed.
