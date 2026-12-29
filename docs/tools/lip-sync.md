# Lip sync

[Open Lip sync](https://imagine-art.github.io/OpenHiggsfield/#/video/lip-sync) · [All tools](README.md)

Pair a portrait with recorded speech. Use **Check GPU setup** to check your [ComfyUI connection](../local-model.md#connect-comfyui-for-other-workflows) and the files and nodes for LTX 2.5 lip sync.

1. Under **Your character**, select **Add portrait**. Upload a clear, front-facing picture or choose one from Library.
2. Add a **Recording** and play it back. Choose the frame shape and a duration of 3, 5, 8 or 10 seconds. The recording must cover the whole shot.
3. Confirm that you have permission to animate this person with this recording. Choose **Animate portrait locally**.
4. Review the result under **Your clips**. Speech movements are approximate, so check a short take before making a longer one.

If the button is disabled, check the recording length and permission box. Changing the portrait or recording clears your confirmation.

## Use MuseTalk

In the [local studio](../local-model.md#install-a-python-tool), open **Audio → Lip sync** and choose **MuseTalk · Local NVIDIA graphics**. Start with a single clear face and a recording between 0.25 and 30 seconds. Review the model and dataset terms before installing. Confirm permission to animate the person with the chosen recording, then choose **Match lips locally**. For a smaller graphics card, leave **Frames processed together** at one.
