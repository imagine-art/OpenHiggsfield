# Reframe

Open **Reframe** or the video workspace’s **Reframe** entry. The main composer supports model-based frame extension. Choose a source clip, inspect the available model and its output settings, describe what belongs in the new space when the model accepts a prompt, then review the engine before submitting.

## Resize without generation

On a self-hosted owner installation, choose **Crop or fit locally**. The device picker adds the clip to this studio’s Library. The Library picker reuses a saved clip.

- **Crop** fills the selected shape and cuts away the excess. Move the position slider to keep the subject in frame.
- **Fit** leaves the entire shot visible and fills the remaining space with dark margins. The position slider moves the shot inside that space.
- **Mute** omits audio. Otherwise the browser decodes and re-encodes the sound. If it cannot read the track, export stops and asks whether to mute.
- **Export clip** runs in this browser. Stop and retry keeps the source and settings. Download the result or save it to Library before leaving. The saved Library URL, shape, placement and mode return on reload in this viewer’s tab. Mute resets between visits.

| Shape | Output pixels |
| --- | --- |
| 9:16 | 720 × 1280 |
| 16:9 | 1280 × 720 |
| 1:1 | 960 × 960 |
| 4:5 | 864 × 1080 |
| 3:4 | 810 × 1080 |
| 4:3 | 1080 × 810 |

Choose MP4, MOV, M4V or WebM the browser can decode, from 0.1 to 60 seconds long and up to 96 MiB. Exports use a constant frame rate, at most 30 fps. Fractional rates are rounded and the default when unknown is 24. Re-encoding can change the file duration slightly. The self-hosted owner feature uses the existing [Fuobe](https://github.com/workingprototype/Fuobe) picker and editor runtime, WebCodecs and the installed [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) package. We checked [local-video-cropper](https://github.com/tap5a/local-video-cropper) for workflow ideas. All framing math and controls here use the studio’s own components.

## Screen review

The signed-out `/reframe` address returned 404 at both widths. The public aspect-ratio guide describes the existing-video workflow. We reviewed the local model picker and settings alongside the public view. No private workspace was accessed. The local resize tool has its own dialog.

| Path | 1440 × 960 | 390 × 844 |
| --- | --- | --- |
| `/reframe` | Studio header and local tool above the model composer. Fit, crop, position and both players in a centered dialog. | Same actions under the title. The dialog scrolls vertically, with file and six shape choices grouped above the preview. |
| `/ai/video/reframe` | Alternate layout hosting the same workspace and settings | Same crop and fit choices reopen inside the mobile layout |

## Replay

Use an isolated local owner build with demo mode off and the studio’s original 5-second campaign exports in `coverage/ad-campaign`. Set `CHROMIUM_PATH` to a Chromium build with MP4 recording and playback. The second input uses a quiet 440 Hz calibration tone recorded in the isolated browser with the original clip. No model, external service or additional recording is used.

```sh
node scripts/check-reframe-flow.mjs --run 3435
node scripts/check-reframe-flow.mjs
node_modules/.bin/vitest run tests/reframe-geometry.test.ts tests/compare-source.test.ts tests/wan-successors.test.ts tests/fx-pairs.test.ts --maxWorkers=1
```

The 18 focused tests cover geometry and handoff behavior. On the illustrated production build, Chrome saved 30 local screenshots and four playable 1280 × 720 MP4 exports in `coverage/reframe`. Both cropped clips were silent. The fit exports kept the original sound state, including the phone fixture’s 440 Hz signal. The source and downloaded durations differed by less than 0.07 seconds. Sampling the frame at 1.2 seconds gave a mean brightness of 9 at the fit margins and 255 at the matching crop edges.

The script switches through all six shapes, moves the framing control, reloads the saved draft, interrupts a source read, retries, stops an export in progress, retries again and plays the finished clip in the Library viewer. Both saved clips matched the downloads byte for byte. This verifies local encoding and the model settings screen. It does not exercise generative outpainting or a WebM input.
