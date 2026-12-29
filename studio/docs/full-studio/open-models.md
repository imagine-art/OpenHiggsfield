# Running models on your computer

Open Home on the machine running the studio and choose **Best model for my computer**. A device check looks for an available local model. If you prefer to work entirely in the browser, choose **Pixel art** in Image or **Free browser voice** in Speech. Neither needs ComfyUI. A first download requires a connection. You can also select files you already have under Advanced.

The compact Z-Image setup uses the same weights for text prompts and restyling. Keep the studio running during installation. Pause preserves partial downloads. Resume checks the range, byte count and SHA-256 before making each file visible to ComfyUI. Existing files are verified in place. Move an incorrect file aside manually so a working installation is never overwritten.

## Starting choices

| Screen | Model and model card | Minimum graphics memory in the workflow catalog | Model files |
| --- | --- | --- | --- |
| Image | [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo), Apache-2.0 | 12 GB | [Compact pack](https://huggingface.co/Comfy-Org/Z-Image-Turbo) 12.17 GB, standard 20.69 GB |
| Pixel art | [Mini Pixel Art L-P1](https://huggingface.co/AnticPan/mini-pixel-art), MIT | Browser CPU | About 62 MB with the runtime |
| Edit | [Qwen Image Edit 2511](https://huggingface.co/Qwen/Qwen-Image-Edit-2511), Apache-2.0 | 24 GB | 30.99 GB with the fast adapter |
| Inpaint | [MOSS Image](https://huggingface.co/Comfy-Org/MOSS-Image), [AnyPaint](https://huggingface.co/yijunwang2/moss-anypaint) and [eight-step adapter](https://huggingface.co/lodestones/MOSS-Image-Base-8-steps-dmd), Apache-2.0 | 16 GB | 16.75 GB and the AnyPaint nodes |
| Compact video | [Wan 2.1 VACE 1.3B](https://huggingface.co/Wan-AI/Wan2.1-VACE-1.3B), Apache-2.0 | 8 GB | 4.45 GB with the external GGUF extension |
| Video | [Wan 2.2 TI2V 5B](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B), Apache-2.0 | 12 GB | 18.14 GB for text and image inputs together |
| Speech | [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), Apache-2.0 | Browser CPU | About 123 MB with Heart, dictionary and runtime |
| Speech on ComfyUI | [Chatterbox](https://huggingface.co/ResembleAI/chatterbox), MIT weights | 6 GB | Optional external node pack. Check its terms separately. It is excluded from the automatic installer. |

These are catalog estimates for disk and graphics memory. Hardware, offloading support and installed nodes affect actual capacity. Home offers separate downloads for compact image and video models. The other ComfyUI workflows use their own setup plans. Restricted models remain manual choices. An explicit selection in a link, saved job or recipe takes precedence.

## Compact video

On Home, choose **Choose a model → Set up video → Check video setup**. This option uses [ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF) in the separate ComfyUI installation. Check that the extension is available before downloading the [video weights](https://huggingface.co/samuelchristlie/Wan2.1-VACE-1.3B-GGUF), [text encoder](https://huggingface.co/city96/umt5-xxl-encoder-gguf) and [decoder](https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged). The installer verifies these three files and does not install extensions.

Choose **Open Video**, describe the motion and select 3 or 5 seconds. You can also supply one starting picture. The studio fits the picture to the chosen aspect ratio and encodes it as the first frame. Its colors and edges can change during encoding. Both workflows request silent video at 16 fps and use 512 × 288, 288 × 512 or 384 × 384.

### Troubleshooting Compact video

Use the Python environment that runs ComfyUI. The tested loader uses `gguf==0.19.0`, `sentencepiece==0.2.3` and `protobuf==7.37.1`. On an offline computer, bring the [pinned extension](https://github.com/city96/ComfyUI-GGUF/tree/6ea2651e7df66d7585f6ffee804b20e92fb38b8a), the three verified model files and the compatible Python wheels including their dependencies. Put the extension under ComfyUI’s `custom_nodes/ComfyUI-GGUF`. Activate its Python environment and point this command to your wheels folder.

```sh
python -m pip install --no-index --find-links /path/to/wheels gguf==0.19.0 sentencepiece==0.2.3 protobuf==7.37.1
```

Restart ComfyUI and choose **Check video setup**. The compact file’s VACE adapter lacks a patch weight. The studio uses the base Wan model for motion. Text prompts start from an empty video latent. A photo requires the built-in `CosmosPredict2ImageToVideoLatent` node, which encodes the starting picture in Wan 2.1 format. The decoder processes short groups of frames to reduce peak memory. Keep other model jobs closed on computers with shared memory.

## Advanced setup

Run ComfyUI as a separate program on this machine. The installer looks under the user's home directory for ComfyUI, Documents/ComfyUI and ComfyUI_windows_portable/ComfyUI. If several exist or the installation is elsewhere, set `FUOBE_COMFYUI_DIR` to the directory containing `models` and restart the studio. Verify the local connection in Settings. The installer accepts a browser request from the local owner on loopback with a local ComfyUI connection. It has no URL or path input.

The required model file revisions, sizes and digests are in [model-pins.json](../../workflows/comfyui/model-pins.json). The browser tools verify each selected or fetched file. [Pixel art](pixel-run.json) and [speech](speech-run.json) record real runs. Device checks and file verification alone do not establish that a model produced a usable output.

## Voice recordings

Open **Audio → Speech → Free browser voice**. Choose Heart, Bella, Michael or Adam. Type one short English sentence, review the download size and choose **Make voice**. Listen before saving. **Add to edit** puts the recording in a new project or the project you selected. Use **Advanced** to supply the verified files offline.

Use [model_quantized.onnx](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/blob/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx). The smaller mixed-precision graph returned no usable audio for Michael in a browser run. The current model produced four distinct [recordings](speech-run.json), checked by ear, playback, file hash and the saved edit. The first voice needs 123,401,490 bytes including the browser runtime. Each further voice adds 522,240 bytes when the other files are cached.
