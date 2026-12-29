# Cut out a subject

Open **Use browser tools → Remove a background** or `#/apps/image-background-remover`. Move the comparison slider across the [studio product shot](../../apps/web/public/reel/product-shot.jpg) and the [actual cutout](../../apps/web/public/example-cutout.png). Choose a photo, review **Quick**, then select **Cut out the whole subject**. The model uses up to 5 MB on its first run. It runs on the CPU in this tab. In Canvas, select **Quick subject** on the **Remove background** step.

In Layers the original stays on its own hidden layer. Move or resize the cutout, choose **Edit mask** to refine edges, then save **Visible layers as one PNG**. The compact model may leave a narrow color fringe around some edges. **Anything** and **Person** offer separate, larger model choices.

## Actual run

A fresh Chrome profile on this Mac opened the browser tool using the launcher, imported the original project bottle image and ran the 320 × 320 [U²-NetP](https://huggingface.co/nfa04/u2netp-onnx) model with ONNX Runtime Web on a single WebAssembly thread. The launcher served a single verified weight file from the existing installation. No external requests were allowed. The cutout took 1.326 seconds from clicking through the appearance of the new layer. The 600 × 640 PNG retains 57,247 nearly opaque pixels and has 314,951 nearly clear pixels. Reopening Library after a reload produced an identical download.

[Run record](../local-runs/cutout.json) · [Before](../local-runs/cutout-input.jpg) · [Desktop output](../local-runs/cutout-result.jpg) · [Phone output](../local-runs/cutout-result-390.jpg)

From `browser-studio`, run `npm run check` then `node scripts/check-cutout.mjs` for an offline verification. It checks the hash, foreground and background samples, transparency, screen geometry, comparison slider, identical example download and upload into Layers at both sizes. Set `STUDIO_SCREEN_DIR=docs/subject` on the second command to update screen evidence. To capture another actual inference separately, point `COMFYUI_DIR` to a local installation with the verified model in `models/u2net/u2netp.onnx`. Run `node scripts/prove-cutout.mjs --subject` only when ready to replace the example and run record.

The worker adapts [OpenFal](https://github.com/imagine-art/OpenFal) and [rembg](https://github.com/danielgatis/rembg). [U²-Net](https://github.com/xuebinqin/U-2-Net) and the ONNX weights have Apache-2.0 licenses. The browser code checks the pinned SHA-256 before use.

## Screen comparison

Reviewed the [public tool](https://higgsfield.ai/apps/image-background-remover) beside the production browser build at both sizes. The early build used a generic upload area and lacked a comparison slider. The revised entry has the breadcrumb, two-column desktop layout and photo-first phone layout. The following dimensions describe the public sections and the equivalent local controls.

| Area | Desktop at 1440 × 900 | Phone at 390 × 844 |
| --- | --- | --- |
| Main panel | 1280 × 649 at 80, 108 | 358 × 451 at 16, 96 |
| Two-line heading | 547 × 96 | 326 × 60 |
| Comparison | 631 × 631 | 326 × 183 |
| Action | 547 × 48 at 105, 301 | 326 × 48 at 32, 467 |
| Guide heading | 1408 × 112 | 358 × 108 |

[Desktop entry](subject-1440.jpg) · [Phone entry](subject-390.jpg) · [Desktop choices](options-1440.jpg) · [Phone choices](options-390.jpg)

The public comparison was reviewed with remote pictures and fonts blocked. Local material, typography, charge-free action, Library and editable mask workflow are original. Below the guide, the local version demonstrates the actual transparent file over three backgrounds. The color changes only in the preview. The campaign section offers four related layouts, followed by three expandable answers and navigation to the directory, Library, help and licenses. These controls replace the longer promotional material. The phone stacks its links vertically and keeps a 16 px gutter. The production replay switches the background, verifies the related destinations and rendered illustrations, opens the PNG advice, checks the footer and downloads the exact PNG before opening the editor.

| Additional checks | Desktop | Phone |
| --- | --- | --- |
| Background preview | [Gallery](surfaces-1440.jpg) | [Gallery](surfaces-390.jpg) |
| Related layouts | [Four cards](related-1440.jpg) | [Stacked cards](related-390.jpg) |
| Advice and resources | [Open answer](advice-1440.jpg) | [Open answer](advice-390.jpg) |
