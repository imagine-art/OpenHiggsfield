# MuseTalk 1.5

[TMElyralab/MuseTalk](https://github.com/TMElyralab/MuseTalk/tree/69963839c0cdb66f63a6530c98a329dc3015138b) at 69963839c0cdb66f63a6530c98a329dc3015138b (MIT). See LICENSE and NOTICE.

On first setup, the runner uses Git to download the unchanged offline inference script, audio processor, VAE, UNet, utilities, blending code and upstream requirements from the pinned commit. The local runner installs only the inference dependencies. Training, realtime serving, the demo, the bundled Whisper fork, sample media and weight download scripts are omitted. No checkpoints ship in the repository.

The adapter provides the face preprocessing and mask interfaces when it runs the script. It uses OpenCV YuNet for single-face detection and the official DWPose ONNX model through [RTMLib](https://github.com/Tau-J/rtmlib) (Apache-2.0) for landmarks. The jaw outline supplies the blending mask. This avoids S3FD and the separate face parsing and ResNet checkpoints whose permissions could not be established for this distribution. The upstream script handles speech features, lip generation, blending, frame repetition and encoding.

Setup downloads the following specific weights after the user reviews the terms. The adapter verifies each checkpoint before use.

- [MuseTalk 1.5 UNet](https://huggingface.co/TMElyralab/MuseTalk/tree/b32b9e5e6dcb70f4c9206ca35d094a6e9eec5975/musetalkV15) (MIT). The [upstream FAQ](https://github.com/TMElyralab/MuseTalk/tree/69963839c0cdb66f63a6530c98a329dc3015138b#commercial-use-faq) asks users to confirm commercial permissions with the [HDTF maintainers](https://github.com/MRzzm/HDTF).
- [Stability AI SD VAE FT MSE](https://huggingface.co/stabilityai/sd-vae-ft-mse/tree/31f26fdeee1355a5c34592e401dd41e45d25a493) (MIT).
- [Whisper Tiny](https://huggingface.co/openai/whisper-tiny/tree/169d4a4341b33bc18d8881c4b69c2e104e1cc0af) (Apache-2.0 for this Transformers release).
- [DWPose DW-LL 384](https://huggingface.co/yzd-v/DWPose/tree/1a7144101628d69ee7a3768d1ee3a094070dc388) (Apache-2.0).
- [OpenCV YuNet 2023 March](https://huggingface.co/opencv/face_detection_yunet/blob/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/LICENSE) (MIT).
