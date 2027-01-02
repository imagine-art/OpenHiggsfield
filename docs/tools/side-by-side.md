# Clips side by side

[Open Clips side by side](https://imagine-art.github.io/OpenHiggsfield/#/video/side-by-side) · [All tools](README.md)

Put two to four clips in one video to compare models, takes or a before and after. It runs in your browser. Nothing is uploaded, and no model or key is needed.

1. Choose **Add clips** and pick from Library or your files. After a vote on two clips in [Arena](arena.md), **Share as one video** opens both with their model names.
2. Edit the **Name on the picture**, or clear it to show none. If one clip starts late, set **Start at** to line them up. The arrow changes the order.
3. Choose how to arrange the clips and check the preview. **Play again** starts all of them together.
4. Choose **Make video**, then **Download**. The result is also saved to Library.

| Setting | What it does |
| --- | --- |
| **Arrange** | A row, a column or a 2 × 2 grid. Every clip gets the same space, shaped like the first clip |
| **When a clip ends first** | **Hold its last frame**, **Start again**, or **End the video** with the shortest clip |
| **Sound** | The sound of one clip, or none |
| **Crop to fill** | Fills the space of each clip. When it is off, clips of another shape keep their whole picture, with empty space around it |

The longer side is up to 1920 pixels, at 30 frames per second and up to 60 seconds. The browser needs a video encoder, as in current Chrome or Edge on a computer.

To check it in Chrome against clips with known colours and tones, run these commands in `browser-studio`:

```sh
npm run build
node scripts/check-side-by-side.mjs
```
