# OpenHiggsfield architecture

The studio is a React app that can run on a static host. The browser owns the
project library. A tool can edit media in the browser, ask a local service to
run a model, or send a request to a provider the user connects.

## Where the app starts

| Entry point | What runs |
| --- | --- |
| [Web app](browser-studio/apps/web/src/main.tsx) | Vite builds the site in `browser-studio/apps/web/dist`. The [router](browser-studio/apps/web/src/kit/router.ts) reads the URL after `#`, so links to tools work without server rewrites. |
| [Source checkout](browser-studio/scripts/start.mjs) | In `browser-studio/`, `npm start` starts the [Node helper](browser-studio/apps/runner/src/server.ts) on loopback. It serves the built app and handles computer voices, Replicate and ComfyUI requests. With `npm run dev`, Vite serves the page alongside the helper. |
| [Desktop launcher](runtime/launch.mjs) | Serves the built site and starts the [media runner](runtime/server.mjs). It pairs the page with the runner for the session and can connect to a separate ComfyUI installation. The [runtime](runtime/package.json) has its own dependencies. |

## Follow an image request

1. The [feature registry](browser-studio/apps/web/src/features.ts) loads the Image screen on demand. The screen builds a [generation request](browser-studio/packages/contracts/src/model.ts) from the selected model, prompt and media.
2. [`run` in the web app](browser-studio/apps/web/src/kit/studio.ts) looks up the model's [provider](browser-studio/packages/providers/src/index.ts), checks required inputs and asks the user to connect a missing source.
3. [`generate` in studio-core](browser-studio/packages/studio-core/src/jobs.ts) records a waiting creation. It keeps links to the source assets in the library and removes their local IDs from the request sent to the adapter.
4. The adapter runs the job. For example, the [pixel art adapter](browser-studio/packages/providers/src/adapters/browser-image.ts) calls a function supplied by the page to load [on-device tools](browser-studio/packages/on-device/src). A [ComfyUI adapter](browser-studio/packages/providers/src/adapters/comfyui.ts) instead submits a workflow to the configured server.
5. The job stores each result as a media blob in the [library](browser-studio/packages/studio-core/src/library.ts). If the provider supplies a job handle and supports `resume`, the studio can collect the result after a reload. Stopping the wait in the browser may leave an accepted job running at the provider.

## Editing Room

[Editing Room](browser-studio/apps/web/src/features/editor/index.tsx) opens a multitrack timeline in its own [editor document](browser-studio/apps/web/editing-room.html). The [Freecut adapter](browser-studio/vendor/freecut/adapter.tsx) exchanges media, project summaries and rendered files with the studio through the [room interface](browser-studio/apps/web/src/features/editor/room.ts). The editor can export a project archive with the original media.

Existing linked timelines and Moments use the [linked editor](browser-studio/apps/web/src/features/editor/linked-edit.tsx). Its portable timelines and the multitrack archives have separate import paths.

## What persists

The [IndexedDB schema](browser-studio/packages/studio-core/src/database.ts) separates media, creation records, projects, edits, flows and trash. A browser profile keeps a separate database for each origin. Changing the hostname or port can make the library look empty. To move work, use the [project](browser-studio/packages/studio-core/src/bundle.ts) or [timeline](browser-studio/packages/studio-core/src/edit-bundle.ts) export, including its media.

[Source settings](browser-studio/packages/studio-core/src/keys.ts) use session storage for keys entered in the page unless the user chooses to remember them in local storage. A key entered at the [launcher prompt](runtime/provider-prompt.mjs) stays with the local process. The page receives a session token. The standalone runtime reads `IMAGINEART_API_KEY`. The [Node helper](browser-studio/apps/runner/src/imagineart.ts) started by `npm start` reads `IMAGINE_API_KEY` for its own ImagineArt requests.

Cinema and Canvas use Yjs for shared rooms. The optional [WebSocket relay](browser-studio/scripts/rooms.mjs) forwards updates between connected participants. It keeps no project archive.

## Where to make a change

| Change | Start here |
| --- | --- |
| Screen or shared control | [Features](browser-studio/apps/web/src/features), [web kit](browser-studio/apps/web/src/kit) and [UI components](browser-studio/packages/ui/src) |
| Camera presets or scene rendering | [Catalog](browser-studio/packages/catalog/src) and [scenes](browser-studio/packages/scenes/src) |
| Model inputs or provider behavior | [Contracts](browser-studio/packages/contracts/src) and [provider adapters](browser-studio/packages/providers/src/adapters) |
| Local model files or launcher workflows | [Model selection](runtime/models.mjs) and [runtime workflows](runtime/workflows) |
| Optional Python tools | [Module catalog](browser-studio/apps/runner/src/module-catalog.ts), [job management](browser-studio/apps/runner/src/module-jobs.ts) and [adapters](browser-studio/apps/runner/src/modules) |
| Published prices and batch estimates | [Rate refresh](browser-studio/scripts/rates), [saved prices](browser-studio/apps/web/src/data/rates.json) and [Rates](browser-studio/apps/web/src/features/rates) |

Features share code through the web kit or package entry points. Keep each
feature independent of the others. The [boundary checker](browser-studio/scripts/check-boundaries.mjs)
lists allowed imports and runs with `npm run check:boundaries` in `browser-studio/`.
