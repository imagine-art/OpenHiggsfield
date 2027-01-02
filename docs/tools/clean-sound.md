# Remove background noise

[Open Remove background noise](https://imagine-art.github.io/OpenHiggsfield/#/audio/clean) · [All tools](README.md)

Take hiss, fan noise and mains hum out of a recording or a video in your browser. The file is not uploaded, and no model, key or setup is needed.

1. Choose **Recording** or **Video** and add a file up to 10 minutes long. From Library, open an item's menu and choose **Remove background noise**.
2. Pick a strength and select **Remove noise**. **Stop** leaves your original unchanged.
3. Play the result and switch between **Original** and **Cleaned**. Both play from the same moment. The result is saved to Library. **Download** keeps a WAV, or an MP4 for a video, and **Open in Editing Room** adds it to a timeline.

| Strength | Most it lowers the noise | Good for |
| --- | --- | --- |
| **Light** | 10 dB | The most natural sound |
| **Standard** | 18 dB | Most recordings |
| **Strong** | 28 dB | Loud noise. Quiet words may sound thinner |

Length and timing stay the same. The picture of an H.264 MP4 is normally copied without being compressed again. Other videos are exported as a new MP4.

## What it cannot fix

- Sudden sounds such as a door, a cough or keyboard clicks stay.
- Other voices, music and echo stay. To separate a voice from music, use **Clean and split speech** in [Voice workshop](https://imagine-art.github.io/OpenHiggsfield/#/audio/voice), which needs a local model or your own provider key.
- A note held for several seconds looks like noise, so music can lose some of its sustained sounds.
- Noise needs a gap between words to be recognized. Very loud noise can take parts of the voice with it.

## How it works

The recording is read as short overlapping spectra. In each narrow band, the level that remains between words is taken as the noise, and is read again every two seconds so it can follow a slow change. Each band is then turned down by how much of it is noise at that moment. Both stereo channels get the same change, so voices stay in place. The code is in [`clean.ts`](../../browser-studio/packages/on-device/src/clean.ts).

To check it in Chrome against speech with known noise, run these commands in `browser-studio`:

```sh
npm run build
node scripts/check-clean-sound.mjs
```
