# Motion Control

Open `/motion-control`, add a character image and a driving video, and optionally describe the scene. Select the model in the composer. Open-source mode starts with Wan Animate 2 and also offers Wan Fun Control. The setup card tells you which files a model still needs. The clip length, dimensions and frame rate are shown when the file reports them.

## Public comparison

On 29 December 2026 the public `/motion-control` address returned 404 at both 390 × 844 and 1440 × 900. The public workflow guide at `/blog/kling-motion-control-3` describes separate character and motion inputs plus an orientation choice. There was no accessible signed-in editor to measure. We used the existing [Fuobe](https://github.com/workingprototype/Fuobe) MIT composer, with our own text, files and model selector. The [Wan Animate reference](https://github.com/Wan-Video/Wan2.2) and [Comfy workflow template](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_wan_animate2.json) informed the input check. No model package, service login or third-party assets were needed for it.

At 1440 the studio places two separate upload tiles, an optional prompt and model controls inside a centred 760 px composer. At 390 it uses 16 px margins, puts settings behind a button, and wraps the GPU setup guidance below the toolbar. An unavailable provider offers setup through the studio. A temporary upload failure preserves the file and provides a retry button. The ownership and availability of a model still determine which settings it exposes.

The [Kling Motion Control endpoint](https://fal.ai/models/fal-ai/kling-video/v3/pro/motion-control/api) limits video-facing input to 30 seconds and image-facing input to 10. Both images and videos require at least 340 px per side, with a picture ratio between 0.4 and 2.5. The composer, trimming rule and generation planner now use the selected orientation. For stored clips the quote uses the video track length from the file. A changed or unverifiable duration stops a direct paid transfer. Local models retain their own limits.

## Verification

Run `node scripts/check-motion-control.mjs` to replay the measured checks and verify 14 PNG captures in `coverage/studio-motion-control/`. For a fresh pass set CHROMIUM_PATH to Chrome and add `--disposable 3435` against an isolated credential-free server listening on 127.0.0.1. The script builds an original character chart and a four-second 640 × 360 silent test clip with WebCodecs and the project's mp4-muxer. It blocks external requests and generation writes, interrupts the first upload locally, retries, reads the actual uploaded clip metadata, reloads the page, plays the clip, removes both inputs, reloads again and checks the alternative model. Only the two files from each pass are removed from storage.

Run `node_modules/.bin/vitest run tests/motion-control-preflight.test.ts tests/motion-control-uploads.test.ts --maxWorkers=1` for the model rules and stored-header tests. These exercise the local planner and quote path without a paid provider or model inference. The video preview shows the input clip. No generated performance is claimed here.
