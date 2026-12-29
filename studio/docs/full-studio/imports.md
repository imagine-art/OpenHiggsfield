# Moving studio work to creative apps

Choose **Open Library**, download the work you want to move, then bring that file into the relevant import page. Each page builds a ZIP in the browser. It does not install anything, connect to another program, run an exported script or send a file to a provider. The user can inspect the script before exporting it. Start with a new folder and read the instructions on that page before using an archive.

The table compares public signed-out heading rectangles in CSS pixels, in order of left, top, width and height. The common 52 px navigation sits above the local tool. On desktop the primary action is 150 × 48 px, 32 px below the title. The 390 px layout moves the app rail below the action. Original SVG landscapes and a file tool replace the promotional footage and sign-up offer. The two Minecraft actions lead to file selection and block instructions. The Photoshop reference had an additional 8 px gap on the phone. The local heading and action use the same y positions as the other import routes.

| Route | 390 × 844 | 1440 × 900 | Archive and use |
| --- | --- | --- | --- |
| `/plugins/after-effects` | 73 / 136 / 245 / 60 | 399 / 124 / 642 / 144 | PNG or MP4 plus an ExtendScript for an open After Effects project. |
| `/plugins/blender` | 88 / 136 / 214 / 60 | 439 / 124 / 562 / 144 | PNG or MP4 plus a Python file for the Blender image collection. |
| `/plugins/davinci` | 61 / 136 / 268 / 60 | 369 / 124 / 703 / 144 | PNG or MP4 with a Resolve console snippet to add media to the pool. |
| `/plugins/figma` | 88 / 136 / 214 / 60 | 439 / 124 / 562 / 144 | SVG containing the selected PNG, plus the picture for direct placement. |
| `/plugins/minecraft` | 16 / 148 / 358 / 119 | 299 / 140 / 842 / 280 | Java Edition 1.20–1.20.1 resource pack for a single wool block. Keep the ZIP intact. |
| `/plugins/photoshop` | 87 / 144 / 216 / 60 | 436 / 124 / 568 / 144 | PNG and an ExtendScript that opens the picture as a new document. |
| `/plugins/premiere-pro` | 78 / 136 / 234 / 60 | 413 / 124 / 615 / 144 | PNG or MP4 and an import script for Premiere versions with ExtendScript support. |

The browser uses [fflate](https://github.com/101arrowz/fflate) (MIT) behind a package builder. The seven formats use fixed archive paths. The scripts contain no user filenames or credentials. Figma embeds the picture bytes and Minecraft uses a 64 × 64 pixel center crop. The studio's Library, Layers and Editor links support the rest of the workflow. The archives are independent of native plugin stores.

Run `node scripts/check-plugin-entry.mjs --run PORT` against an isolated demo studio. This uses [Playwright](https://github.com/microsoft/playwright) (Apache-2.0), the project's own drawing and a silent clip assembled with [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (MIT). It checks all fourteen page layouts and downloads, the picture, clip and script entries, rejecting an unsupported file, changing a block and crossing into the API page. `node scripts/check-plugin-entry.mjs` rechecks the recorded archive and screenshot digests under `coverage/plugin-entry/`. `tests/plugin-entry.test.ts` covers type, size, path and header validation.

The ten Python and ExtendScript files from these checks were parsed without executing them. Execution inside the external applications has not been tested. A native installed plugin or a signed distribution is outside this file exchange. Importing the media directly is also possible.

## Studio API

`/studio-api` exposes the model listing used by the Fuobe CLI. Choose image, video, audio, text or 3D, enter optional search words, and select **Read models** to issue a read-only request to this server. The table distinguishes simulated and unconfigured choices. The HTTP, JavaScript and POSIX shell examples use the same category and query. Credentials stay out of all three examples.

The public API guide placed its main heading at 411 / 542 / 617 / 72 px on desktop. The 390 px reference measured −38 / 519 / 466 / 56 px. The local page keeps the vertical positions and uses a narrower phone heading to prevent overflow. Its 52 px studio navigation replaces the 56 px developer strip. A link to access settings, a guide, app imports and a working model lookup replace account creation and a promotional media reel.

`node scripts/check-studio-api-entry.mjs --run PORT` compares every displayed model ID with the actual catalog response for image, video and audio, tests the empty result and follows the Blender import link. Only the access-denied response is simulated. `node scripts/check-studio-api-entry.mjs` checks the screenshots, recorded results and source under `coverage/studio-api-entry/`. `tests/studio-api-entry.test.ts` covers URL encoding, quoting, cancellation and rejection of malformed output. No generation or admin token is used.
