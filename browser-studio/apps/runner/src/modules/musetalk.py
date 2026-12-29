"""Local MuseTalk 1.5. See vendor/musetalk for the engine and checkpoint terms."""
import hashlib
import itertools
import json
import math
import os
from pathlib import Path
import runpy
import subprocess
import sys
from types import ModuleType
import wave

root = Path(sys.argv[2])
models = root / "models"
os.environ.update(HF_HOME=str(root / "hf"), HF_HUB_DISABLE_TELEMETRY="1")


def stage(message):
    print("STAGE", message, flush=True)


def fail(message):
    print("ERROR", message, flush=True)
    raise SystemExit(1)


def install():
    stage("Installing the graphics and speech tools")
    pip = [sys.executable, "-I", "-m", "pip", "install", "--no-cache-dir"]
    subprocess.check_call([*pip, "torch==2.6.0", "torchvision==0.21.0", "--index-url",
                           "https://download.pytorch.org/whl/cu124"])
    import torch
    if not torch.cuda.is_available() or torch.cuda.get_device_properties(0).total_memory < 4_000_000_000:
        fail("MuseTalk needs an NVIDIA graphics card with at least 4 GB of memory and a CUDA 12.4 compatible driver.")
    subprocess.check_call([*pip, "diffusers==0.30.2", "transformers==4.39.2", "huggingface_hub==0.30.2",
                           "accelerate==0.28.0", "librosa==0.11.0", "einops==0.8.1", "numpy==1.26.4",
                           "opencv-python-headless==4.9.0.80", "onnxruntime==1.20.1", "omegaconf==2.3.0"])
    # The ONNX backend only needs the headless OpenCV wheel, not two conflicting GUI builds.
    subprocess.check_call([*pip, "--no-deps", "rtmlib==0.0.16"])
    from huggingface_hub import snapshot_download

    def fetch(repo, revision, folder, checkpoint, digest, *extra):
        target = models / folder
        snapshot_download(repo, revision=revision, local_dir=target, allow_patterns=[checkpoint, *extra])
        file = target / checkpoint
        h = hashlib.sha256()
        with file.open("rb") as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b""):
                h.update(block)
        if h.hexdigest() != digest:
            file.unlink()
            fail("The downloaded model did not pass verification. Retry setup.")

    stage("Downloading the lip movement model")
    fetch("TMElyralab/MuseTalk", "b32b9e5e6dcb70f4c9206ca35d094a6e9eec5975", ".", "musetalkV15/unet.pth",
          "7ebf6c98c181e20838e4c0054e96e944ac60d5d692cc01db42839fe11b787007",
          "musetalkV15/musetalk.json", "LICENSE.txt", "NOTICE")
    stage("Downloading the picture and speech models")
    fetch("stabilityai/sd-vae-ft-mse", "31f26fdeee1355a5c34592e401dd41e45d25a493", "sd-vae",
          "diffusion_pytorch_model.safetensors", "a1d993488569e928462932c8c38a0760b874d166399b14414135bd9c42df5815",
          "config.json")
    fetch("openai/whisper-tiny", "169d4a4341b33bc18d8881c4b69c2e104e1cc0af", "whisper", "model.safetensors",
          "7ebd0e69e78190ffe1438491fa05cc1f5c1aa3a4c4db3bc1723adbb551ea2395",
          "config.json", "preprocessor_config.json")
    stage("Downloading the face tracking models")
    fetch("opencv/face_detection_yunet", "3cc26e7f1014a5ee5d74a42acee58bafc9d0a310", "yunet",
          "face_detection_yunet_2023mar.onnx", "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
          "LICENSE")
    fetch("yzd-v/DWPose", "1a7144101628d69ee7a3768d1ee3a094070dc388", "dwpose", "dw-ll_ucoco_384.onnx",
          "724f4ff2439ed61afb86fb8a1951ec39c6220682803b4a8bd4f598cd913b1843")


