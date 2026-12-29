# Interactive games

Choose `/games-intro` for a starting brief, `/playable-intro` for a live demonstration, or `/playable` to return to the editor. The two original mechanics work with a mouse, keyboard or touch. In the memory game turn tiles to find six pairs. In the timed challenge catch the moving star ten times. Pause and resume or replay a round. The timer stops when the page is hidden.

Edit the name, colours, time limit and picture. Use a local PNG, JPEG or WebP and check the square crop. Current work and six saved versions use the studio's per-viewer storage on this device. **Save project** writes editable settings and picture to a file. Open it on another device to continue. The photo also travels in the exported game. Share a file only if you have permission for its contents.

**Save HTML** produces a playable file. **Save ZIP** packages the same game as `index.html` and verifies the package before offering it. Both embed the picture and need no server. A destination button can open an HTTPS link after a round. That button stays off in the preview. An Advanced setting targets a host providing the [MRAID interface](https://iabtechlab.com/standards/mobile-rich-media-ad-interface-definitions-mraid/). It uses the host's open action. This is a host integration point. No ad-network acceptance, sponsored distribution or live campaign was tested.

## Design and review

[Fuobe](https://github.com/workingprototype/Fuobe) (MIT) supplies account-aware storage, image measurements, page frame and client hooks. [fflate](https://github.com/101arrowz/fflate) (MIT) creates and checks archives. [Phaser](https://github.com/phaserjs/phaser) and [Colyseus](https://github.com/colyseus/colyseus) were considered. The chosen games need an offline, dependency-free document with a dozen accessible controls. Their short rule loops need neither a multiplayer server nor a bundled graphics engine. The editor loads fixed code in a script-only sandbox, allows only data images, validates imported projects and escapes text before including it in the document.

Run `node scripts/check-playable.mjs` to verify the recorded captures, project data and both downloads. Run `node_modules/.bin/vitest run tests/interactive-games.test.ts --maxWorkers=1` for current input, export and transport checks. A fresh browser run needs CHROMIUM_PATH and `--disposable 3435` against a private loopback build. It plays through both games, restores an earlier version and opens the saved HTML in a fresh document. No network destination is clicked.

| Page | 390 reference and local observations | 1440 reference and local observations |
| --- | --- | --- |
| Games | Heading x16 y116, 358 × 192 on both. The form is 358 × 254. Moved the form 20 px lower after review to align it at y392. | Heading x368 y148, 704 × 216 on both. Form x368 y456, 704 × 194 on both. |
| Intro | Both have a 52 px header and first scene below it. Reduced the example height for smaller phones. | Full viewport scene behind the header. The local example is a playable document in an isolated frame. |
| Editor | Public response exposed a 390 × 792 workspace shell. The local editor starts at y52 with the live preview first and editing controls below. | Public workspace and local editor start at y52 and measure 1440 × 848. Local controls sit to either side of the live preview. |

Both viewports cleared all six pairs and caught ten targets. The local HTML played through to ten hits again without the editor. Reopening the JSON restored the chosen title, 60-second duration, palette and embedded photo. The ZIP file contained one byte-identical HTML document.
