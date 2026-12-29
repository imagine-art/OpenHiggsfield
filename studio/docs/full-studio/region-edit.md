# Adjust part of a picture

1. Open **Edit** or **Inpaint**. Upload a picture. In Edit, choose **Paint area**. Inpaint opens the brush immediately.
2. Paint over the part to adjust. Use the eraser, brush size, undo and redo as needed. Choose **Use this mask**. The area tile opens the same strokes again.
3. For a model edit, describe the change and review the chosen model and its setup. MOSS AnyPaint takes a mask. Edit models that use a visual reference receive a marked picture and show a note about it.
4. To adjust colour immediately, select **Adjust** next to the area. Choose a look, strength and side of the selection. Drag the comparison handle or focus the divider and use the arrow keys.
5. **Download PNG** exports at the original dimensions. **Save to Library** keeps a separate copy and its source. After saving, **Open in Video** places the copy in the starting frame slot.

The local adjustment uses five colour operations in the browser. It works without a model. It cannot invent new objects. The preview fits inside 1280 pixels. Export processes the original in strips and keeps the alpha channel. The original file remains unchanged. This tab keeps the mask and its brush strokes along with the prompt and source. A direct link that supplies its own picture takes precedence.

## Review and repeat

At 1440 and 390 px we compared the public opening page with /image-editing. See [the launch review](launch.md). The public /inpaint route returned 404 and /edit exposed a shell without a working mask canvas. For the editor controls we used the public inpainting guide (`/blog/Top-Editing-Tool-in-2025-Nano-Banana-Pro-Inpaint`). We did not inspect a private account. The workspace now supports reopening a mask after refresh and comparing a local edit without installing model weights. On a phone the toolbar wraps above the full-width image, with actions below it. The larger editor shows the same tools in one row. We tested both with a new project and with earlier results in the feed.

Run `node scripts/check-region-edit.mjs --run 3435` on a disposable local owner installation with demo mode off. Set `CHROMIUM_PATH` to an installed Chromium browser. The test paints an original 960 × 720 graphic, undoes and redoes a stroke, reloads, reopens the selection, changes controls, interrupts a save, retries, downloads and follows the Video link. All four runs used the same brush in image coordinates. The browser's displayed scale changes the covered area. The check compares the saved file against the download, verifies every untouched pixel and counts fully and partially covered pixels. The source is fetched again to confirm identical bytes. No request reaches a model. Results are in `coverage/region-edit`. Run without arguments to recheck the images and hashes.

We checked Konva's canvas filters. Fuobe already has editable brush strokes, a black and white selection, an accessible comparison slider and a local grading endpoint. The small colour module consumes those exact pixel buffers without a second canvas scene or a second stroke format.
