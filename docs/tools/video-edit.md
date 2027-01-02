# Edit video

[Open Edit video](https://imagine-art.github.io/OpenHiggsfield/#/video/edit) · [All tools](README.md)

Add a short MP4 under **Your clip**. The page offers two ways to work on it.

## Convert in the browser

Under **Local video export**, choose a conversion and select **Convert locally**. The result goes to Library. No model or key is required.

- **Smoother video** estimates intermediate frames for a 30, 48 or 60 fps export. Try a slow pan first and check moving edges for distortion.
- **SDR to HDR** maps Rec. 709 colour to BT.2020 with a 10-bit PQ transfer curve. Clipped highlights stay clipped. Use a browser that can encode 10-bit VP9 and a player that supports it.

To smooth out handheld movement, choose [Steady in browser](steady.md).

To share a short loop where video doesn’t play, [save it as a GIF](gif.md).

## Ask a model to change the scene

Select a connected model that accepts video and text instructions. Choose **Edit video** and describe a change, or choose **Extend** and describe what happens next. Review the settings and choose **Generate**. Each preset adds a request to the prompt, so results depend on the model.

**Remove background** requests a flat green backdrop. **Reframe** asks the model to fill new areas. To crop the existing picture in your browser, choose [Reframe in browser](reframe.md).
