# Body tracking

Open **Apps → Body Double → Live** on localhost. Leave **Pose guide** selected. Choose a short video with one person visible from head to toe, or allow the camera when prompted. Use **Record** and then **Stop and save** to keep a silent WebM of your video with the joint-driven guide. You can rotate the second view and change the material. Camera frames stay in the browser.

The studio prepares the [MediaPipe](https://github.com/google-ai-edge/mediapipe) runtime from the pinned npm package when you build or start development. The guide requests [Pose Landmarker Lite](https://huggingface.co/ipsilondev/mediapipe-pose-landmarker) on first use, under Apache-2.0. The download is 5.8 MB. For offline use select the original `pose_landmarker_lite.task` in Advanced tracking setup. Either source must match the pinned size and SHA-256 before camera access.

## What was tested

The [run record](pose-run.json) came from the production source copy with its previous tracking runtime removed before building. Chrome loaded real model weights. It tracked a moving figure drawn for calibration, saved the composited recording, then played it back. It also processed a canvas stream in place of a physical camera. The check covers denial of bad weights before requesting permission, cancelling a delayed request, disconnecting, reconnecting and stopping. It blocks uploads, provider jobs and external traffic. No physical camera was used.

To repeat, run `CHROMIUM_PATH=/path/to/chrome node scripts/check-live-pose.mjs --run 3451 --model /path/to/pose_landmarker_lite.task` against a disposable local server without InstantHMR installed. Use `node scripts/check-live-pose.mjs` to check the resulting recording and evidence offline.

## Optional detailed body

The Live pose guide estimates joints. It cannot recover the exact surface of a body or clothing. The separate InstantHMR option uses [Naturalpad's weights](https://huggingface.co/momolesang/InstantHMR). Its publisher specifies the SAM License for the network and body graph, plus a non-commercial restriction for nano. Detailed Live inference was not run. Advanced users who hold the required rights can provide their own files through `python3 scripts/setup-tracking.py --body-models /path/to/folder` before starting the server. This installs additional runtime and vision files. The Photo and Clip tools use separate ComfyUI workflows.

Only use the detailed option on a private installation if your intended use and local hosting of these files are allowed. Keep them out of public packages. The [publisher's file list](https://huggingface.co/momolesang/InstantHMR/tree/fcde80ffe1181c946ef99251484c80083e8faede) includes `instanthmr-nano.onnx` and `mhr-body.onnx`. Place the pair together, then run the following from this repository.

```sh
python3 scripts/setup-tracking.py --check-body-models /path/to/weights
python3 scripts/setup-tracking.py --body-models /path/to/weights
```

The first command reads the files offline and checks their published sizes and hashes. It does not write files. The second installs the checked pair at the runtime's existing addresses. If you hold an older `instanthmr-nano-w16.onnx` conversion, the installer checks the expected binding names instead. Confirm the source and rights yourself. Keep only one network in that folder. The installer refuses an incomplete pair, Git LFS pointers and conflicts with other files.

Restart the studio. Open **Apps → Body Double → Live → Tracking model → InstantHMR**. Choose your own short, well-lit full-body clip. Check alignment, choose a surface style, record the view, stop and play the downloaded WebM. The requested owner check covers the detailed surface, motion and recording. The unrestricted Pose guide is available without this optional installation.

The local automated checks used tiny byte fixtures with test digests to check installation, plus incompatible and nonfinite frame buffers to check rejection before smoothing. No restricted file was downloaded, installed or executed. The missing-file path and the unrestricted recording were tested in Chrome.

## Expressions in Live edit

Open Live edit on a connected studio, add a picture, then turn on **Mirror**. On a phone the switch is under Live settings. Allow the camera to use the [Face Landmarker](https://huggingface.co/ipsilondev/mediapipe-face-landmarker) tracker. The first run checks for a local model, then retrieves the pinned 3.8 MB MediaPipe task if it is absent. The runtime verifies the file before loading it. Mirror reads the camera in your browser and passes words describing a stable expression to the live editing workflow. Stop Mirror to close the camera.

The browser check uses the real Face Landmarker and a simulated camera with a moving shape. It checks permission denial, a corrupt file, a successful retry, the no-face state, disconnection and cleanup at 390 and 1440 pixels. GPU requests are intercepted. This test does not establish expression accuracy on a human, physical camera compatibility or an edited image from a live GPU.
