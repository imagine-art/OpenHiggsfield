# OpenHiggsfield browser studio

[**Public preview**](https://imagine-art.github.io/OpenHiggsfield/) · [Browse desktop and mobile screens](https://imagine-art.github.io/OpenHiggsfield/screen-guide/) · [Run this checkout](#run-locally-from-source)

Plan a storyboard, edit a picture, make a voiceover or cut a movie in your browser. No studio sign-in is required. For a first project without an API key, open **GPU → Use browser tools**, pick a photo or video tool and import a file. For a full-size AI photo made on your own computer, use the paired desktop launcher.

This guide describes the source in this checkout. The public preview and packaged releases may be on an earlier build. The static site does not include GPU time or provider credits. The [setup and privacy guide](docs/access/README.md) covers account limits, cloud handoff, browser profiles and room permissions. **Contact** saves a support draft in the browser. It does not submit a ticket.

## What has run locally

These files came from the studio's own screens on a Mac with an M4 Pro. The timings describe individual runs with the model files available. Download time, hardware and browser support affect your results.

| Task | Saved output | What the check established |
| --- | --- | --- |
| Full-size image | [Kettle PNG](docs/local-runs/image.png) · [Run](docs/local-runs/image.json) | Z-Image Turbo produced a native 768 × 768 image in 57.707 seconds. The [Library download](docs/local-runs/image-library.jpg) matched the original bytes. |
| Reference-guided variations | [Seed 138](docs/controls/image-real/138.png) · [Seed 139](docs/controls/image-real/139.png) · [Run](docs/controls/image-real/evidence.json) | The paired Image editor ran two 512 × 384 variations of the kettle in 72.905 seconds total. It waited for the first result before starting the second. After reload, each download matched its original bytes. |
| Selected-area AI edit | [Revision](docs/controls/region-real/revision.png) · [Pixel checks](docs/controls/region-real/evidence.json) | The model ran at [512 × 512](docs/controls/region-real/native.png) in 44.211 seconds. The browser restored the 768 × 768 picture with all 351,032 excluded pixels unchanged. |
| Background removal | [Transparent PNG](apps/web/public/example-cutout.png) · [Run](docs/local-runs/cutout.json) | Quick cutout used U²-NetP in the browser and reopened the result. Fine edges can need manual cleanup. |
| Pixel art | [16 × 16 PNG](docs/local-runs/sprite.png) · [Run](docs/local-runs/sprite.json) | Mini Pixel Art generated a small sprite. The larger viewer display is a preview. |
| English speech | [WAV](docs/local-runs/speech.wav) · [Run](docs/local-runs/speech.json) | Kokoro produced 3.925 seconds of mono speech at 24 kHz. |
| Two-voice dialogue | [WAV](docs/local-runs/dialogue.wav) · [Captions](docs/local-runs/dialogue.srt) · [Run](docs/local-runs/dialogue.json) | Editing the pause reused the existing recordings. |
| Connected workflow | [Voiceover](docs/local-runs/canvas.wav) · [Run](docs/local-runs/canvas.json) | Canvas ran three steps, including Kokoro speech, level adjustment and short fades. |

The [video export checks](docs/exports/exports.json) use existing footage. The [Wan setup and save tests](docs/clip-setup/review.md) use simulated responses. Native text-to-video generation is still unverified in this checkout. The [control checks](docs/controls/review.md) cover the editors at desktop and phone widths. They cannot establish whether a particular model follows every camera direction, preserves identity or synchronizes lips accurately.

![Homepage with video previews, GPU setup and model choices](../docs/screens/preview/home-1440.jpg)

The [starting point review](docs/starting-points/comparison.md) covers 85 routes. **Plan** and **Review** carry settings into an editor so you can check them before submission. A model name on an introduction page does not install or connect the model.

**Search the screens.** Open [the offline guide](../docs/screens/guide.html) from your checkout to compare desktop and phone views. On the packaged site, open `screen-guide/` to jump straight into a screen.

## Models and rates

[Compare all models and estimate a batch](https://imagine-art.github.io/OpenHiggsfield/#/rates) or open **Rates** in the studio. ImagineArt makes this software. The page checks [ImagineArt’s public rates](https://platform.imagine.art/docs) and shows the [dated copy](apps/web/src/data/rates.json) if the service is unavailable. You can compare prices without a key. For generation, enter your ImagineArt key only in the desktop launcher.

<!-- rates:start -->
Ten lowest ImagineArt rates for one 1K image on 2026-12-29, in US dollars. A dash means no matching public quote was found.

| Model | ImagineArt · Official | Other providers at 1K |
| --- | ---: | --- |
| GPT Image 2.5 Flare | $0.012 | — |
| GPT Image 2.5 Sunburst | $0.012 | — |
| Seedream 5.0 Flash | $0.018 | — |
| Seedream 5.5 | $0.018 | fal $0.03 |
| Grok Imagine 2.0 | $0.021 | — |
| Nano Banana 2.1 | $0.024 | fal $0.0396 |
| GPT Image 2.6 Flare | $0.042 | — |
| GPT Image 2.6 Sunburst | $0.042 | — |
| Nano Banana 3 | $0.045 | — |
| GPT Image 2 | $0.048 | — |
<!-- rates:end -->

## Choose a model or start in the browser

Open **GPU** or **Sources**. The setup screen lets you ask for a recommendation or choose a model yourself.

- **Pick the best available model** asks what you want to make. Choose **Make an image** to check for [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo) (Apache-2.0). On a compatible paired computer, choose **Download model** for the 12.2 GB package or **Open Image** if it’s already installed. In Image, open **Size** to switch from Draft to Full. A full square is 768 × 768. [Other shapes and sizes](docs/studio-tools.md#native-image-size). **Make speech** opens Kokoro in Audio. The first speech job needs up to 124 MB.
- Under **Pick the best available model**, **Make pixel art** opens Mini Pixel Art in Image. Describe one object in up to 12 English words, then choose **Generate**. The first use needs up to 50 MB.
- **Choose a model** shows which supported local models are ready. The check reads the installed tools and files without generating.
- **Choose a model → Use a provider** opens the [private launcher instructions](#use-a-provider-for-one-image). Opening an image model does not send a prompt.
- **Use browser tools** opens local editors for photos, video, motion and storyboards. **Use the cloud** opens a separate Google Colab notebook for review. Availability and charges depend on your account.
- **Advanced** contains pairing, server settings, provider keys and workflow checks. Restricted SDXL and SD 1.5 downloads remain manual and require a separate license review.

![Two choices for getting started on a phone](docs/setup/first-start-390.jpg)

For local model generation, [download the desktop launcher](https://github.com/imagine-art/OpenHiggsfield/releases/latest), unzip it and open **Start OpenHiggsfield**. Choose an image or video task. If prompted, choose **Start ComfyUI Desktop** and wait while the studio checks for models. If the separate app is missing, [install ComfyUI Desktop](https://www.comfy.org/download), complete its setup and restart the studio launcher. For a manual installation, open ComfyUI yourself and choose **Check again**. The launcher connects automatically on this computer. No model weights ship in the launcher. Check the download size and licence before approving a model. See the [launcher guide](../runtime/README.md) for requirements and troubleshooting.

## Use a provider for one image

1. [Get the desktop launcher](https://github.com/imagine-art/OpenHiggsfield/releases/latest) and unzip it. Open **Start with provider**. The filename is `Start with provider.command` on macOS, `Start with provider.cmd` on Windows or `Start with provider.sh` on Linux.
2. Select fal, Replicate or ImagineArt with the arrow keys and press Enter. Paste your own API key into the private launcher prompt. Keep that window open for this session. The browser receives only the service name and local connection details.
3. In the tab that opens, select **Choose a model → Use a provider**. Review the service and select **Open Image with** the displayed provider. The launcher supports FLUX.1 Schnell through fal or Replicate, and ImagineArt 1.5 through ImagineArt. These shortcuts accept text only.
4. Check the provider’s current pricing and your account limits. Write your prompt, select **Generate** and review the prompt and service before you confirm. Each approved request asks for one image and may incur a charge. If a request fails, check the provider history before trying again.

Close the launcher to end the session. Reopen **Start with provider** to switch services. **Sources → Advanced** also supports separate direct connections. In that mode the browser handles your connection settings. Keep the browser profile private. A provider can receive your prompt and media when you approve a submission. Stopping a job may only stop tracking it here.

In **GPU → Provider usage**, set a request limit for this tab. The review is per request or per batch. Check the provider, model, inputs and number of outputs before approving. A typed price is your own estimate, without a live rate lookup. Enter zero to pause provider submissions. You can enter your own per-request estimate for a model. The counter records approved requests, including ones that may later fail. It cannot show your account balance, enforce a provider-wide spending cap or reverse a charge. Review the provider's own billing controls. No paid generation was used for the checks above.

## Give a storyboard sound

![Storyboard with soundtrack, frame timing and audio controls](../docs/screens/preview/storyboard-generator-mode-animatic-1440.jpg)

Open [the animatic example](https://imagine-art.github.io/OpenHiggsfield/#/storyboard-generator?mode=animatic). Add a soundtrack and recordings to individual shots. **Preview & export** plays the timed mix and downloads a movie. **Open in Editing Room** saves the editable timeline and media in this browser. [Timing and storage details](docs/studio-tools.md#animatic-audio).

## Run locally from source

Use Node.js 22.18 or later and npm. Keep the repository's `runtime/` and `licenses/` directories beside `browser-studio/`. The build reads the notebook and licence files from them. Run the following from a new checkout, skipping the clone and first directory change if you already have a copy.

```sh
git clone https://github.com/imagine-art/OpenHiggsfield.git
cd OpenHiggsfield
cd browser-studio
npm ci --ignore-scripts
npm start
```

`npm start` builds the app when needed, starts the local helper and opens [localhost on port 4747](http://localhost:4747/). Press Ctrl+C in that terminal to stop it. Use `npm run dev` for the development server on port 5187. The model download, hardware check and automatic pairing flows use the separate [desktop launcher](../runtime/README.md). Starting this web app alone does not install ComfyUI or its models.

For the paired launcher from the same source, use Node.js 22.23 or newer. Stop the web preview first. In `browser-studio/`, run the following. The runtime is a separate package. Its setup needs access to npm. Installing a model requires a separate decision.

```sh
npm run build
npm ci --prefix ../runtime --ignore-scripts
npm run launch --prefix ../runtime
```

For static hosting, run `npm run build` and serve `apps/web/dist` over HTTP or HTTPS. The build uses relative links and supports a project subpath. Keep the local helper on your own computer. Browser storage belongs to each site address and browser profile. Switching between the public preview, a local port and the launcher can open separate Libraries.

## Find tools and recent work

| Phone navigation | Local profile |
|---|---|
| ![Home with five shortcuts along the bottom](../docs/screens/preview/home-390.jpg) | ![Local name, recent projects and workspace controls](../docs/screens/preview/profile-390.jpg) |

On a phone, tap the lime button to open Image or use the menu for Video. **Profile** lets you reopen recent work and set the display name suggested in Live Canvas. The name and project list stay in this browser. On desktop, hover over Image or Video to find tools and models, or press the down arrow while focused on either link.

## Edit one area of a photo

![Image editing entry screen with the photo chooser](../docs/screens/preview/image-editing-1440.jpg)

Open **Image → Edit image** or select **Edit a region** on a Library image. Paint the area, draw a box or subtract from the selection. **Adjust** changes brightness, contrast and saturation. **Remove** borrows nearby texture. Both run locally.

Choose **Show mask** to inspect the selection. White pixels are editable and black pixels are protected. **Download mask** saves the full-size guide. Use **Undo selection** or **Redo selection** to refine it.

For **AI edit**, open **GPU → Pick the best available model → Edit a picture**. With Z-Image Turbo installed on the paired computer, describe what should appear in the selection and set the strength. The studio sends a 512 × 512 copy and matching mask to the local launcher. A manually connected Qwen Image Edit workflow can also accept the image and a visual guide. Compare the preview and save a new copy before continuing to Video or Layers.

The [real masked edit](docs/controls/review.md#verified-local-masked-generation) preserved the excluded pixels, but the requested red kettle came out silver with red accents. The rectangular mask created a visible edge on the table and window. Use **Brush** and **Subtract** to follow an object's outline and inspect the result at full size.

## Make related images

Open **Image** and choose **Open full editor** if you see the introductory screen. Search the model picker and review its connection status. Select **Shape** and **Size** where available. Use the count control for up to four pictures. **Variations** shows the planned seed numbers, lets you reorder attached references and offers previous results from the same model. A seed can help reproduce a result, but model settings and hardware can affect it.

If a model cannot use the pictures you attached, the editor keeps them and explains the conflict. Choose a compatible model or remove the extra pictures. [See the tested controls](docs/controls/review.md#image).

## Create and animate a portrait

| Choose a look | Start with a portrait |
|---|---|
| ![Three selectable portrait presets](../docs/screens/preview/ai-influencer-390.jpg) | ![Portrait upload and motion options](../docs/screens/preview/ai-influencer-studio-mode-photo-390.jpg) |

Use **AI Influencer** to select a styling preset or start with your own photo. Confirm permission for the portrait and any motion reference. Save a reusable character or open Camera Moves, Recreate, Lip sync or Video. The destination opens for review before rendering.

## Choose where to generate

- **In the browser** you can plan shots, apply local adjustments, animate a camera and edit video. Some optional tools download model files on first use.
- **GPU** checks local ComfyUI node types and model files. The [local runner](../runtime/README.md) can check hardware and recommend an image model.
- **Google Colab** uses a separate notebook session. The studio cannot allocate a GPU from your Google account automatically.
- **Sources → Advanced** accepts supported provider connections. Review provider pricing before generating.

![Model choices, browser tools and cloud access](../docs/screens/preview/gpu-1440.jpg)

### Use Google Colab

1. Open **GPU → Use the cloud → Check models and sizes**. Choose a model for a still image, enlargement or short clip. Review the listed download size, licence and memory requirements.
2. Choose **Download notebook**, then **Open Colab**. In Colab, use **File → Upload notebook** and select the downloaded file. You manage your Google sign-in and compute plan. GPU availability and charges depend on Google.
3. Choose a GPU runtime. Run step 1 and check the licence and sizes before proceeding. Step 2 prepares the model. Run step 3 to create and download your result.
4. Run step 4, disconnect and delete the runtime. Back in the studio, select **Import result** and choose the saved file. [Notebook details](docs/studio-tools.md#interactive-gpu-notebook).

The bundled notebook can be inspected locally. The recorded model runs in this guide used the Mac. A live Google session was not used to verify the cloud path.

## Make or extend a video

For local generation, choose **GPU → Pick the best available model → Make a video**. When the paired launcher offers Wan 2.1 VACE 1.3B, review the installation size before downloading. **Open Video** takes you to the composer. This model supports silent clips of three to five seconds with one optional reference picture. A reference guides appearance. Exact start and end frames or generated audio require a model that supports those inputs.

Use **Camera** to choose up to two movements, then review their order in **Camera instructions**. For **Extend a clip**, choose an original clip and preview a still from its end or slightly earlier. The model receives the still and your directions. Choose a second clip from your Library or device and select **Join in Editing Room** to get an editable timeline. You can join existing videos without generating. [See the reopened timeline](docs/controls/joined-390.jpg).

## Change one part of a video

![Editing Room with a demo video, a tool panel and the timeline](../docs/screens/preview/editing-room-tool-moments-1440.jpg)

Open **Video → Editing Room → Moments**. Try the sample or choose a video. Select a time range, add lighting or camera effects, and compare **Original** with **Edited**. Export the movie or share a portable timeline. On a phone, the controls sit below the preview.

The [Moments tools](docs/studio-tools.md#edit-a-moment) use [glfx.js](https://github.com/evanw/glfx.js) under MIT for local WebGL processing. They adjust existing footage without a model download or provider account. Generative scene replacement requires other tools.

Open **Video → Edit** for [local frame interpolation and 10-bit HDR](docs/studio-tools.md#relay-and-verification). **Audio → Translate → My recording** replaces a soundtrack locally. These tools work best with short MP4 files in Chrome. See the [tested exports](docs/exports/exports.json) and [media and dependency review](docs/asset-review.md).

Open **Audio → Sounds → Mix with video** to add effects or a voiceover. Choose a clip and a recording from your device or Library. Set the cue time, trim the recording, fade both ends and choose which track gets quieter when the other plays. **Mix audio locally** saves a new video. [See the controls and export checks](docs/sound/review.md).

## Run a workflow

Open **Canvas → Local voiceover**. Replace the example with a short English sentence, choose a voice, then select **Run all**. Kokoro reads the script in this browser. The final step adjusts the peak to −3 dB and fades both ends. Use **Download WAV** or reopen either result in Library.

To make an unedited line, open **Audio → Speech**. [Listen to the sample WAV](docs/local-runs/speech.wav) or view its [Audio screen](docs/local-runs/speech.jpg). For multiple speakers, [Dialogue](docs/dialogue/review.md) supports preset English voices, editable pauses and SRT captions. It does not clone a voice.

The [completed local workflow](docs/local-runs/canvas.jpg) took 8.374 seconds on an M4 Pro. [Listen to its final WAV](docs/local-runs/canvas.wav) or [inspect the run](docs/local-runs/canvas.json).

The progress panel lists each step. Select a failed step, fix the input or connection and choose **Retry**. Unchanged earlier results saved in this browser can be reused. **Stop** interrupts speech and prevents later steps from starting. Check any external job before submitting again. [Workflow instructions and test coverage](docs/studio-tools.md#run-a-canvas).

## Edit a canvas together

![Live Canvas with starting graph, connection and room code controls](../docs/screens/preview/canvas-room-1440.jpg)

In **Canvas → Work together**, open a blank room or start from a copy. Share the **Invite** link with a second tab in the same browser profile. Select **Join room** to edit the prompts, boxes and connections together. On a phone, use **Go to a box** and **Edit connections** to connect cards without dragging.

These instructions describe ordinary rooms. Anyone with the code and a connection can edit. Use **Save & exit** to keep your copy before everyone leaves. Attachments and results stay with each editor. An [optional local relay](docs/studio-tools.md#relay-and-verification) lets trusted collaborators use separate browser profiles.

For a session with approvals, choose **Profile → Team rooms**, open Canvas or Cinema and select **Host private room**. Keep the host tab open. The host approves each invited tab as a viewer or editor, can withdraw access and can save versions. This mode requires SharedWorker support and works across tabs in one browser profile on the same site. The tabs share saved projects and local storage. Removing a live participant does not remove earlier copies or create separate user accounts. See [private collaboration](docs/access/README.md#private-collaboration).

## Keep and share work

Library and projects use local browser storage. Export work before clearing site data. In **Community → Projects**, save a Cinema storyboard with media or a portable Editing Room timeline. A timeline includes the full originals, including trimmed footage and muted audio. Check permission before sharing.

For [hosted sharing](docs/project-links/README.md), use **Community → Account** to connect to a PocketBase server. Browse projects and shots without an account. Sign in with an email code to sync selected work to your private cloud library or send a revocable private storyboard link. Create a public profile to publish, follow creators, like and comment. Shared media is public only when you publish it. Anyone with a portable remix link can keep a copy.

![Community film selector and controls for exploring and remixing a storyboard](../docs/screens/preview/community-1440.jpg)

## Verification and limits

From `browser-studio/`, run `npm run check` for the build, types, test suites, notices and package boundaries. Run `npm run test:rooms` to check the local collaboration relay. The following commands verify saved evidence and exercise the production UI without starting a model. The browser checks require Chrome. Build first with `npm run build` if needed.

```sh
node scripts/check-access-start.mjs
node scripts/check-licensed-assets.mjs
node scripts/check-access-proof.mjs
node scripts/check-access-guides.mjs
node scripts/check-access-articles.mjs
node scripts/check-starting-points.mjs
node scripts/check-local-output.mjs image
node scripts/check-local-output.mjs speech
node scripts/check-local-output.mjs canvas
node scripts/check-local-output.mjs sprite
node scripts/check-controls-native-region.mjs
node scripts/check-controls-native-variations.mjs
node scripts/check-controls.mjs
node scripts/check-controls-region.mjs
node scripts/check-video-save.mjs
```

See [clean installation results](docs/access/clean-install.md) for the tested package versions, launcher, project subpath, offline dependencies and warnings. The last command simulates a video runner using existing footage. Paid integrations, live Colab execution, large local image enhancement models, identity training, portrait animation and voice matching need separate validation. Some tools require compatible ComfyUI workflows and additional model files. A listing in the model picker does not establish availability or permission to use it.

See the [studio tools guide](docs/studio-tools.md), [desktop and mobile screenshots](../docs/local-screen-check.md), [workflow checks](../docs/browser-review.md) and [third-party notices](THIRD-PARTY-NOTICES.md). This browser build keeps projects local by default. Public feeds require a separate sharing server. GPU rental and proprietary model access are not bundled.

The studio draws 58 original stills and six silent preview loops with its [procedural 3D renderer](packages/scenes/src/shader.ts). They illustrate the controls. A separate [cutout](docs/subject/review.md) was made from the studio’s product still using U²-NetP. The licence check verifies this derivative and its source separately. See [scene settings and file hashes](docs/preview-media.json). Run `node scripts/render-previews.mjs --check` to verify the shipped files or `node scripts/render-previews.mjs preview-build` to rebuild the examples in a separate directory with Chrome. Encoded bytes can vary across browser versions.