def infer(margin, batch):
    """Supply the two face interfaces in this worker only, leaving the upstream script intact."""
    import cv2
    import numpy as np
    from PIL import Image
    from rtmlib import RTMPose
    sys.path.insert(0, str(root / "source"))
    from musetalk.utils.blending import get_crop_box

    detector = cv2.FaceDetectorYN.create("models/yunet/face_detection_yunet_2023mar.onnx", "", (320, 320), 0.8)
    pose = RTMPose("models/dwpose/dw-ll_ucoco_384.onnx", model_input_size=(288, 384), backend="onnxruntime")
    jaws = []

    def read_imgs(paths):
        return [cv2.imread(p) for p in paths]

    def get_landmark_and_bbox(paths, shift):
        frames, boxes = read_imgs(paths), []
        for frame in frames:
            h, w = frame.shape[:2]
            scale = min(1.0, 360 / max(h, w))
            small = cv2.resize(frame, None, fx=scale, fy=scale)
            detector.setInputSize((small.shape[1], small.shape[0]))
            _, faces = detector.detect(small)
            if faces is None or len(faces) != 1:
                raise ValueError("single-face-required")
            points, _ = pose(frame)
            face = np.rint(points[0, 23:91]).astype(np.int32)
            left, right = int(face[:, 0].min()), int(face[:, 0].max())
            bottom = int(face[:, 1].max())
            top = max(0, 2 * (int(face[29, 1]) + shift) - bottom)
            if left < 0 or right > w or bottom > h or right - left < 32 or bottom - top < 32:
                raise ValueError("single-face-required")
            boxes.append((left, top, right, bottom))
            # The blending hook receives a square crop expanded by the upstream helper.
            crop, _ = get_crop_box((left, top, right, min(bottom + margin, h)), 1.5)
            jaws.append(face[:17] - np.array(crop[:2], dtype=np.int32))
        return boxes, frames

    class FaceParsing:
        def __init__(self, **kwargs):
            self.sequence = None

        def __call__(self, image, mode):
            # Follow the engine's forward/backward loop without a second landmark pass.
            if self.sequence is None:
                self.sequence = itertools.cycle(jaws + jaws[::-1])
            mask = np.zeros((image.height, image.width), dtype=np.uint8)
            cv2.fillConvexPoly(mask, cv2.convexHull(next(self.sequence)), 255)
            return Image.fromarray(mask)

    prep = ModuleType("musetalk.utils.preprocessing")
    prep.get_landmark_and_bbox = get_landmark_and_bbox
    prep.read_imgs = read_imgs
    prep.coord_placeholder = (0, 0, 0, 0)
    parsing = ModuleType("musetalk.utils.face_parsing")
    parsing.FaceParsing = FaceParsing
    sys.modules[prep.__name__] = prep
    sys.modules[parsing.__name__] = parsing
    sys.argv = ["scripts/inference.py", "--inference_config", "job.yaml", "--version", "v15",
                "--unet_config", "models/musetalkV15/musetalk.json", "--use_float16",
                "--extra_margin", str(margin), "--batch_size", str(batch), "--output_vid_name", "clip.mp4"]
    runpy.run_module("scripts.inference", run_name="__main__")


def render(options):
    if options.get("allowed") is not True or options.get("rights") is not True:
        fail("Review the MuseTalk terms and confirm permission to animate this speaker.")
    margin, batch = int(options["margin"]), int(options["batch"])
    if not 0 <= margin <= 30 or not 1 <= batch <= 8:
        fail("Choose a mouth margin of 0 to 30 pixels and a batch of 1 to 8 frames.")
    selection = options.get("selection") or {}
    start, duration = float(selection.get("start", 0)), float(selection.get("duration", 30))
    if not math.isfinite(start) or start < 0 or not 0.25 <= duration <= 30:
        fail("Choose a valid selection of up to 30 seconds.")
    ffmpeg = ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe"]
    stage("Preparing the speech track")
    subprocess.check_call([*ffmpeg, "-ss", str(start), "-i", "track.wav", "-t", str(duration if selection else 31),
                           "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "speech.wav"])
    with wave.open("speech.wav") as audio:
        seconds = audio.getnframes() / audio.getframerate()
    if not 0.25 <= seconds <= 30.02 or (selection and seconds + .02 < duration):
        fail("Choose a recording that covers the selection. Use between 0.25 and 30 seconds of speech.")

    stage("Preparing the picture")
    video = options.get("video") is True
    # A single video frame also takes the safe upstream cleanup path for a still portrait.
    subprocess.check_call([*ffmpeg, "-i", "clip.mp4" if video else "face.png", "-an", "-map", "0:v:0",
                           "-vf", "fps=25,scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                           "-frames:v", str(math.ceil(seconds * 25) if video else 1), "-c:v", "ffv1", "source.mkv"])
    Path("models").symlink_to(models, target_is_directory=True)
    Path("job.yaml").write_text(json.dumps({"speaker": {"video_path": "source.mkv", "audio_path": "speech.wav"}}))
    os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
    stage("Opening MuseTalk")
    args = [sys.executable, "-I", "-u", __file__, "infer", str(root), str(margin), str(batch)]
    stages = {
        "Extracting landmarks": "Following the face",
        "Starting inference": "Matching lip movement to the recording",
        "Padding generated images": "Blending the mouth into each frame",
        "Video generation command": "Encoding the video",
        "Audio combination command": "Adding the recording",
    }
    output = Path("results/v15/clip.mp4")
    problem = None
    with subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace") as child:
        for line in child.stdout:
            for prefix, message in stages.items():
                if line.startswith(prefix):
                    stage(message)
            if "single-face-required" in line:
                problem = "Use a clear, front-facing picture or clip with one visible face throughout."
            elif "out of memory" in line.lower():
                problem = "Close other graphics apps and process one frame at a time in Advanced."
            elif "Error occurred during processing" in line and not problem:
                problem = "Try a clearer face and a shorter recording."
        if child.wait() or problem or not output.is_file():
            fail(problem or "MuseTalk stopped. Check graphics drivers and free disk space, then try a shorter recording.")
    probe = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration",
                                     "-of", "json", str(output)])
    streams = {s["codec_type"]: float(s.get("duration", "0")) for s in json.loads(probe)["streams"]}
    if any(abs(streams.get(kind, 0) - seconds) > .12 for kind in ("video", "audio")):
        fail("The video or recording ended early. Try a shorter clip with one visible speaker.")
    output.replace("result.mp4")


if __name__ == "__main__":
    if sys.argv[1] == "infer":
        infer(int(sys.argv[3]), int(sys.argv[4]))
    else:
        try:
            if sys.argv[1] == "install":
                install()
            else:
                render(json.load(sys.stdin))
        except Exception:
            if sys.argv[1] == "install":
                fail("Could not install MuseTalk. Check your connection, graphics driver and available space, then retry.")
            fail("Could not open this picture or recording. Use a standard portrait or MP4 clip and a WAV or MP3 track.")
