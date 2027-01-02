# Connect a local model

OpenHiggsfield can run [pixel art and speech](getting-started.md#try-a-browser-model) in the browser. For larger images and short video, the desktop launcher connects the studio to ComfyUI on the same computer. The launcher includes the web app and its local runner. To install ComfyUI and a starter model together, choose **Run on your own GPU**. Copy the command for image or video and run it in the repository root. Check the [requirements and download sizes](../runtime/README.md#automatic-setup) first. The steps below cover manual setup.

For speech, dubbing and narrated shorts, [install a Python tool](#install-a-python-tool) from the local studio. These tools use their own environments and can run without ComfyUI.

## Make a first image

If your download lacks the model installer, [build the web app](self-hosting.md#publish-to-a-static-host) and [launch from source](../runtime/README.md#how-the-launcher-works).

1. Install [ComfyUI Desktop](https://www.comfy.org/download), choose local processing and finish setup. If you already use ComfyUI, open your existing installation.
2. [Download the launcher](https://github.com/imagine-art/OpenHiggsfield/releases/latest) for your computer. Unzip the whole folder, open **Start OpenHiggsfield** and keep its window open. Work in the browser tab it opens.
3. Select **GPU → Run on your own GPU → Make an image**. If prompted, choose **Start ComfyUI Desktop**. For a manual installation, open ComfyUI yourself and select **Check again**.
4. Review the model licence and download size. Choose **Download model** for Z-Image Turbo, or **Open Image** if it is ready. The installer checks the size and SHA-256 of downloaded files. If the model is missing after installation, refresh the model list in ComfyUI and check again.
5. In **Image**, keep **Size** on **Draft** for the first run. Try `a red ceramic mug on a sunny windowsill` and choose **Generate**. For a larger square, switch from a 512 × 512 draft to **Full** at 768 × 768.

For a masked change to a photo, choose **Advanced → Other GPU tasks → Edit a picture** in step 3. [Edit an image](tools/edit-image.md) explains selecting and blending the result. ComfyUI retains copies of the input and mask in its own input folder.

## Check space and memory

These are the runner's selection thresholds for new installations. Other apps, drivers and the chosen size affect how much memory remains available during generation.

| Model | Download | Free disk | Dedicated GPU and system RAM | Apple unified memory |
| --- | ---: | ---: | ---: | ---: |
| [Z-Image Turbo](../runtime/workflows/z-image.files.json) | 12.2 GB | 14 GB | 8 GiB VRAM + 16 GiB RAM | 24 GiB |
| [Wan 2.1 VACE 1.3B](../runtime/workflows/wan.files.json) | 11.30 GB | 13 GB | 12 GiB VRAM + 16 GiB RAM | 24 GiB |
| [Wan compact](../runtime/workflows/wan-compact.files.json) | 4.45 GB | 6 GB | 12 GiB VRAM + 16 GiB RAM | 24 GiB |

**Advanced → Choose a model** checks installed files and workflow support without rendering. **Sources → Advanced → Find a model for my computer** also lists compatible manual choices. SDXL Base and Stable Diffusion 1.5 have separate use restrictions. Review each licence before choosing **Accept license and download**.

## Make a local clip

Choose **Run on your own GPU → Make a video**. If the launcher offers Wan, review the pack and choose **Download video model**, then **Open Video**. Start with three seconds and a short motion prompt. Wan makes silent clips of three, four or five seconds. One optional reference image guides the appearance and can differ from the first frame.

The launcher prefers a complete standard installation. It can select the compact pack if compatible ComfyUI-GGUF loaders are already installed. You install extensions yourself. See the [Wan setup notes](../runtime/workflows/VIDEO.md).

## Connect ComfyUI for other workflows

[Lip sync](tools/lip-sync.md), [Character swap](tools/recreate.md), Qwen Image Edit and [LoRA training](tools/train-lora.md) use the **ComfyUI** connection. Pairing the local runner alone leaves this connection off.

1. Start ComfyUI, then open **GPU → Advanced → ComfyUI** in the desktop launcher. Keep the prefilled launcher address. If you use the [web helper](api.md#web-helper) instead, enter `http://127.0.0.1:4747/api/comfyui` for its default port.
2. Choose **Test and connect**. Check **My devices** for the memory ComfyUI reports.
3. Under **Explore local workflows**, select a workflow and choose **Check installation**. This checks the default inputs without starting a render. Review the listed licences, install any missing model files in the indicated ComfyUI folders and check again. For training, use **Image → Train a LoRA → Check training support** instead.

## Pair a runner manually

Use this route to connect the [browser studio](https://imagine-art.github.io/OpenHiggsfield/#/sources) to a separate runner. With Node.js 22.23 or later and npm, open ComfyUI and run these commands at the repository root.

```sh
npm ci --prefix runtime --ignore-scripts
node runtime/server.mjs
```

The standalone runner expects ComfyUI at `http://127.0.0.1:8188`. For a custom setup, set `COMFYUI_URL` to its local HTTP address and `COMFYUI_DIR` to the folder containing `models/checkpoints` before starting the runner. The desktop launcher also looks on port 8000.

Open **Sources → Advanced → Find a model for my computer**. Paste the private token from the terminal into **Pairing token**, then select **Check computer**. Pair again after a reload. Anyone with access to the runner and token can start downloads and use configured services. Press Ctrl+C in the terminal to revoke the token.

## Install a Python tool

1. Start the [web helper](api.md#web-helper) with `npm start` in `browser-studio/`. Keep the terminal and the local studio tab open. The desktop runner on port 8789 and the static Docker image do not install Python tools.
2. Install Git and either **uv** or the Python version listed below with `venv` support. Video tools also need **ffmpeg** and **ffprobe** on your system path. Restart the helper after adding programs.
3. Open the tool in the local tab. Check free space, memory and any model terms shown there, then select **Install on this computer**. Setup needs an internet connection. You can cancel during setup and try again later.
4. Once setup finishes, review any upload and charge notices before starting a job. Keep the page open until the result appears. Save a download if the browser has trouble writing to Library.

| Tool | What to open | Python | Extra requirements |
| --- | --- | --- | --- |
| MoneyPrinterTurbo | [Narrated short](tools/studios.md#make-a-short) | 3.11 | Bring your own recording and footage for local processing. |
| AI YouTube Shorts Generator | [Find highlights](tools/studios.md#make-a-short) | 3.11 | OpenAI or Gemini key to rank the transcript. |
| Chatterbox | [Clone a voice](tools/audio.md#record-with-chatterbox) | 3.11 | Permission to copy the speaker's voice or the built-in narrator. |
| Masis Dub | [Auto dub](tools/translate.md#dub-in-the-original-voices) | 3.11 | A local chat model in Ollama or LM Studio, or paid translation through OpenAI. |
| MuseTalk | [Lip sync](tools/lip-sync.md#use-musetalk) | 3.10 | 64-bit Intel or AMD Linux and an NVIDIA GPU with a CUDA 12.4 compatible driver. |

On first setup, the helper creates a separate Python environment and uses Git to fetch only the files each tool needs at the exact GitHub commit in the [module catalog](../browser-studio/apps/runner/src/module-catalog.ts). Dependencies and model files can require additional downloads. The helper reuses the installation on subsequent runs. A change to the pinned version or adapter can require setup again.

The default installation folder is `~/.openhiggsfield/modules`. To use another drive, set `STUDIO_MODULES_DIR` to an absolute path in the helper's shell before startup. Keep the same path on future launches.

## Use a Colab session

Choose **Advanced → Google Colab → Open notebook** or open the [notebook in Colab](https://colab.research.google.com/github/imagine-art/OpenHiggsfield/blob/main/runtime/Studio-Colab.ipynb). Select a GPU runtime, run the memory check and review costs, downloads and licences before proceeding. Run the remaining cells interactively, download your output and stop the runtime. Return to **Advanced → Google Colab → Import a finished file**. GPU availability and fees depend on your account.

[Connection and download help](troubleshooting.md) · [Local API](api.md) · [Manual](README.md)
