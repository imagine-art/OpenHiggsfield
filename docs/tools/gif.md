# Save a clip as a GIF

[Open Save a clip as a GIF](https://imagine-art.github.io/OpenHiggsfield/#/video/gif) · [All tools](README.md)

Turn part of a video into a looping picture for chats, documents and README files that don’t play video. It runs in your browser. The clip is not uploaded, and no model or key is needed.

1. Add an MP4 or WebM. From Library, open a clip’s menu and choose **Save as GIF**.
2. Set **Start** and **Length**, up to 15 seconds. The player repeats the chosen part.
3. Pick a size, a frame rate and how it plays, then choose **Make GIF**. **Stop** leaves your clip unchanged.
4. Check the picture and the file size below it. Change a setting to try again, or choose **Download GIF**. The result is also saved to Library.

| Setting | Choices |
| --- | --- |
| **Size** | The longer side is 320, 480 or 720 pixels. A smaller clip is not enlarged |
| **Frames per second** | 10, 14 or 20. The movement keeps its real speed |
| **Playback** | **Repeat**, **Back and forth**, which hides the jump at the end of a loop, or **Play once** |

## If the file is too large

Make it shorter first, then smaller, then lower the frame rate. Only the parts of the picture that change are stored, so a clip from a still camera takes far less space than one where the whole view moves. [Steady a clip](steady.md) can help with a handheld shot.

## What a GIF cannot do

It has no sound, and at most 255 colours for the whole clip. Smooth skies and skin show a fine dot pattern. For full quality, share the original video.

## How it works

Colours are chosen from ten moments across the clip and used for every frame, so they don’t flicker. Changes too small to see are left out. The code is in [`gif.ts`](../../browser-studio/packages/on-device/src/gif.ts), with no added dependency.

To check it in Chrome against the source clip, run these commands in `browser-studio`:

```sh
npm run build
node scripts/check-clip-gif.mjs
```
