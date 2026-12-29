# Recreate

[Open Recreate](https://imagine-art.github.io/OpenHiggsfield/#/ai/video/recreate) · [All tools](README.md)

Use a reference picture to replace a person in a clip. Choose footage and a portrait you have permission to use.

1. Choose a model that accepts both a video and a picture. The local **Character swap** workflow uses Wan SCAIL-2 through [ComfyUI](../local-model.md#connect-comfyui-for-other-workflows) and processes the first 81 frames. Trim the source in [Editing Room](editing-room.md) first if the action starts later.
2. Add the motion reference to **Clip to copy** and a clear picture to **Your character**.
3. Add any appearance details you want to preserve. The prompt already asks the model to keep the timing, camera, motion and setting.
4. Choose **Generate**. In **Your videos**, check the face and clothing through turns and rapid movement.

For a portrait speaking to a recording, use [Lip sync](lip-sync.md). That workflow takes its timing from audio.
