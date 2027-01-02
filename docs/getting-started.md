# Getting started

[Open OpenHiggsfield](https://imagine-art.github.io/OpenHiggsfield/) in a recent browser. You can edit a clip and save the result without signing in. To return to the first screen later, open **GPU** or **Sources**.

## Edit a moment in a video

1. Choose **Use browser tools → Edit a video**, or open [Moments](https://imagine-art.github.io/OpenHiggsfield/#/editing-room?tool=moments) directly.
2. On an empty timeline, choose **Use sample**. If an earlier edit opens, use **Edits → New edit** and select **Moments**. The sample includes two effects.
3. Select an effect on the timeline. Drag its ends to change when it starts and stops, or enter **In (s)** and **Out (s)**. Adjust **Fade edges** to ease the change in and out.
4. Play the same section with **Original** and **Edited**. This switch changes the preview only. **Export** downloads the edited movie and saves a copy in [Library](https://imagine-art.github.io/OpenHiggsfield/#/assets).

![Moments with the sample video, effect controls and timeline](screens/preview/editing-room-tool-moments-1440.jpg)

To use your own footage, choose **Edits → New edit** and open **Media → Add clips**. To layer footage on separate tracks, open [Editing Room](tools/editing-room.md) and choose **New multitrack edit**.

## Keep an editable copy

Give the Moments edit a name and wait for **Saving…** to clear. You can reopen it under **Editing Room → Your edits** as a **Linked timeline** in the same browser profile at the same address. The public site, a local launcher and a self-hosted copy each have separate storage.

To move this timeline to another computer, choose **Edits → Share or import timeline → Save editable timeline**. On the other computer, choose **Community → Projects → Open project file**, select the `.ohfedit` file and choose **Remix in Editing Room**. The file contains the full originals, including trimmed footage and muted audio. Share the exported movie if others should only see the final cut.

Multitrack projects use a [separate ZIP archive](tools/projects.md#multitrack-projects). Choose **Download project** while editing, then **Open project archive** in Editing Room on the other computer.

## Try a browser model

Open **GPU → Advanced → Choose a model**. The first run downloads the files for your choice.

- **Mini Pixel Art** makes a small image in your browser. Try `a blue teapot with a yellow lid` and choose **Generate**. Use up to 12 English words for one object. The preview is enlarged, and the downloaded PNG is 16 × 16 pixels. First use needs up to 50 MB.
- **Kokoro** makes speech in your browser. Enter a short US English line, choose a voice and generate the audio. First use needs up to 124 MB. For a finished WAV with level adjustment and fades, open **Canvas → Templates → Local voiceover**, replace the script, select **Run all** and then **Download WAV**.

For larger images and video, [connect a local model](local-model.md) or [use a provider key](provider.md). For the rest of the studio, see the [tool guides](tools/README.md).
