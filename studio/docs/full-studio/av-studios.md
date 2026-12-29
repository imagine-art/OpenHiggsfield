# Audio and video studios

These checks use a signed-out public reference and a disposable, illustrated, self-hosted studio at 390 × 844 and 1440 × 900. Public entry pages and authenticated workspaces have different controls. When the public page did not expose the work surface, the comparison used the published guide. The recordings below show the local controls. They do not establish a pixel match inside someone else's account.

## What to try

| Studio | Work through the screen | Evidence check |
| --- | --- | --- |
| [Audio](http://localhost:3000/audio) | Open Join, add two recordings, change their order, set an overlap, reload and choose **Save WAV**. Download the mix or send it to Editor. The browser joins up to three minutes of mono or stereo recordings. | `node scripts/check-audio-studio.mjs` |
| [Lipsync](http://localhost:3000/lipsync) | Add a portrait and speech. Use a video and a compatible mouth synchronization model to revoice footage. Noise reduction runs when uploading. Voice isolation runs as part of a job. Both switches are optional. | `node scripts/check-lipsync-studio.mjs` |
| [Shorts](http://localhost:3000/shorts) | Select a look, add footage, drag either edge or type exact times, and choose an orientation. **Edit original selection** opens a new editable timeline with both handles and the uncut source. The separate render button uses the chosen restyling engine. | `node scripts/check-shorts-studio.mjs` |
| [Edit Video](http://localhost:3000/video-edit) | Upload footage, add an instruction, review the model and preview the clip. A temporary upload error keeps the selection available for retry. | `node scripts/check-video-inputs.mjs video-edit` |
| [Extend](http://localhost:3000/extend) | Add the clip to continue and describe the next moment. Check the selected model and its setup requirements before rendering. | `node scripts/check-video-inputs.mjs extend` |
| [Mixed Media](http://localhost:3000/mixed-media) | Pick a look, adjust the selection and frame rate, and save a custom color in Advanced settings. Switch to Smooth, reload and return to Per frame. The manual rate and selection are restored and used in the estimate. | `node scripts/check-mixed-media.mjs` |
| [Video Tools](http://localhost:3000/video-tools) | Open Trim and mark the time interval. **Save MP4** uses the browser to write the selection with its sound to Library. **Trim** runs the selected engine. | `node scripts/check-video-tools.mjs` |

## Coverage and limits

The checks verify existing evidence offline. To make fresh evidence, append `--source PORT` on a disposable media-free release using the open engine, with the real local speech from `check-local-speech.mjs` and the original calibration movie from `check-editor-export.mjs` available. Each run writes test assets and edits. They belong on a temporary store. The browser aborts external requests and model submissions. Playback, code-driven video rendering and saved file checks use local data.

- Audio checks navigation through 15 modes. A linear half-second overlap rejoins two excerpts of the recorded voice. The check compares the resampled waveform, verifies a retry after an injected storage failure and follows the saved asset into Editor. Output is 48 kHz PCM.
- Lipsync, Extend and Edit Video check upload recovery and persistence. The saved test reel plays at 1920 × 1080. The checks do not run the selected models.
- Shorts checks both a rejected short clip and an eight-second synthetic test card. It keeps 1.1–6.9 seconds after reopening. The saved Editor document retains the eight-second original. A missing session shows the unavailable page. Separate API tests in `tests/shorts-api.test.ts` exercise simulated sessions and take selection.
- Mixed Media checks invalid color feedback, a restored six-digit color, a two-second selection and a nine-frame-per-second estimate. The test changes tabs and reopens the same look.
- Video Tools checks 13 mode routes, a simulated storage interruption, playback, picture dimensions, decoded audio, the downloaded MP4 against the stored bytes and the saved Editor source. The 1.5-second selection allows for audio encoder padding.

Browser evidence lives under `coverage/` in `audio-studio`, `lipsync-studio`, `shorts-studio`, `studio-video-edit`, `studio-extend`, `mixed-media` and `video-tools`. Each directory has a hash-checked `evidence.json` and screenshots at both widths.

## Reused components

[Fuobe](https://github.com/workingprototype/Fuobe/blob/main/LICENSE) provides the studio, trimmer, shared media slots, scene detector and file store under MIT. The Editor timeline and film writer are covered in [credits](../../CREDITS.md). MP4 output uses [mp4-muxer](https://github.com/Vanilagy/mp4-muxer/blob/main/LICENSE) under MIT. The browser tests use [Playwright](https://github.com/microsoft/playwright/blob/main/LICENSE) under Apache-2.0. The browser audio path uses Web Audio, the studio's crossfade curves and its PCM writer.

## Entry pages and workspaces

The signed-out measurement used only visible structure and stylesheet layout. First-party controls, example assets, symbols, fonts and page code are not included in the project. The public header measured 52 px. On this installation active tools use the existing workspace navigation. At 390 px the main title row is 56 px with shortcuts in the bottom bar. At 1440 px the workspace has 101 px of global navigation above its tool controls. This keeps account setup and local files available as a person moves between studios.

| Route | Public reference at 390 and 1440 | Local controls at the same widths |
| --- | --- | --- |
| Audio | The audio page at `/audio` showed the signed-out header without a readable work surface. | A scrolling mode strip above the phone workspace keeps the active mode visible. At desktop width there is room for the wider selection of modes. The local join panel retains order, fade curve and amount. |
| Lipsync | The public Lipsync entry at `/lipsync-studio` showed a promotional title block of 310 × 224 and 1024 × 112. The voice and video guide at `/creator-hub/help-center/ai-models/how-do-i-use-lipsync-voiceover-and-aspect-ratios` describes the inputs. | The working panel places the optional face or video next to the required voice. Noise reduction and pre-generation isolation have distinct labels. Both widths show the missing model requirements before running. |
| Shorts | The public Shorts entry at `/shorts-studio` presented a gallery with a centered heading. A dedicated mobile probe of the short alias did not load. The workflow guide at `/creator-hub/help-center/tools/how-do-i-use-shorts-studio` describes presets, clip upload and output. | The phone has two header rows totaling 104 px, followed by the look gallery and a shortcut that scrolls to clip setup. Desktop keeps the setup panel at the right of the gallery. |
| Edit Video and Extend | The edit address at `/video-edit` showed a header with an empty work area. The public extension entry at `/ai-video-extender` is a separate acquisition page. The direct /extend alias returned a missing page at both widths. | The video uploader, preview, prompt and model selector form a single composer at both widths. A temporary upload interruption waits for a retry. The Edit Video panel also accepts references. |
| Mixed Media | The signed-out Mixed Media address at `/mixed-media` did not present the authenticated controls at either width. | On the phone the preset and clip panels stack. The guide remains a tab. On desktop the editor sits beside the gallery. Saved color settings return after switching away and reopening. |
| Video Tools | The public /video-tools alias returned a missing page at both widths. The editing workflow at `/creator-hub/help-center/tools/how-do-i-use-editing-room` describes clip selection, edge adjustment and export. | The trim player places the start and end on separate rows on phones, alongside each other on desktop. Keyboard changes, time entry and draggable edges use the same selection. |
| Editing Room | The signed-out editing page at `/editing-room` had a 52 px header over an empty workspace. The guide at `/creator-hub/help-center/tools/how-do-i-use-editing-room` describes shot detection, range edits, comparing and exporting. | The phone stacks the preview, timeline and edit controls. At desktop width the edit stack and export move into a 350 px side panel. The local title block measured 358 × 78 on the phone and 421 × 39 on desktop. |

## Editing Room

Open `/editing-room` or use **Open selection in Editing Room** on Video Tools → Trim. Pick a local video up to ten minutes long. The scene detector suggests shot boundaries. Place the preview cursor and use **Split here** to mark another. Select a shot or adjust the range with its handles. Paint a mask before applying an effect to limit the change to a region. Stack up to 24 edits and compare with **Original**. Hide an edit to keep its settings without rendering it.

Exposure, monochrome, pan and zoom are local video transforms. For a model edit, choose **Selection**, save the MP4 and open the matching tool from the result. The target studio handles setup, pricing and submission. After it finishes, return to the room and use **Insert result** to select the finished video from Library. The inserted video is fitted to the marked interval with the original audio retained. Drafts persist in the current browser tab. The Library holds the saved MP4 across sessions. The browser export has a 200 MB limit.

`node scripts/check-editing-room.mjs` verifies the recorded local movie, original and edited pixel samples, unchanged pixels outside a brush stroke, restored layers, muted zoom, audible output and the handoff into Edit Video. The screenshots and generated MP4s are in `coverage/editing-room/`. This check exercises the local compositor. Any model work in a linked tool needs a suitable configured engine.

## Video swap

The public entry at `/genjutsu` has a two-tab teaser. Its heading measured 269 × 51 at 390 and 504 × 95 at 1440. The tool guide at `/creator-hub/help-center/tools/how-do-i-use-genjutsu` was the reference for the working version. The local studio opens directly into eight edit modes with the reference, clip and prompt in reach. A scrolling mode strip and stacked fields keep the phone layout within 390 px. Desktop shows the wider work surface. Signed-in visual parity remains unverified.

Run `node scripts/check-genjutsu.mjs --source PORT` against a disposable illustrated build with demo disabled. This uses an original eight-second moving test card and a separate reference picture. It checks all modes, a missing reference, a 1–5 s trim, reload, the actual estimate request and removal. The test blocks model submissions. Run `node scripts/check-genjutsu.mjs` to verify both sets of local screenshots, inputs and source hashes in `coverage/genjutsu/`.

## Hook check

The signed-out page at `/virality` returned 404 at both sizes, with no public controls to measure. The local studio has a browser-only video chooser, timeline, seven findings and a downloadable report. Chrome may lack text and face detectors. The report marks those measurements unavailable. Motion, contrast, sound, format and shot changes are observations of the supplied clip. They cannot predict reach.

After making the test film with the editor export check, run `node scripts/check-virality.mjs --source PORT` on an illustrated studio with demo disabled. This checks recovery after a corrupt MP4 and verifies the measurements, download, tab reload and deletion without any upload. Run `node scripts/check-virality.mjs` to inspect the recorded results in `coverage/virality/`.

## Explainer

The public guide at `/blog/ai-video-from-text-and-url` describes a topic, links or documents followed by format, timing and narration choices. On the public desktop page the heading occupied 440 × 99 px. The local studio puts a 56 px title row above the topic on the phone. On desktop the form sits beside saved episodes. In both layouts the style chooser and inputs come first. The overflow menu contains motion, background sound and a stop for script review. The public phone version has a two-line heading at y 254 and a 338 × 40 topic field. Its signed-out entry is shared with the channel builder. The self-hosted page opens directly in the editing workspace.

Type a topic or attach a document and choose a duration. The tab remembers the topic, style, duration, shape, animation mode, subtitles, background sound and script review choice. Reattach files, links and any narrator sample after a reload. Opening a template takes priority over the saved topic and its corresponding look.

`node scripts/check-explainer.mjs --source PORT` verifies the topic and source chip, invalid length, actual price estimate, reload, starter link, prefilled settings and missing episode state. `node scripts/check-explainer.mjs` checks both sets of local evidence under `coverage/explainer/`. `tests/explainer-documents.test.ts` separately exercises document reading and creation for review against isolated local test services. No paid provider or model is called by these checks.

## Scene detection

The signed-out reference at `/katana` exposed a 52 px header without accessible editing controls at either width. The workflow follows the public tool guide at `/creator-hub/help-center/integrations/how-do-i-use-katana`. The local panel shows the clip, shot boundaries, subject photos and a collapsible set of instructions and sound controls. On phones the controls stack under the clip. Desktop keeps them centered in a wider panel.

Run `node scripts/check-katana.mjs --source PORT` on an isolated illustrated studio with demo disabled. The browser creates an original eight-second reel with a hard cut at four seconds, checks the empty state, measures the cut, adds a subject and reloads the plan. The local estimate confirms the two contiguous intervals. It also restores the fixed interval and checks that removing the clip clears its cut list while leaving the subject. `node scripts/check-katana.mjs` verifies the recorded results in `coverage/katana/`. Recreating the subject with a model is a separate operation.

## Short-form routes

The six launch routes use the 52 px common header, local illustrations and original examples. Signed-out page measurements below are CSS pixels for heading left, top, width and height. The illustrations and lettering on each site are different. The phone gallery caps its heading at the viewport edge to keep the whole page scrollable vertically. Where the public page has a graphical title the replacement uses real heading text.

| Entry | 390 × 844 | 1440 × 900 | Local workflow |
| --- | --- | --- | --- |
| `/explainer-intro` | 16 / 252 / 358 / 192 | 340 / 260 / 760 / 216 | Full-height art with a nine-image selector, an action to open Explainer and three editable templates. |
| `/faceless-studio` | 65 / 254 / 260 / 62 | 500 / 155 / 440 / 99 | Theme selector and channel idea field. The tab checks for an existing channel idea before replacing it. |
| `/faceless-studio-intro` | 16 / 150 / 358 / 108 | 288 / 118 / 864 / 128 | Four themes with back and forward buttons. The idea and chosen category reopen in the channel creator. |
| `/script-to-video` | 20 / 222 / 350 / 96 | 468 / 302 / 505 / 64 | Write an original script, export the exact text or adapt it in Explainer. Use Channels to import a saved script without rewriting it. |
| `/shorts-studio` | -10 / 100 / 410 / 42 | 515 / 100 / 410 / 42 | Filtered gallery and clip upload with cancellation. Selecting a style opens the matching preset in Short Clips. |
| `/shorts-studio-intro` | graphic | graphic | Full-height illustration with direct start and browse actions. The gallery uses the installed style catalog. |

Run `node scripts/check-short-form.mjs --source PORT` against an isolated illustrated build. At both widths it checks entry layouts, theme selection, draft conflict, exact script download and handoff, filters, video validation and arrival in the clip editor. `node scripts/check-short-form.mjs` rechecks captures and source hashes under `coverage/short-form/`. The checks use an original silent moving card. They never start a model.

## Sound and narration routes

The signed-out audio entries fall into four workflows. All use the 52 px common header. The comparison measurements are heading left, top, width and height, in CSS pixels. The local pages keep synthesis and recording permissions visible. They use open voice models or recordings supplied by the user. No licensed sound library is included.

| Entry | 390 × 844 | 1440 × 900 | Local workflow |
| --- | --- | --- | --- |
| `/ai-podcast-generator` | 20 / 232 / 350 / 96 | 399 / 302 / 642 / 64 | Opens Dialogue for a multi-speaker recording. |
| `/ai-voice-generator` | 20 / 126 / 350 / 96 | 389 / 252 / 662 / 128 | Choose one of four browser voices and review the text, speed and local files before synthesis. |
| `/ai-voice-over` | 62 / 150 / 267 / 48 | 531 / 284 / 377 / 64 | The same voice controls with a direct path into an Editor timeline. |
| `/epidemic-sfx-intro` | 23 / 308 / 345 / 65 | 407 / 245 / 626 / 120 | Sound design from an original prompt or a video. Choose one of four sound examples to prefill Sound effects. |
| `/musical-cards` | 58 / 76 / 274 / 54 | 538 / 70 / 363 / 75 | Draw a greeting, add a personal recording, save the picture or open the timed image and sound in Editor. |
| `/text-to-speech` | 20 / 116 / 350 / 96 | 389 / 252 / 662 / 128 | The browser voice panel uses the installed Kokoro adapter. Download and synthesis each need the user's action. |
| `/voice-cloning` | 27 / 140 / 336 / 48 | 483 / 272 / 474 / 64 | Carry narration to Speech. Adding a voice sample requires permission before it can be uploaded. Review the model and settings in Speech. |

The `/audio` tool itself was measured separately with its 15 modes. For the launch checks run `node scripts/check-audio-entry.mjs --source PORT` on a disposable illustrated studio after the local speech check. This reuses the saved WAV, verifies a card's PNG and sound against Library bytes, and checks speech review with synthesis disabled. `node scripts/check-audio-entry.mjs` checks the recorded evidence under `coverage/audio-entry/`.

### Offline script review

With an isolated demo, all remote providers absent and no model helper detected, the Explainer topic goes through the offline writer. Choosing **Review the script first** stops it before rendering. The test edits the first scene description, checks the saved status, reloads the episode and compares the original and saved narration. No voice or picture is rendered. The offline writer is a deterministic fallback. Its result is recorded as simulated.

Use `node scripts/check-explainer-review.mjs --run PORT` against a fresh, throwaway demo studio. The check refuses a server with a configured model provider or an available local helper. `node scripts/check-explainer-review.mjs` verifies the saved paired screenshots and source hashes under `coverage/explainer-review/`.

## Clip preparation routes

The measurements below describe the public heading in CSS pixels as left, top, width and height. All three entries keep the 52 px navigation. The original local art is inline SVG. The swap guide has a separate address so a direct link to the studio can keep the active clip.

| Entry | 390 × 844 | 1440 × 900 | Local workflow |
| --- | --- | --- | --- |
| `/lipsync-studio` | 40 / 152 / 310 / 224 | 376 / 152 / 1024 / 112 | Prepare a portrait or video and a recording. Continue into Lipsync to review the chosen model and voice. |
| `/mixed-media-intro` | 16 / 168 / 358 / 144 | 320 / 168 / 800 / 112 | Compare two illustrated looks. Browse the live gallery with previous and next controls, then open the selected style in Mixed Media. |
| `/genjutsu` | 61 / 569 / 269 / 51 | 468 / 597 / 504 / 95 | The guide at `/genjutsu-intro` shows the available changes. Open one to select its tab at `/genjutsu`. |

Run `node scripts/check-video-entry.mjs --source PORT` against a disposable illustrated build. This tests missing inputs, switching the input type, opening both uploads in Lipsync, carrying a selected look and opening Restyle from the eight owner tabs. It uses a local drawing, a silent test clip and the previously verified local speech recording. `node scripts/check-video-entry.mjs` rechecks the browser evidence under `coverage/video-entry/`. The generation stage remains a separate user action.

## Cel Video

| Entry | 390 × 844 | 1440 × 900 | Local workflow |
| --- | --- | --- | --- |
| `/genkai` | 49 / 385 / 292 / 73 | 514 / 629 / 412 / 103 | Choose footage or resume a draft. Set the range, choose a look and palette references, preview a frame and export a movie with the original soundtrack, silence or another recording. |

The measurements are public heading left, top, width and height, in CSS pixels. Under the 52 px navigation the wide layout places both first actions side by side over full-width art. The phone version stacks them under the heading. A sticky desktop player and one-column phone editor keep the range and preview next to the settings.

The direct render is a local drawing effect. Each frame goes through the chosen palette, contours and optional moving speed lines, then the Editor combines it with the selected audio. A separate action creates a custom Short Clips preset with the reference images and opens the original video and selected time range there for model review. That workflow requires the user's choice to run a video model.

`node scripts/check-cel-video.mjs --source PORT` uses the original moving test card and saved browser speech at both sizes. The check restores the draft, exports four seconds, decodes sound and picture, compares a drawn pixel, verifies identical Library and download bytes, then checks reopening and the model handoff without rendering through a provider. Recheck with `node scripts/check-cel-video.mjs` under `coverage/cel-video/`. The MP4 encoder uses [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (MIT) through the Editor.
