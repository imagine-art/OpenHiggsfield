# Editing Room

[Open Editing Room](https://imagine-art.github.io/OpenHiggsfield/#/editing-room) · [All tools](README.md)

Use a **Multitrack** project to arrange footage and audio on separate tracks. To change a short section with [Moments](moments.md), use a **Linked timeline**. Both appear under **Your edits** in the browser where you made them.

## Cut a multitrack movie

1. Set **Frame shape** and choose **New multitrack edit**. To practice with a night drive, choose **Try a sample clip** instead.
2. Give the project a name. Use **Picture**, **Video** or **Sound** to add files to the project. Drag them from the media panel onto the timeline.
3. Drag the edges of a clip to trim it. Position a sound on a separate track and play the sequence to check the timing.
4. Choose **Export → Export Video**. Review the export range and format, start the export and keep the tab open until you can choose **Download**.
5. Choose **Save & close** to return to **Your edits**. To back up the editable timeline and its media, use **Download project** inside the edit. Restore the `.studio.zip` file with **Editing Room → Open project archive**.

If an edit disappears from the list, try **Find local projects** in the same browser profile at the same address. This searches the browser's storage for multitrack projects.

## Work on a linked timeline

Choose **Edit a tracked or masked section** or open an existing **Linked timeline**. To start fresh, open the **Edits** folder menu and choose **New edit**.

1. In **Media**, use **Add clips** or **Picture**. Drag clips to reorder them. To split a shot, select it, place the playhead inside it and press **S**. Use the **+** between clips to add a transition and adjust **Overlap**.
2. Add a **Title** or **Sound** and drag it to the right time. Open **Moments** to change a selected range.
3. Under **Captions**, enter lines or import SRT or VTT. **Transcribe English** runs Whisper Tiny in the browser after a first download of up to 69 MB. Check the words and timing.
4. Under **Loudness**, choose **Check loudness** to measure the finished mix. Sounds that play together add up, and peaks above 0 dB distort. Set **Export loudness** to **Prevent distortion only**, or pick a level for online video, speech or broadcast. A quiet mix is raised by up to 20 dB, with its highest peaks held at −1 dB. If that would flatten the peaks too much, the export stays quieter than the target. The preview keeps the timeline levels.
5. Choose **Export** to download the movie and save a copy to Library. The timeline saves separately. Wait for **Saving…** to clear before leaving.

To keep the effects editable on another computer, choose **Edits → Share or import timeline → Save editable timeline**. See [Share or import projects](projects.md) to reopen the `.ohfedit` file.

### Choose an export format

Open the arrow beside **Export** on a linked timeline. The list shows what this browser can write, and your choice is kept for the next export.

| Format | Use it for |
| --- | --- |
| **Automatic** | H.264 in an MP4. Without H.264, as in some Linux browsers, it writes VP9 in an MP4. |
| **MP4 · H.264** | Sharing, and most players and editors. |
| **WebM · VP9** | Web pages and open-source editors. |
| **MP4 · AV1** | Usually the smallest file. Older phones, televisions and editors may not open it. |

A greyed-out format has no encoder in this browser. Try current Chrome or Edge on a computer, or pick another format. The browser's audio encoders decide the sound: Opus where it can play from an MP4, and AAC otherwise. WebM always uses Opus. If another program opens the movie without sound, it may not support Opus in an MP4.

A multitrack project has its own list under **Export → Export Video**.

## Finish a linked timeline in another editor

Choose **Edits → Export for another editor** to keep cutting in DaVinci Resolve, Premiere Pro, Kdenlive or another tool. The download is a zip with the original files in `media/`, the timeline as `timeline.otio` ([OpenTimelineIO](https://opentimeline.io/)) and `timeline.xml` (Final Cut Pro 7 XML), and `captions.srt` when there are captions. Unzip everything, import one of the two timeline files and, if asked, point your editor to `media/`.

| Carried over | Not carried over |
| --- | --- |
| Clip order, trims and timing at 30 frames per second | Framing: crop, pan and zoom |
| Fades and dips to black, as transitions with handles | Slide, push, zoom and blur transitions, which become marked dissolves |
| Clip sound and separate sounds on their own tracks | Moments, which leave a marker |
| Layers, on their own tracks | Their size, position, shape and fades, which a marker describes |
| Volume and mute (volume in the XML only), but not fades or **Lower under voices** | The look of titles, which become markers and `titles.srt` |

WebP and AVIF pictures are saved as PNG. Premiere Pro cannot read WebM, so convert those files first. Multitrack projects use **Download project** instead. The originals together must be under 4 GB.

## Put a logo or a second video on top

On a linked timeline, **Layers** in the **Media** tab puts pictures and videos over the film, such as a logo or someone talking in a corner.

1. Move the playhead to where the layer should start. Choose **Picture on top** or **Video on top** and pick a file. The layer lasts until the end of the film, or of its own file.
2. Drag it on the preview. Pull the dot at its corner to resize it. With the keyboard, select the layer on the preview and use the arrow keys, **+** and **−**. Hold **Shift** for bigger steps.
3. Set its shape, opacity and fades in the **Media** tab. **Circle** shows the middle of the file.
4. Drag the layer or its edges in its own row on the timeline to change when it plays. **S** cuts the selected layer at the playhead and **Delete** removes it.

Layers cover transitions and Moments, and lie under captions and titles. With several layers, **Forward** and **Backward** decide which one is on top. Transparent parts of a PNG or WebP stay transparent. A video layer plays its sound, and its **Volume** can be turned down to 0. An edit holds up to 32 layers. In a multitrack copy, they become part of one rendered clip.

## Cut out the pauses

On a linked timeline, **Pauses** in the **Media** tab finds the silent parts of a voiceover or a talking clip and removes them together. The sound is measured in the browser. There is no model to download.

![Pauses marked on a linked timeline, with the list of pauses to remove](../../browser-studio/docs/pauses/pauses-1440.jpg)

1. If the edit has more than one sound, clear the box next to the music under **Listen to**. Music that plays through a pause would hide it.
2. Choose **Find pauses**. Each pause appears in the list and as a mark above the tracks. Select a time to move the playhead there.
3. Adjust **Shortest pause**, or raise **Quieter than** if the room is noisy. **Keep on each side** leaves a breath around the words.
4. Clear any pause you want to keep, then choose **Remove**. One **Undo** brings them all back.

| On the timeline | What happens |
| --- | --- |
| Clips, and the sounds you listened to | Cut at the same places, so lips and voice stay in sync |
| Music and other sounds | Play on without a cut and end at the same point of the film |
| A still picture | Gets shorter |
| Layers | Videos are cut with the film under them. Pictures get shorter |
| Transitions and rendered sections | Are never cut. A pause stops at their edge |
| Titles, captions and Moments | Move with the picture and get shorter if a pause was under them |

A pause that would remove a whole shot, a caption or an effect, or that has a title on screen, starts cleared. Sound linked to a shot that is cut becomes independent. In a **Multitrack** project, use that editor's own silence removal instead.

## Fade a sound and lower music under voices

Select a sound on a linked timeline to shape it in the **Media** tab. The preview and the export use the same levels.

| Setting | What it does |
| --- | --- |
| **Fade in**, **Fade out** | Up to 10 seconds at each end, shown as slopes on the timeline. Cutting a sound keeps each fade on its own side |
| **Lower under voices** | Turns this sound down by 6, 12 or 18 dB while your clips or other sounds are heard |

Use **Lower under voices** on the music, not on the voice. The music is already down when the first word starts, stays down through pauses shorter than a second and then comes back up. It listens for any sound, not only speech, so turn down the **Volume** of clips with constant background noise. The sound is measured in the browser, so the first **Play** can take a moment on a long timeline.

## Copy a linked timeline into a multitrack project

Choose **Edits → All projects**. Next to your linked timeline, **Copy tracks** keeps simple cuts and sound tracks separate. If the timeline uses titles, captions, framing, transitions, linked sound or Moments, **Copy as one clip** renders the changes into a single clip. Use **Original timeline** in the copy to return to the editable source.
