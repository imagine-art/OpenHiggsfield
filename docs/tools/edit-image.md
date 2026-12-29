# Edit image

[Open Edit image](https://imagine-art.github.io/OpenHiggsfield/#/image-editing) · [All tools](README.md)

To brighten a face, remove a distraction or replace an object, start by marking just the area you want to change.

1. Choose **Edit it now** and select a picture. Use **Box** for a broad area, **Brush** to extend the selection and **Subtract** to clean up the edges.
2. Choose an edit mode from the table below, then select **Preview edit**.
3. Drag the divider to compare the original on the left with the revision on the right. Use **Back to selection** to refine the mask and try again.
4. Choose **Save revision to Library** to keep a separate copy at the original dimensions, or **Download PNG**. After saving, you can choose **Turn into video** or **Open in Layers**.

| Mode | What to try |
| --- | --- |
| **Adjust** | Change brightness, contrast or saturation in your browser. |
| **Remove** | Fill the selection with nearby texture in your browser. Leave some background outside the selection for the tool to sample. |
| **AI edit** | Choose **Set up a model → Pick the best available model → Edit a picture** for Z-Image Turbo. Describe the replacement, such as “a blue ceramic pitcher”. Raise **Edit strength** for a bigger change. |

Z-Image Turbo processes a 512 × 512 copy on the paired computer. Qwen Image Edit sends the full image and a black-and-white guide to your [connected ComfyUI server](../local-model.md#connect-comfyui-for-other-workflows). If both models are connected, choose between them under **AI edit**. The browser applies the result inside your selection.
