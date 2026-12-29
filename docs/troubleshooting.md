# Troubleshooting

**Before clearing site data or switching addresses, export important work.** Projects, Library and browser settings belong to the current browser profile and site. The launcher, GitHub Pages and a self-hosted copy have separate storage.

## My projects are missing

Return to the same browser profile, protocol, hostname and port. Even `localhost` and `127.0.0.1` have separate libraries. Check **Profile** for recent work or **Editing Room → Your edits**. Use **Find local projects** to recover multitrack entries in this browser. For a deleted Cinema project, check **Cinema Trash**.

Use **Editing Room → Open project archive** for a multitrack `.studio.zip` file. For a linked `.ohfedit` timeline or a Cinema `.openhiggsfield.json` file, choose **Community → Projects → Open project file**. A downloaded movie contains the rendered result. Keep an [editable copy](tools/projects.md) for later changes.

## The launcher is missing or will not open

- Use the [release archive](https://github.com/imagine-art/OpenHiggsfield/releases/latest) for your system. Pick `mac-arm64` for Apple silicon, `mac-x64` for Intel Macs, `windows-x64` for Windows or `linux-x64` for Linux with glibc. Extract the whole archive before launching. The source and Pages ZIPs have different contents.
- Older archives may lack **Start with provider** or automatic model setup. Check the release notes and the extracted folder. You can also [run from source](../runtime/README.md#how-the-launcher-works). The scripts are unsigned. If your system blocks them, use the [browser studio](https://imagine-art.github.io/OpenHiggsfield/) or the source setup.
- If the launcher says it is already running, return to its tab or stop the old launcher with Ctrl+C before opening another. Closing the browser tab alone leaves the process running.
- If a self-hosted page is blank, serve the built directory over HTTP or HTTPS and include the trailing slash in a subdirectory URL. See [static hosting](self-hosting.md#publish-to-a-static-host).

## The studio cannot find ComfyUI

1. Open ComfyUI on the computer running your browser. Finish its first-run setup. After installing it, restart the launcher and select **Check again**. Only the desktop launcher can offer **Start ComfyUI Desktop**.
2. The launcher checks ports 8188 and 8000. The standalone runner defaults to 8188. For a different port, set `COMFYUI_URL` to the correct local HTTP address before starting the process. For a missing model folder, set `COMFYUI_DIR` to the directory containing `models/checkpoints`.
3. If you paired manually, enter the current terminal token again after a page reload or runner restart. Check the runner's [status response](api.md#paired-runner). If the browser blocks local connections from the public site, open the studio from the launcher. Keep ComfyUI and the runner on loopback.

## A model is unavailable or a download stopped

**No verified match yet** can mean a missing workflow node, a missing file or insufficient memory. Open **Choose a model** and compare the [memory and disk estimates](local-model.md#check-space-and-memory). A working image model tells you little about video support. Wan needs a separate check, and the compact pack needs compatible GGUF loaders.

For an interrupted download, check free space and connectivity, wait for any other installer to finish and choose **Retry download**. If the installer reports a different file version, back up the existing file and move it aside before retrying. Refresh ComfyUI's model list after installation.

If a render fails for lack of memory, close other GPU apps and try a draft image or a three-second clip. Check ComfyUI's queue before resubmitting. If your ComfyUI version cannot stop one running clip, stop it in that queue.

## A Python tool cannot install or run

Use the tab opened by `npm start` in `browser-studio/`. Check the [requirements for your tool](local-model.md#install-a-python-tool) and restart the helper after installing Git, Python, uv or FFmpeg. If setup stops while fetching source, check that Git can reach GitHub and that the installation folder has free space. Retry **Install on this computer**.

The helper handles one installation or job at a time. Let it finish or choose **Cancel** in its tab. Select **Check again** if a tool still says it is busy. A completed file is only available from the helper for a short time, so download it before leaving if saving to Library fails.

## A key or paid request failed

- **Start with provider** works in the tab opened by that launcher. Keep the terminal open. A key entered in **Sources → Advanced** belongs to a separate [browser connection](provider.md#choose-from-a-providers-models).
- For [ImagineArt images and video](provider.md#use-imagineart-for-images-and-video), restart the local helper with `npm start -- --imagineart` and reconnect in its tab. Check the variable name if you set it in your shell. The helper reads `IMAGINE_API_KEY`. The standalone desktop runner uses `IMAGINEART_API_KEY` for its image shortcut.
- For the advanced Replicate connection or MCP, use the [web helper](api.md#web-helper) started by `npm start`. The standalone model runner on port 8789 serves a different API.
- If a request times out, fails after submission or is cancelled, check the provider's job history and billing before trying again. A remote job can still finish and incur a charge.

## Preview or export looks wrong

**Moments** needs WebGL. Enable graphics acceleration in the browser or remove the affected effects before exporting. **Original** bypasses the moment effects in the preview. Export always applies them.

For **Video → Edit**, start with a short MP4 in a recent Chrome browser. Fast cuts can cause interpolation artifacts. HDR output needs a compatible WebCodecs encoder and 10-bit VP9 playback. Converting SDR footage cannot recover clipped highlights.

## A Canvas run or room stopped

Choose the failed step, correct its inputs or connection and select **Retry**. Check the provider history first for any paid step. Earlier unchanged results can be reused while their files remain in this browser.

[Live Canvas](tools/live-canvas.md) connects tabs in the same browser profile by default. For separate profiles, use the local relay on both sides. Use **Save & exit** before the last participant leaves. The relay keeps no project history.

## Report a problem

[File a bug](https://github.com/imagine-art/OpenHiggsfield/issues/new?template=bug.yml) with the tool, setup method, browser, operating system and steps to reproduce it. Remove keys, tokens, room links and private media first. Editable timelines contain full source files. [Report security issues privately](https://github.com/imagine-art/OpenHiggsfield/security/advisories/new).
