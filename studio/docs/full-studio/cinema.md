# Cinema

## Assemble a scene

Create or open a Cinema project. Its Home view has a main shot list. Each scene folder has its own list. Set the prompt, attach references, mention saved characters with @, and choose the camera and lighting in the Director’s Panel. On a phone, tap Director to open those controls.

1. Open **Shot list** and choose **Add current shot**. Repeat for each setup.
2. Use **Load** to restore a shot to the composer. **Update** copies the current composer back into that row while preserving every take. If a linked character was renamed, removed or given different references, check the current element and update the shot before loading it. Loading keeps the current engine selected.
3. Use **Add take** to pick a picture or video from the project or Library. Add another version to compare them. The check mark shows which version will be included in the edit. Detaching a take leaves the original in the Library.
4. Move shots with the arrows. **Open in Editor** creates a new, saved edit with the selected takes in the order shown. Videos use their measured length and stills use the shot duration. Review the cut there, adjust timing, add sound and export a movie.
5. **Scene ZIP** downloads the ordered original media, other takes, reference files, linked character pictures and a scene.json file that maps each shot to its settings and files. The download accepts up to 256 MB of media. Use the Editor for longer cuts.

The list is saved in this browser. Other devices, shared project links and private windows do not include it. The list refers to Library files. Download the ZIP before clearing browser data or deleting the underlying media. A changed scene in another tab must be reopened before editing again.

## Verification

Run `node scripts/check-cinema-sequence.mjs --run PORT` against an isolated loopback demo with disposable storage. It uses generated geometric test cards and a local character record. It exercises two screen widths, saves two independent setups, chooses between takes, changes shot order, reloads, restores a setup, compares ZIP entries with the original bytes and reads back the saved Editor timeline. It does not trigger a model call. Run `node scripts/check-cinema-sequence.mjs` to recheck the local evidence in `coverage/cinema-sequence/`.

The composer, Elements and project API come from [Fuobe](https://github.com/workingprototype/Fuobe) (MIT). The scene export uses [fflate](https://github.com/101arrowz/fflate) (MIT) and the studio’s Apache-2.0 editor. See [credits](../../CREDITS.md). [Backlot](https://github.com/Arfolomew/backlot) (MIT) has its own ComfyUI execution model. The shot list connects Fuobe’s existing draft, cast and media records directly so the same Library files can be edited without another server.

## Preview camera blocking

In a project open **Director**, choose **Blockout** and then **Build it here**. In Build, add a piece and set its position under Piece. Move the playhead, open Camera and enter a new camera position to set a key at that time. Use Shot to view the set through that camera and press Play. This preview uses the browser’s 3D renderer. Changing the prompt does not overwrite the scene geometry or keyframes.

`node scripts/check-cinema-blocking.mjs --run PORT` edits a piece and a camera key, uses undo and redo, checks that playback advances and compares actual rendered pixels at two times. It reloads, checks the saved position and key, changes the prompt and verifies that the scene data remains unchanged. It runs at 390 and 1440 pixels without rendering a generation. Run `node scripts/check-cinema-blocking.mjs` to recheck `coverage/cinema-blocking/` offline. This uses the existing Fuobe builder and [Three.js](https://github.com/mrdoob/three.js) (MIT).

## Cinema layout checks

The public Cinema entry (`/cinema-studio`) redirected to its project chooser. I measured the visible structure of the unauthenticated page on 29 December 2026 with Chrome at the two review sizes. The measurements use server-rendered markup and first-party stylesheets. The review did not load reference images, fonts or signed-in pages. For the workspace and starter flow I used the public Cinema guide (`/blog/cinema-studio-4-0-complete-guide`) to check the functions described there. These are guide-based checks of the signed-in area.

The old empty screen led with a large template grid and had no dedicated project rail. The new screen combines a rail, three original illustrated cards, a centered heading and a project action. Side cards cycle through available templates. The center one opens its template. With no templates, the center starts a blank project. The studio keeps its global navigation and Colab controls. The user's projects take precedence over templates after a film is created.

| Browser | Public rail width | Center card | Side cards | Heading top |
|---|---:|---:|---:|---:|
| 1440 × 900 | 240 | 277 × 156 | 200 × 112 | 319 |
| 390 × 844 | 57 | 124 × 70 | 90 × 50 | 217 |

`node scripts/check-cinema-layout.mjs --run PORT` verifies the measured layout, navigates to the starter route and creates a draft from it, edits and reloads its prompt, opens a missing project, then recovers from a simulated project list error. It simulates the initial empty project list and the temporary read failure. Other requests for project lists, project creation and draft loading use the local demo. Offline review uses `node scripts/check-cinema-layout.mjs` and `coverage/cinema-layout/`. The three visible poster positions reuse Fuobe's template selection and navigation. [Embla Carousel](https://github.com/davidjerleke/embla-carousel) (MIT) was considered. The chooser has three fixed positions and moves the selection using two buttons, without drag gestures or a scrolling track.

The final test used the media-free studio's built-in procedural cover artwork. Run `node scripts/check-cinema-layout.mjs --source PORT` on an isolated source edition to verify every visible image loads, in addition to the same controls and geometry checks. The missing-project check requires HTTP 404, a working Cinema link and no browser errors. The section link now waits for hydration because the server sees the shared error route and the browser sees the missing project's address.

## Review and reuse Library takes

In **Library**, press **Select** and choose one result. **Take inputs** shows its prompt, local input downloads and the settings kept by the studio. Where the original request and actual model inputs differ, switch between them. **Reuse settings** is available when the originating studio accepts the saved run. **Save settings** downloads a JSON record with local file links. Download each source file separately to keep a copy of its bytes. External addresses, arbitrary provider options and account data are excluded from the download. Local color grades include the numerical grade controls.

Select two finished images or two finished videos and press **Compare**. Drag the divider or use its arrow keys. **Play both** runs the video takes in sync with the newer take's sound. Press the heart to keep a favorite, or use **Open in Editor** in the input dialog to start editing a chosen file. On phones the selection toolbar puts the favorite action under More.

The equivalent assets area is private. I reviewed the public account and assets guide for its organization, search, favorite and reuse flows. The Library now reuses the existing [Fuobe](https://github.com/workingprototype/Fuobe) (MIT) comparison component for two video versions. [MediaSyncView](https://github.com/Rogala/MediaSyncView) is GPL-licensed and [video-compare](https://github.com/LiangrunDa/video-compare) (MIT) would duplicate the synchronized player that is already installed.

Run `node scripts/check-cinema-history.mjs --source PORT` on a disposable media-free edition or `node scripts/check-cinema-history.mjs --run PORT` on a disposable demo. The test makes original moving color cards in Chrome and saves two exposure versions through the studio's local grade endpoint. It verifies synchronized playback, the divider, favorite persistence, the downloaded settings, original input bytes and the chosen clip in a new saved edit. No model generation is involved. Use `node scripts/check-cinema-history.mjs` for offline evidence checks in `coverage/take-history/`.
