"""Run masis-dub's complete local pipeline with Qwen3 voices. See vendor/masis-dub."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.request

root = Path(sys.argv[2])
models = root / "models"
separator = "vocals_mel_band_roformer.ckpt"
os.environ.update(MASIS_DUB_HOME=str(root), HF_HOME=str(models / "hf"), HF_HUB_DISABLE_TELEMETRY="1",
                  MASIS_DUB_QWEN3_MODEL=str(models / "qwen3"), MASIS_DUB_INST_MODEL=separator,
                  MASIS_DUB_VOC_MODEL=separator, PYTORCH_ENABLE_MPS_FALLBACK="1")


def stage(text):
    print("STAGE", text, flush=True)


def fail(text):
    print("ERROR", text, flush=True)
    raise SystemExit(1)


def install():
    stage("Installing the dubbing tools and Qwen3 voice support")
    subprocess.check_call([sys.executable, "-m", "pip", "install", str(root / "source") + "[qwen3]",
                           "audio-separator[cpu]==0.49.2", "qwen-tts==0.1.1"])
    from huggingface_hub import snapshot_download
    stage("Downloading the speech recognizer")
    snapshot_download("Systran/faster-whisper-large-v3", revision="edaa852ec7e145841d8ffdb056a99866b5f0a478",
                      local_dir=models / "recognizer")
    stage("Downloading the speaker detector")
    snapshot_download("speechbrain/spkrec-ecapa-voxceleb", revision="0f99f2d0ebe89ac095bcc5903c4dd8f72b367286",
                      local_dir=models / "ecapa", ignore_patterns=["*.wav", "*.flac"])
    stage("Downloading the voice model")
    snapshot_download("Qwen/Qwen3-TTS-12Hz-1.7B-Base", revision="fd4b254389122332181a7c3db7f27e918eec64e3",
                      local_dir=models / "qwen3")
    stage("Downloading the dialogue and background separator")
    from audio_separator.separator import Separator
    folder = models / "separation"
    Separator(model_file_dir=str(folder)).download_model_and_data(separator)
    with (folder / separator).open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != "87201f4d31afb5bc79993230fc49446918425574db48c01c405e44f365c7559e":
            (folder / separator).unlink()
            fail("The separation model failed verification. Retry setup to download it again.")


def dub(options):
    if options.get("allowed") is not True:
        fail("Confirm that you have permission to translate the clip and copy each voice.")
    language = options["language"]
    if language not in ("en", "zh", "ja", "ko", "de", "fr", "ru", "pt", "es", "it"):
        fail("Choose one of the ten Qwen3 languages.")
    args = [sys.executable, "-u", "-m", "masis_dub.cli", "clip.mp4", "--lang", language, "--out", "result.mp4",
            "--voice-model", "qwen3", "--diarizer", "ecapa", "--whisper-model", str(models / "recognizer")]
    if options.get("quick") is True:
        args.append("--quick")
    if options.get("cpu") is True:
        args.append("--cpu")
    if options.get("speakers"):
        count = int(options["speakers"])
        if not 1 <= count <= 10:
            fail("Choose a speaker count from one to ten or use automatic detection.")
        args += ["--speakers", str(count)]
    if options.get("style") == "simple":
        args += ["--style", "Use short sentences and everyday words."]
    elif options.get("style") == "formal":
        args += ["--style", "Use formal language. Avoid slang."]

    env = {key: value for key, value in os.environ.items() if not key.startswith(("OPENAI_", "ANTHROPIC_"))}
    env["HF_HUB_OFFLINE"] = "1"
    paid = options.get("translator") == "openai"
    if paid:
        key = options.get("key", "").strip()
        if not key or options.get("charge") is not True:
            fail("Enter an OpenAI key and approve sending the transcript for paid translation.")
        env["OPENAI_API_KEY"] = key
        env["OPENAI_BASE_URL"] = "https://api.openai.com/v1"
        args += ["--translator", "openai"]
    else:
        port = 1234 if options.get("translator") == "lmstudio" else 11434
        url = f"http://127.0.0.1:{port}/v1"
        stage("Checking the translation model on this computer")
        try:
            with urllib.request.urlopen(url + "/models", timeout=5) as response:
                available = [model["id"] for model in json.load(response)["data"] if "embed" not in model["id"].lower()]
            if not available:
                raise ValueError
        except Exception:
            fail("Start Ollama or LM Studio with a chat model loaded, then try again.")
        args += ["--translator", "local", "--local-url", url, "--local-model", available[0]]

    stage("Opening the video and its soundtrack")
    # Forward known milestones only. Transcripts, credentials and file paths stay out of job status.
    messages = {
        "separating voices": "Separating the speakers from the background",
        "transcribing with whisper": "Transcribing the dialogue",
        "words in": "Finding the speakers",
        "lines, speakers": "Translating the dialogue",
        "translation saved": "Recording the translated lines in the original voices",
        "writing the video": "Saving the translated video and original audio track",
    }
    problem = "Check that your clip contains clear speech and there is enough free memory."
    with subprocess.Popen(args, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          text=True, errors="replace") as process:
        for line in process.stdout:
            for keyword, note in messages.items():
                if keyword in line:
                    stage(note)
                    break
            if "no speech found" in line or "no usable dialogue" in line or "no audio track" in line:
                problem = "Choose a video with an audible speaker and try again."
            elif "out of memory" in line.lower():
                problem = "Close other apps or select CPU only in Advanced and try a shorter video."
            elif any(s in line for s in ("AuthenticationError", "RateLimitError", "returned no JSON", "APIConnectionError")):
                problem = "Check your translation model and connection."
        if process.wait() or not Path("result.mp4").is_file():
            fail("Dubbing stopped. " + problem + (" Check OpenAI usage before retrying." if paid else ""))


try:
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        fail("Install FFmpeg and FFprobe on this computer, then retry.")
    if sys.argv[1] == "install":
        install()
    else:
        dub(json.load(sys.stdin))
except Exception:
    if sys.argv[1] == "install":
        fail("Dubbing setup stopped. Check your connection, available space and Python environment, then retry.")
    fail("Could not dub this file. Try a shorter video with audible speech.")
