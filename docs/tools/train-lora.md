# Train a LoRA

[Open Image](https://imagine-art.github.io/OpenHiggsfield/#/ai/image) · [All tools](README.md)

Train an identity from photographs of one person. Get permission to send the images, train the identity and create new pictures. Training uses the service you select.

1. In **Image**, open the full editor and choose **Train a LoRA**. Under **Train with**, choose [ComfyUI](../local-model.md) or [fal](../provider.md#choose-from-a-providers-models). The fal option uses Z-Image Turbo and charges for training and new portraits.
2. For ComfyUI, choose **Check training support** and select an installed SD 1.5 or SDXL checkpoint and the matching model family. Training can require substantial GPU memory.
3. Choose 10 to 30 clear portraits from different angles as PNG, JPEG or WebP files. Check the centre crops. Enter a **Short name** and a description with a distinctive name for the person.
4. Review the training steps under **Advanced**, confirm permission and choose **Train on … pictures**. If you leave, reopen the saved job in this browser and choose **Check training job**.
5. For ComfyUI, copy the saved file from `output/loras/` to `models/loras/` on the server without renaming it. For fal, save the model file before its link expires.
6. Describe a scene, adjust **Identity strength** and choose **Make a portrait**. Download the finished picture.

If the local support check fails, check the server connection and whether ComfyUI has the `TrainLoraNode`, `SaveLoRA` and `CheckpointLoaderSimple` nodes.
