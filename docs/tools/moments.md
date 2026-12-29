# Moments

[Open Moments](https://imagine-art.github.io/OpenHiggsfield/#/editing-room?tool=moments) · [All tools](README.md)

In [Editing Room](editing-room.md), choose **Edit a tracked or masked section** or open a **Linked timeline** and select **Moments**. You can change lighting, colour, focus or camera movement over a time range. These effects run locally with WebGL.

## Push in on a detail

1. Choose **Upload video to edit** or try **Use sample** on an empty picture track. To start fresh from another linked timeline, choose **Edits → New edit → Moments**.
2. If an effect is already selected, choose **New range**. Move the playhead to the start of the action and choose **Move camera**. Set **Zoom motion** above zero and adjust **Center X** and **Center Y** toward the detail.
3. Drag the effect’s edges or enter **In (s)** and **Out (s)**. A new range lasts up to three seconds. Increase **Fade edges** for a gentler start and finish.
4. With the effect selected, choose **Relight** to change exposure over the same interval. Use the arrows to change effect order. Choose **New range** before adding an effect elsewhere.
5. Compare **Original** with **Edited**. **Original** bypasses the effects in the preview. **Export** always renders the edited movie.

Ranges stay at the same timeline times after you trim or reorder shots. Check them again after changing the cut.

## Render a section

Choose **Edit a section** and set the start and end times. **Use shot** selects the clip under the playhead. **Use effect range** copies the timing of a selected effect.

- **3D camera** and **Upscale 2×** download a browser model on first use. Choose **Render section** for a range of up to ten seconds.
- **Edit by prompt** and **Replace a subject** need **Wan 2.1 VACE · Edit a clip** in [ComfyUI](../local-model.md) or [your fal key](../provider.md). Choose up to five seconds for Wan or three to ten seconds for fal. The paid option sends the section and any replacement picture to fal.
- For a replacement, add a picture you have permission to use. **Limit the change to a box** lets you mark a fixed area on the middle frame. Check that the subject stays inside it throughout the range.

The result appears as a new layer. Select it to adjust **Opacity** or **Fade edges**. Sound and text stay on their tracks.
