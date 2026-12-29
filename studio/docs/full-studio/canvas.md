# Canvas in the full studio

## Make a film on this computer

1. Open **Canvas → Pixel art film → Use template**. The same board is available from **Templates** and the [project guide](http://localhost:3000/canvas-intro).
2. Change **Object** and **Title**. A short English description with one object works best. To work offline, open **Advanced** in the Pixel art step and select the five original files together. Otherwise **Run all** asks before downloading up to 62.5 MB. Cancel leaves the board intact.
3. Keep the tab open. Watch the picture step verify files and draw, then watch the clip render. **Stop all** cancels the active work on this page. Fix an invalid description or seed and choose **Retry**, or press **Run all** to resume the sequence. A title change reuses the stored sprite.
4. Download the transparent PNG from Pixel art or the MP4 from Film. On a phone, use **Nodes** for full-size controls. Reopen the board from **My boards**.

The [recorded production run](./canvas-film.json) took 6.902 seconds on this Mac including a stopped render and retry. The stored PNG matched the download. The film recipe used that exact PNG. An offline playback check in Chrome played the exported 1080 × 1080 MP4 from start to finish. It observed 96 distinct frames over four seconds. To repeat with the saved film, set `CHROMIUM_PATH` to Chrome and run `node scripts/check-studio-playback.mjs canvas --run`. No provider jobs were submitted. The browser used the [MIT L-P1 model](https://huggingface.co/AnticPan/mini-pixel-art) with [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) under MIT. The title animation runs in Kinetic. The separate **Motion postcard** template offers a local Z-Image Turbo route for a photographic background. That route needs a working local model installation.

## Layout review on 29 December 2026

The public board list (`/canvas`) and public introduction (`/canvas-intro`) were viewed alongside the studio in isolated browser contexts. Public frames stayed in memory. Measurements are CSS pixels at 1440 × 960 and 390 × 844. Evidence files contain the local studio only.

| Route and width | Difference observed | What changed and what was checked |
| --- | --- | --- |
| /canvas at 1440 | The previous list had a left-aligned heading at x44, permanently open search and templates below several rows. The public screen had a centered two-line title and a board switcher starting at x128. | The studio now uses a centered 40 px title, original illustrated workflows and an 1184 px navigation row at x128. The 32 px search control starts at x1280, y402 on both pages. |
| /canvas at 390 | Action buttons occupied several rows and finding a template meant scrolling past every board. | The 32 px title, compact workflow links and one 358 px navigation row fit the phone. Search is at x342, y386 on both pages. The template link opens the full collection. A follow-up adjustment keeps the view selector below the phone header when a template link scrolls into place. |
| /canvas-intro at 1440 | The studio lacked a distinct introduction. The public page led into the board from a centered headline and illustrated example. | Added a 48 px two-line heading at y164, a 48 px action and an original landscape illustration linked visually to a description and titled shot. All eight project selectors change the steps and destination. |
| /canvas-intro at 390 | The guide needed a compact action, visible illustration and stacked steps. | The 32 px heading starts at y100. The next section heading starts at y672. The board action, examples and all five disclosure controls worked without horizontal scrolling. |

The studio retains its own navigation, typefaces, artwork, words, model settings and direct creation controls. It opens local boards in place of a commercial sign-in panel. The guide offers hardware choices in place of subscriptions. The timing of commercial animations, private editor styling and signed-in accounts were outside the public comparison.

## Editor and room review

The editor is behind sign-in on the reference service. The review used its workflow guide (`/creator-hub/help-center/tools/how-do-i-use-canvas`) and board guide (`/enterprise-help-center/platform/canvas-first-workflow`). The local editor uses [Fuobe](https://github.com/workingprototype/Fuobe), [React Flow](https://github.com/xyflow/xyflow) and [cmdk](https://github.com/dip/cmdk), each under MIT.

- Desktop checks connected the steps, rejected a mismatched port without losing a wire, moved the title, reconnected and undid the wire, then compared all positions, values and links after reloading. A duplicated board retained independent edits on a phone.
- The **Find on canvas** control searches prompts, tables, comments, replies, text, notes and groups across pages. The zoom selector offers 25% through 200%. A browser check on the production build switched to a second page, found the first page’s prompt, checked selection and position on desktop, then found the title at phone width. It also checked the map toggle and measured the board transform at 25%, 200% and 50%. Desktop users can hide the mini map. Wiring and drawing use the desktop board. Phones use **Board** and **Nodes**.
- Rooms synchronize edits in an invited working copy, support view-only links, revocation, revision recovery and closure. Uploads, generation results and model execution stay private. Three browser sessions verified synchronization, viewer access, recovery and revocation. A room expires after 24 hours.
- Browser checks cover /canvas, /canvas/start/[id], /canvas/[id] and /canvas/try/blank. For /canvas/draft/[id] and /canvas/saved/[id] they also exercise missing or inaccessible boards. Account persistence and isolation have route tests. No live sign-in was attempted.
- The commercial guide also describes in-board calls, a separate team chat, a linked Cinema feed and running models directly from a shared board. Those capabilities are absent from this room implementation. The guide does not claim cross-account file access or generation rights.

## Reproduce the checks

Use a disposable local owner installation with no keys. The view, navigation, author and room checks use loopback only and block generation requests. Set CHROMIUM_PATH to your local Chrome executable when Playwright has no managed browser. The pixel check additionally requires a non-demo installation with the original verified model and runtime files. It verifies the files before starting inference.

```sh
node scripts/check-canvas-views.mjs --run PORT
node scripts/check-canvas-navigation.mjs --run PORT
CANVAS_EVIDENCE=coverage/canvas-author node scripts/check-canvas-author.mjs PORT
CANVAS_EVIDENCE=coverage/canvas-room node scripts/check-canvas-room.mjs PORT
node scripts/check-canvas-pixel.mjs --run PORT --models DIR --runtime DIR
node_modules/.bin/vitest run tests/canvas*.test.ts --maxWorkers=1
```

The local captures and measurements are in coverage/canvas-views, coverage/canvas-navigation, coverage/canvas-author, coverage/canvas-room and coverage/canvas-pixel. Run the views, navigation or pixel check with no arguments to verify an existing evidence directory offline.
