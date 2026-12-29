# Studio tools

Open `#/todo` for direct links. The registry tracks screen placeholders. An empty list does not guarantee parity with a hosted service. These are the supported workflows.

| Screen | Implementation and constraints |
| --- | --- |
| [Remove a background](subject/review.md) | Choose Quick in Layers or Canvas for compact U²-NetP subject cutouts, up to 5 MB. The 600 × 640 example was verified on this Mac. |
| [Layers](layers/review.md) | Paint a selection, lift or erase it, then edit text, masks, opacity, position and scale. Exact area fills with nearby texture on this device. Save a layered OpenRaster file to reopen your stack. Share a visible PNG when hidden pixels need to stay private. |
| [Storyboard → Animatic](animatic/review.md) | Mix a soundtrack and one recording per shot. Preview before exporting. **Export animatic** keeps an editable timeline and its source files in this browser. Use **Reopen edit** from Library to adjust linked audio and captions. |
| [Storyboard → Cinema](storyboard/review.md) | Create up to eight shots, add cast pictures, redraw one camera sketch or use a connected Z-Image model for a draft. Compare the previous still. **Open in Cinema Studio** saves the selected pictures and cast. Copy a saved storyboard from the Storyboard page. |
| [Cinema → Block in 3D](cinema/review.md) | Pose stand-ins, add props, direct a camera path and save a PNG or silent MP4. Use the shot picture as a guide or keep a motion take. Switch versions under **Takes**. Recover a deleted film from **Cinema Trash**. |
| [Video → Match cuts](cuts/review.md) | Import a reference video and up to five pictures. Detect or divide cuts, set segment boundaries and motion, retry an individual move and continue in Editing Room with the original audio on its own track. |
| Image → Train a LoRA | Uses the experimental [ComfyUI training nodes](https://github.com/Comfy-Org/ComfyUI/blob/96cc2d5b09816a0a02693cac72a23558b9aacdf6/comfy_extras/nodes_train.py). Select an SD 1.5 or SDXL checkpoint, 10–30 approved pictures and a shared caption. The connected server receives the pictures. Training uses 512 pixel center crops. Move the resulting safetensors file from ComfyUI output/loras to models/loras for use in ComfyUI. |
| Video → Recreate | The [LTX audio encoder](https://github.com/Comfy-Org/ComfyUI/blob/96cc2d5b09816a0a02693cac72a23558b9aacdf6/comfy_extras/nodes_lt_audio.py) conditions the existing LTX 2.5 portrait workflow on the supplied recording. Requires compatible model files, GPU memory and permission. The recording is trimmed to the selected duration. Mouth accuracy varies. |
| Video → Edit | Choose 30, 48 or 60 fps for motion interpolation using [oflow](https://github.com/anvaka/oflow) and [MP4Box.js](https://github.com/gpac/mp4box.js). HDR maps the browser’s decoded SDR canvas into BT.2020 PQ with 203 nit white. It uses 10-bit VP9 and [mp4-muxer](https://github.com/Vanilagy/mp4-muxer). A compatible WebCodecs encoder and player are required. Lost highlights stay clipped. |
| Audio → Translate | Choose **My recording** to replace a soundtrack privately in the browser. The recording starts at zero and ends with the clip. The optional [paid ElevenLabs dub](https://elevenlabs.io/docs/api-reference/dubbing/create-project) requires permission and a separate upload. Voice matching depends on the provider. Review provider history before repeating any paid submission. |
| Cinema → Write together | [Yjs](https://github.com/yjs/yjs) 13.6.33 and [y-websocket](https://github.com/yjs/y-websocket) 3.0.0 synchronize titles and shot text in the same browser. Save a copy before the last participant leaves. Camera settings and files stay local. |
| Canvas → Work together | At `#/canvas/room`, Yjs shares cursors, names, graph layout, prompts, notes, model choices and connections. Each editor controls their own files, generated results and runs. |
| Contests | Collect entries and distribute one ballot code per judge before submissions close. Use one trusted browser and one tab. Names and totals appear after voting. Local state and the system clock are trusted. This is suitable for private judging only. |
| Languages | Spanish and Arabic cover navigation and common labels. Arabic enables RTL. Further visible text can use the optional [on-device browser Translator](https://developer.chrome.com/docs/ai/translator-api). Browser support and language packs vary. Input values remain unchanged. |

## Collaboration scope

Ordinary rooms allow peers with the code and connection to edit. The optional relay below supports those rooms. [Private rooms](access/README.md#private-collaboration) instead require host approval and use a SharedWorker between tabs in the same browser profile. A private room can give a tab read-only access and stop its future participation. It does not isolate browser storage or recall prior copies.

## Relay and verification

Run `npm run rooms` for the optional [ws](https://github.com/websockets/ws) 8.23.4 relay on 127.0.0.1 port 1234. Connect other computers through a trusted SSH tunnel forwarding that port. Serve the app over HTTP on localhost. Select **Use local relay** in Cinema or **Local relay** in Canvas on both devices. The room code grants edit access. Keep the relay private. It stores no project history.

Run `npm run check` and `npm run test:rooms` from browser-studio. Tests simulate ComfyUI and paid API responses. GPU training, portrait quality and paid dubbing require separate verification. Run `node scripts/check-video-export.mjs` after the build to export a four-second original clip with [local narration](local-runs/speech.wav) in Chrome, stop and retry HDR, then check the downloaded MP4 sample counts, metadata, frame changes, speech alignment and playback. See the [recorded results](exports/exports.json), [phone export](exports/60-390.jpg) and [HDR export](exports/hdr-1440.jpg).

Use a short MP4 for best results. The converter reads presentation timestamps from MP4 files and assumes 30 fps for other formats. It prefers Opus in MP4 when supported and falls back to AAC. Unsupported SDR encoders can use real-time recording, which may drop frames. Optical flow estimates small changes between frames. Fast cuts and occlusion can cause artifacts.

Run `node scripts/render-previews.mjs --check` and `node scripts/check-licensed-assets.mjs` after the build to verify the preview inventory, packaged credits, browser runtime, reviewed image model list and offline texture repair. [Dependencies and media](asset-review.md) explains the sources and exclusions.

## Navigation and profile

On a phone, use the lower navigation bar on Home, Community, Library and Profile. **Generate** opens the full Image composer through `#/start/imagine`. **Library** opens `#/gallery/all`. The top menu retains Video, search and the rest of the tools. The lower bar hides in editors and during a Library selection.

On desktop, hover over **Image** or **Video**, or focus the link and press the down arrow. Each menu has four primary tools, with independent **More** buttons for features and models. Choose **Image tools** or **Video tools** for the introductory guides. **Community** has shortcuts for projects, Live Canvas and Profile.

At `#/profile`, set a local display name, reopen a recent film, timeline or graph, or jump to favourites. A blank name restores Guest. The name is stored in this browser and suggested before joining a Live Canvas room. Other editors see the name you choose when you join.

## Edit a moment

Open **Video → Editing Room → Moments**, search for **Edit a moment**, or go to `#/editing-room?tool=moments`. This workflow uses the existing picture track, audio mixer, captions and local movie export.

1. Choose **Upload video to edit**, add a still through **Media**, or open **Use sample** on an empty picture track. The bundled car shot starts with exposure and camera effects.
2. Place the playhead and choose a tool. A new interval lasts up to three seconds. Drag its centre or edges on the effect track, or enter **In (s)** and **Out (s)**. Ranges use absolute timeline seconds. They stay in place across cuts, reordering and trims and never extend the movie.
3. Choose another tool while an effect is selected to stack it over that interval. Choose **New range** to start elsewhere. The arrow buttons change processing order. **Fade edges** softens the start and end by a percentage of the interval.
4. Toggle **Original** and **Edited** to compare. Original bypasses only the moment effects in the preview. **Export** always renders the edited movie to Library and a download. The preview and export use the same effect adapter. Wait for **Saving…** to clear before reloading. Share an editable copy as an `.ohfedit` file.

| Tool | Local processing |
|---|---|
| Relight | Adjust exposure and contrast across the existing frame. |
| Colour | Reduce saturation to greyscale or increase saturation and vibrance. |
| Selective focus | Adjust the sharp horizontal band and the surrounding tilt-shift blur. |
| Move camera | Zoom toward a chosen centre or pull back with a smooth time curve. |
| Change angle | Warp perspective toward the left or right. |

The [glfx.js project by Evan Wallace](https://github.com/evanw/glfx.js) ships as the pinned `glfx@0.0.4` npm package under MIT. See [licence text](../apps/web/public/third-party-notices.txt). The [WebGL adapter](../apps/web/src/kit/edit-renderer/effects.ts) can be replaced independently of the [timeline model](../packages/studio-core/src/moments.ts) and [controls](../apps/web/src/features/editor/moments.tsx). The renderer applies effects after clip transitions and before captions and titles. It leaves the audio mix intact. See the [effect checks](moments/review.md), [decoded edit](timeline/review.md) and [editable project transfer](projects/review.md).

Up to 64 effects can be stored in a timeline. Graphics acceleration with WebGL is required for effect rendering. Without it, remove the effects or use a compatible device to export. Processing many overlapping blur passes or long clips may be slow. These edits use existing pixels. They cannot reconstruct hidden geometry, estimate scene lighting, replace people or objects, or perform prompt-based changes.

## Run a Canvas

**Audio → Speech** can also run Kokoro by itself. A clean Chrome profile on an M4 Pro read the script using the default Heart voice in 7.397 seconds with external requests blocked. Listen to the [3.925-second WAV](local-runs/speech.wav), view [Audio](local-runs/speech.jpg) or inspect [the measurements](local-runs/speech.json). Run `node scripts/check-local-output.mjs speech` to recheck the PCM file and saved record.

1. At `#/canvas`, choose **Local voiceover**. Replace the sample text with a short English script. Choose a voice and speed in **Make speech**, then a peak in **Voice level**.
2. Select **Run all** to process the steps in order. On first use the browser needs up to 124 MB of model, voice, pronunciation and runtime files. With the launcher, the default voice can reuse the shared Kokoro files on this computer. The browser checks each file’s size and checksum. It can fetch missing files from the original sources.
3. The progress panel shows each step. Select a step to bring its card into view. **Stop** interrupts the speech worker and stops future submissions. Some photo operations and already submitted server jobs can finish separately. Check their status before repeating a paid operation.
4. If a step fails, fix the input or use **Edit connections** to reconnect it. Select **Retry** to continue that branch. The studio reuses unchanged inputs and successful results still saved in this browser. Missing results and changed inputs require rerunning their steps. Reopening an interrupted run never starts it automatically.
5. The final step adjusts the peak and applies a 10 ms fade at both ends. Use **Download WAV** on either speech card or open Library to compare the recordings. Both files stay on this device.

The first real run of this script exposed a Kokoro q8f16 failure where a phrase returned unusable samples. The studio now uses the Q8 model with full-precision arithmetic. The worker retries a failed phrase at punctuation or between words, at most twice per branch. It stops the step if any phrase still fails. A clean Chrome run of the original script [completed all three steps](local-runs/canvas.jpg) in 8.374 seconds. The [final recording](local-runs/canvas.wav) is 4.775 seconds with a −3 dB peak. [View measurements](local-runs/canvas.json) or run `node scripts/check-local-output.mjs canvas` to recheck the file locally.

With Chrome and `playwright-core` available, run `npm run build` and `node scripts/check-canvas.mjs`. The offline check uses a known audio buffer to verify [failure](canvas/failed-link-390.jpg), [reconnection and retry](canvas/retry-complete-1440.jpg), saved state and two-tab editing at both widths. Run `npm run test:rooms` to test relay synchronization.

For a separate launcher check, set `COMFYUI_DIR` to the ComfyUI installation and run `node scripts/prove-generation.mjs --inspect` after building. The check reads model availability and opens setup. [The setup screen on a paired computer before installation](local-runs/launcher-check.jpg) shows the proposed download. With verified files installed, use one of `--sprite`, `--image`, `--speech` or `--canvas` in place of `--inspect` to run a real generation in Chrome. Each run saves the downloaded result, screenshot and measurements under `docs/local-runs`. These checks block external model downloads. The launcher uses the bundled WebAssembly runtime for speech and sprites.

## Draw a sprite

Choose **Pick the best available model → Make pixel art**. [Mini Pixel Art L-P1](https://huggingface.co/AnticPan/mini-pixel-art) uses a fixed English vocabulary. Describe one object and its color in a short phrase. The model supports square sprites only. Use **More settings** to set a seed. In Library, select a sprite and choose **Reuse settings** to open its saved prompt and seed again. This opens a draft without submitting it.

The [prompt](local-runs/sprite-prompt.jpg) and [result](local-runs/sprite.jpg) show a real local run. Chrome created [this PNG](local-runs/sprite.png) in 4.399 seconds on an M4 Pro with three verified local files and no external requests. Run `node scripts/check-local-output.mjs sprite` to verify the downloaded bytes, dimensions, colors and [saved settings](local-runs/sprite.json) without generating another image.

## Make a short local video

In the launcher choose **Pick the best available model → Make a video**. The paired runner checks whether [Wan 2.1 VACE 1.3B](https://huggingface.co/Wan-AI/Wan2.1-VACE-1.3B) (Apache-2.0) fits this computer. For a missing model, review the displayed download size and choose **Download video model**. The runner checks the required files and reports progress. Choose **Open Video** once it is ready.

Use up to 2,000 characters. Add one optional PNG, JPEG or WebP reference up to 4 MiB. It guides the appearance without locking the first frame. Choose a silent 3, 4 or 5 second clip in landscape (512 × 288), portrait (288 × 512) or square (384 × 384). Stopping targets the accepted clip. Keep the same launcher open to collect a job after reloading the page.

The [download](setup/video-download-390.jpg) and [editor](setup/video-ready-1440.jpg) illustrate a simulated runner. The automated tests exercise invalid inputs, submission, status polling, a failed job, resume and cancellation. Actual Wan output remains unverified.

## Live Canvas

1. Open **Work together** in Canvas. The people icon in an existing graph starts from that graph. Choose a display name, connection and starting copy, then select **Start room**.
2. Open **Invite** and copy the link or code. **Local tabs** works in the same browser profile on the same origin. To share across profiles, start the optional relay above and choose it on each computer. Opening a link leaves the visitor in the lobby until they select **Join room**.
3. Use **Go to a box** to center a card or **Show everything** to inspect the layout. Drag between ports or choose **Edit connections** and select the source for each input. Shared prompts and settings update while you type. Each editor supplies their own pictures. Check the wiring and model before running any box. Running a graph with a connected provider may upload inputs and incur charges.
4. Select **Save & exit** to keep an independent local graph with your own files and results. Closing the last tab ends the session. Room links carry the code and connection hint only. Share them with trusted collaborators.

## Storyboards, motion and campaigns

- **Comic Studio** opens at `#/mangaka-intro` or through Studios. Plan chapters, arrange and crop panels, edit captions and speech balloons, change reading order and export PNG, PDF, CBZ and webtoon files. [Walkthrough and export checks](comic/review.md).
- **Original Series** opens at `#/original-series` or through Anime Studio and Short Drama. Import a script, keep cast portraits across episodes, retry individual 3D animatic scenes, download takes or assemble a cut. [Episode walkthrough and recovery check](series/review.md).
- **Motion Design** opens at `#/motion-design`, `#/ai-motion-design` or `#/ai-motion-designer`. Create title cards, charts and logo reveals, then arrange scenes. Change each layer’s position, timing and opacity and edit the entrance curve for each scene. The browser keeps the draft and saved versions, including logo files. Save a full-resolution frame or render a silent movie to Library. [Motion Design walkthrough and export checks](motion-design/review.md).
- **Storyboard Generator** opens at `#/storyboard` or `#/storyboard-generator`. Auto uses the existing script breakdown module to group sentences and propose framing for up to eight views. Manual takes one shot per line. The preview uses locally drawn illustrations. Pick your own still per shot or attach up to four approved cast references. Opening Cinema saves the cast, stills, shot sequence, camera directions and look as a new project. The selected model determines the number of usable references. Creating an animatic saves a timed still sequence, captions and linked recordings in Editing Room. Draft text and timing persist locally. Save the appropriate project before leaving to keep attachments.
- **Marketing Studio** opens at `#/studios/marketing` or `#/marketing-studio`. Choose a campaign, ad, short or content format. Filter templates, mark favourites and set an optional product photo, presenter and opening message. Each checked aspect ratio becomes a separate Cinema project. History shows these projects in this browser. Building a shot list spends no credits. Check claims, permissions and the selected source before generating.
- **Canvas** at `#/canvas` has separate templates and personal canvases. Search names and descriptions, duplicate an existing graph or open the copy for editing. Copies share their stored media assets. Deleting a graph requires confirmation.

These launchers use local project storage. They do not publish or upload material. An individual generation requested in Cinema can send inputs to the source selected there.

## Images, video and Library

Open `#/ai/image` or `#/ai/video` for the full composer. The discovery pages at `#/ai-image` and `#/ai-video` offer examples and a shorter form. Opening the full editor from a launcher keeps the current prompt and attachments.

- **Pick a model.** Search by model, maker or provider. Filter to local workflows, connected sources, references, paired video frames or generated sound. A listed ComfyUI workflow still needs the server, files and nodes it uses. Connecting checks server reachability. A render checks its workflow requirements.
- **Choose settings.** The editor can read `model`, `aspect`, `resolution` and `duration` from a fragment query. For instance, `#/ai/video?model=comfyui%2Fvideo&aspect=9%3A16&duration=8` opens the local LTX workflow in portrait format. Each choice adapts to the model. Opening the link does not change saved defaults or queue a generation.
- **Use pictures.** Select two images in Library, in order, then choose **Start & end frames**. Swap them or draw on each frame. Changing to an incompatible model keeps both images and blocks generation. Remove incompatible files or use the suggested model. The suggestion prefers connected providers, then available local workflow definitions. Changing modes explicitly can turn a pair of frames into two ordinary references.
- **Direct the camera.** In Video choose **Camera**, then **Second move**. Combine them or use **In sequence** to apply one instruction per half. Reverse the order and expand **Camera instructions** to check the text. A static shot can only be sequenced with motion. These are prompt instructions. A model may interpret them loosely. The separate **Camera Moves** editor animates a still in the browser.
- **Review and edit.** Import or drop photos, clips and recordings into `#/assets` or `#/library`. Each file must fit within 100 MB and use a browser-supported format. Select two pictures for a draggable comparison. Select any combination of files and choose **New edit** to reorder them, choose a shape, time the stills and add transitions. Sound files play sequentially from zero on their own track. Opening Editing Room saves a new edit and reuses the existing files. `#/editing-room` opens the latest edit.

Library references use local creation IDs. Links with those IDs only work with the same site data in the same browser profile. Export finished work before deleting site data. Switching browsers, origins or devices does not carry the files over.

## Animatic audio

1. In **Storyboard Generator**, create the frames or open `#/storyboard-generator?mode=animatic` in a fresh profile for four example shots. A saved draft takes precedence.
2. Add a **Soundtrack** for the film and optional **Shot audio** on any frame. Set the level and start delay separately. Recordings start relative to the shot. Short recordings leave silence and long recordings stop at the next cut. The soundtrack stops at the end of the film.
3. Use **Preview & export** to play, pause or seek. **Export animatic** uses the same local renderer and audio mix as Editing Room. Browser decoding and export support determine which media formats work.
4. Choose **Open in Editing Room** or **Create animatic** to save the timeline, stills, recordings and captions. Until then only draft text and timing survive reload. Opening Cinema carries the shot plan separately. To move an edit between browsers, save an editable timeline.

The mix uses Web Audio and the existing [Editing Room renderer](../apps/web/src/kit/edit-renderer/). Reordering or resizing a shot moves its linked caption and recording. Lengthening a shot restores audio up to the original recording length. Manually trimming or moving a sound detaches it from the shot. Splitting the picture preserves the timing of the original cue across the cut.

## Edit a selection

Open **Image → Edit image**. Choose a picture and select **Box** or **Brush**. **Subtract** cuts holes in the mask. **Undo selection** and **Redo selection** retain the original image. For offline edits use **Adjust** or **Remove**.

With Z-Image Turbo installed through the launcher, **AI edit** can redraw the selection on this computer. Pick a picture up to 24 megapixels. Describe the desired result and choose the strength. The editor fits both the picture and the grayscale selection inside a 512 × 512 square without cropping. The launcher uses red-channel values to restrict the sampled area. The browser removes the padding and applies only selected pixels at the original dimensions. Thin selections can lose detail at this scale. A separate connection to Qwen Image Edit uses a visual guide and applies the same final browser mask.

**Preview edit** opens a comparison. Drag the divider, return to the selection or save a new revision to Library. **Turn into video** puts the revision in the first frame. The original stays unchanged.

After building, run `node scripts/check-region.mjs` to test both viewport sizes. The check uses an original 1120 × 630 picture and a simulated solid blue model response. It exercises failed preview recovery, mask coordinates, untouched pixels, the comparison slider, saving and video handoff. See the [selection](region/selection-390.jpg), [saved revision](region/saved-revision-1440.jpg) and [measured result](region/simulated-mask-390.json). This fixture does not verify the visual quality of an actual model.

## Native image size

Open **Pick the best available model → Make an image → Open Image** with Z-Image Turbo installed on the paired laptop or desktop. Under **Size**, choose Draft or Full. The picker shows both dimensions as the shape changes. Full needs more memory and can take longer. The model renders at the requested size. Use **More settings** for a repeatable seed.

| Shape | Draft | Full |
| --- | --- | --- |
| Square | 512 × 512 | 768 × 768 |
| Landscape | 512 × 384 | 1024 × 768 |
| Portrait | 384 × 512 | 768 × 1024 |
| Widescreen | 512 × 288 | 1024 × 576 |
| Vertical | 288 × 512 | 576 × 1024 |

[Desktop controls](setup/image-full-1440.jpg) and [phone controls](setup/image-full-390.jpg) show the simulated setup test. A separate [real run](local-runs/image.json) produced a [768 × 768 PNG](local-runs/image.png) with Z-Image Turbo in 57.707 seconds on the M4 Pro. The [Library download](local-runs/image-library.jpg) matched the original bytes after reload. The opt-in `node scripts/prove-generation.mjs --image` test explicitly chooses Full, a square shape and seed 137. It compares the raw PNG with the download and a second download from Library after reloading. Run `node scripts/check-local-output.mjs image` to verify the file, color range, dimensions, checksums and settings offline. The setup simulation produces no model evidence.

## GPU setup and model checks

Open **GPU** at `#/gpu`, **Sources** at `#/sources` or the **Get started** dialog. Select **Pick the best available model** and a task, or **Choose a model** to inspect the supported local options. Opening a verified option selects the model in its composer. This step never submits a render.

For images the paired runner recommends [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo) under Apache-2.0. The studio checks that the runner reports the same installed model by name. A new download needs at least 14 GB of free space. A paired image starts at 512 × 512 and supports one optional reference. Restricted models including SDXL and SD 1.5 require a manual choice. For other local workflows, the browser checks the default ComfyUI graph, required nodes and model files. Video and lip sync warn when every reported device has less than 16 GiB. A successful metadata check cannot guarantee free memory during generation.

If the browser cannot reach an installed local server, [download the launcher](https://github.com/imagine-art/OpenHiggsfield/releases/latest), unzip the folder and open **Start OpenHiggsfield**. The [local launcher](../../runtime/README.md) pairs automatically in memory. Its server and the hosted app use separate browser storage.

When the launcher detects a closed copy of the separate desktop app, choose **[Start ComfyUI Desktop](setup/desktop-start-390.jpg)**. The studio [waits for the app](setup/desktop-opening-1440.jpg) and rechecks availability every two seconds for up to 90 seconds. If setup needs more time, finish in the other window and choose **Check again**. If the launcher reports no installation, [install ComfyUI Desktop](https://www.comfy.org/download), finish setup and restart the studio launcher. Manual installations require opening ComfyUI separately. No application starts during availability checks.

**Download model** starts the Z-Image download after showing its size and license. Keep this screen open to follow progress. After an interruption check your connection and free space, then choose **Retry download**.

The setup screenshots show a simulated runner at [1440](setup/model-download-1440.jpg) and [390](setup/model-download-390.jpg) pixels. They illustrate the [progress](setup/model-progress-390.jpg) and [ready](setup/model-ready-1440.jpg) states. Run `npm run build` and `node scripts/check-model-setup.mjs` from `browser-studio` with Chrome and `playwright-core` available. The check intercepts all model requests. It tests selection, free space, explicit download, retry, progress and manual choices without downloading weights or generating.

**Use browser tools** opens local photo, video, motion or animatic editing. **Use the cloud** opens Google Colab, which controls GPU availability and charges. The studio cannot rent or provision a hosted GPU. Choose **Advanced** for the original connection controls.

- **ComfyUI** uses the address and connection controls shared with Sources. **Refresh devices** reads the server's [system statistics](https://docs.comfy.org/development/comfyui-server/comms_routes). Numbers describe the machine running ComfyUI, which may differ from the computer running the browser.
- **Explore local workflows** lists the default graph for each of nine local models. Select a model to see node counts, weight names and available licence links. **Check installation** reads node metadata from the connected server. It matches filenames inside nested folders. *Unverified* means the server did not supply a usable file list. The check never uploads inputs, downloads weights or queues work. It cannot guarantee available memory, compatible versions or a successful render. Frame count, references and effect choices can change the required nodes or files.
- **Local runner** checks the paired computer and displays its model recommendation. Review the licence, download size and space requirements before requesting installation. **Google Colab** uses the manual file exchange below.

Open **Video → Lip sync** at `#/video/lip-sync` or select a portrait in Library and choose **Lip sync**. Pick a recording, preview it, select an aspect ratio and duration and confirm permission. The browser rejects clips shorter than the selected duration when it can read the audio metadata. Changing either input clears the permission checkbox. ComfyUI runs the LTX workflow on submission. Speech movements are approximate and result quality has not been verified on a GPU.

## Discover and remix films

Open `#/community` to browse four local film exercises. Use the arrows or thumbnails to change films. **Watch & Explore** plays a bundled preview. **Remix in Cinema Studio** saves a new three-shot project. **Recreate shot** transfers a prompt, camera move and timing to Video. Review the model and settings before generating.

| Address | Available work |
|---|---|
| `#/community/projects` | Search local Cinema projects, edits and canvases. Import a Cinema file or editable timeline. Share a storyboard link or save a project with media. |
| `#/community/creators` | Explore the people and open-source projects behind the studio. |
| `#/community/originals` | Browse the example films and remix their original shot lists. |
| `#/community/generations` | Review local images and clips or open one of twelve shot ideas in Image or Video. |
| `#/community/saved` | Return to examples marked with the heart button in this browser. |

These pages do not publish work, sync accounts or simulate social statistics. Use **Ctrl+K** or **⌘K** in the main studio header to search for tools, styles, local work, examples and image or video models. Move through results with the arrow keys and press Enter to open one.

## Move an edit between browsers

1. Open an edit in Editing Room. Use the **Share editable timeline** button by the project name, or choose **Edits → Share or import timeline**. This opens `#/community/projects` with the edit selected.
2. Review the selection and choose **Save editable timeline**. The `.ohfedit` file includes complete source images, clips and recordings, even material trimmed or muted in the edit. Send it only to people who may access those originals. For a finished movie, use **Export** in Editing Room.
3. In another browser open **Community → Projects → Open project file** and select the file. Review its name and track counts. **Cancel import** leaves storage unchanged. **Remix in Editing Room** saves a new independent edit and its media together.

Editable files preserve ordered moment effects and their ranges, trims, crop and zoom, overlap transitions, audio timing and levels, titles, caption styling and the screen shape. Repeated uses of one source share a single embedded copy. Missing source files stop export. The receiving browser needs storage for the complete sources and support for their codecs. The timeline metadata limit is 16 MiB. This is a studio-specific binary format. Cinema Studio continues to use `.openhiggsfield.json` for its editable storyboards with media.

## Interactive GPU notebook

1. Open **GPU → Use the cloud → Check models and sizes**. Choose a task and review the listed files, size and licence. Select **Download notebook**. The same options are available from **Sources**. The static build packages [the notebook](../../runtime/Studio-Colab.ipynb) with its licence files.
2. Choose **Open Colab**, then **File → Upload notebook**. Select a GPU runtime. Step 1 lists the proposed model, GPU estimate, download size and licence. Review them before running the setup cell. Availability and charges depend on the Google account.
3. Run setup in step 2. Create and download the output in step 3, then run cleanup in step 4. Disconnect and delete the runtime. Return to **GPU → Use the cloud → Import result** to choose the saved file. This opens `#/assets?import=colab`.

The notebook and the browser exchange files manually. This path opens no public tunnel. The browser does not sign into Google, upload prompts, start a runtime or accept model licences.

## Reframe and export

Open `#/ai/video/reframe` or `#/reframe` from Video → Reframe. To work on a saved result, open an image or video in Library and choose **Reframe**. Choose a shape and preview the crop. The initial example shows the shape guide. Position and zoom apply to the file you select.

| Mode | Result |
|---|---|
| Fill | Cover the frame and crop the excess. Move the horizontal or vertical position to keep a subject in view. |
| Fit | Show the full source at 100% zoom, with black borders where needed. |
| Blur | Place a second enlarged, darkened copy of the source behind the fitted image. Browsers with a canvas blur filter soften that background. |

Zoom ranges from 100% to 300%. The position controls use percentages of the available crop or border. Moving a control has no visible effect along an axis with no excess space.

For a still, **Save PNG** downloads the reframed picture with a 1920 px long edge and saves a copy to Library. **Open in Editing Room** creates a separate timeline with the reframed clip selected. A still starts at three seconds. Select any picture or video on a timeline to adjust its framing, reset it to automatic fit or split it into independently framed sections. The preview and export use the same drawing function. Existing timelines without framing settings keep their original automatic fit.

For a video, choose **Follow subject**, select a distinctive detail on the first frame, then choose **Track subject**. Check the marker across scene changes. Select the detail again to correct a missed match, track again and choose **Apply tracking**. Fill repositions the crop to follow that detail. Fit and Blur pause tracking. The [tracking check](follow/review.md) tests corrections, splits, storage and decoded output. Tracking uses the existing clip in this browser. It does not generate new edges or identify people.

Chrome at 1440 and 390 pixels verified playback, mode changes, saved position and zoom after a reload, export and reuse of the exported video through Library. Two short 9:16 MP4s and PNGs decoded at 1080 × 1920. See [measurement details](reframe/review.md). Codec and device support vary.
