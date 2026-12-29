"""Local-file adapter for the pinned AI YouTube Shorts Generator pipeline."""
from contextlib import redirect_stdout
import json
import os
from pathlib import Path
import subprocess
import sys

root = Path(sys.argv[2])
source = root / "source"
weights = root / "whisper-base"
os.environ.update(HF_HUB_DISABLE_TELEMETRY="1", DO_NOT_TRACK="1")


def stage(message):
    print("STAGE", message, flush=True, file=sys.__stdout__)


def fail(message):
    print("ERROR", message, flush=True, file=sys.__stdout__)
    raise SystemExit(1)


def install():
    stage("Installing transcription and framing tools")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", str(source / "requirements-local.txt")])
    stage("Downloading the multilingual speech recognizer")
    from huggingface_hub import snapshot_download
    snapshot_download("Systran/faster-whisper-base", revision="ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66",
                      local_dir=weights, allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.*"])
    sys.path.insert(0, str(source))
    import shorts_generator  # verify the public entry point before marking setup complete


class Progress:
    """Forward only fixed labels, never a transcript, a provider error or a clip title."""
    def write(self, line):
        if line.startswith("[pipeline/local] cropping "):
            stage("Framing the selected clips")
        elif line.startswith("[clip/local] "):
            stage("Rendering highlights")
        elif line.startswith("[highlights"):
            stage("Choosing highlights from the transcript")
        return len(line)

    def flush(self):
        pass


def run(settings):
    # Neither remote URLs nor paths supplied by the page can reach the downloader.
    video = next((Path("movie." + ext) for ext in ("mp4", "mov", "mkv", "webm") if Path("movie." + ext).is_file()), None)
    if not video:
        fail("Add an MP4, MOV, MKV or WebM recording with speech.")
    provider = settings.get("provider")
    if provider not in ("openai", "gemini") or settings.get("approved") is not True:
        fail("Approve sending the transcript to your chosen writing service first.")
    key = settings.get("key", "").strip()
    if not key.startswith("sk-" if provider == "openai" else "AIza") or len(key) < 16:
        fail("Check the key for the writing service you chose.")
    count = settings.get("count")
    aspect = settings.get("aspect")
    if count not in range(1, 6) or aspect not in ("9:16", "1:1", "16:9"):
        fail("Choose a clip count and frame shape.")
    language = settings.get("language") or None
    if language and language not in ("en", "fr", "de", "es", "it", "pt", "hi", "ur", "ar", "ja", "zh"):
        fail("Choose a language or use automatic detection.")

    out = Path.cwd() / "clips"
    os.environ.update(LOCAL_WHISPER_MODEL=str(weights), LOCAL_WHISPER_DEVICE="cpu",
                      HF_HUB_OFFLINE="1", LOCAL_OUTPUT_DIR=str(out), LLM_PROVIDER=provider)
    os.environ[provider.upper() + "_API_KEY"] = key
    sys.path.insert(0, str(source))
    from shorts_generator import generate_shorts
    stage("Transcribing speech locally and requesting highlights")
    with redirect_stdout(Progress()):
        data = generate_shorts(str(video.resolve()), num_clips=count, aspect_ratio=aspect,
                               mode="local", language=language)
    saved = 0
    for clip in data["shorts"][:count]:
        if not clip.get("clip_url"):
            continue
        path = Path(clip["clip_url"]).resolve()
        if path.parent == out and path.is_file() and path.stat().st_size:
            saved += 1
            path.replace("result.mp4" if saved == 1 else f"result-{saved}.mp4")
    if not saved:
        fail("No clips could be rendered. Choose a recording with clear speech and check the video format.")


try:
    if sys.argv[1] == "install":
        install()
    else:
        run(json.load(sys.stdin))
except Exception as error:
    if sys.argv[1] == "install":
        fail("Setup failed. Check your connection, Python packages and free space, then try installing again.")
    if "no segments" in str(error).lower():
        fail("No speech was detected. Choose a recording with clear speech or select the spoken language.")
    fail("Could not finish the clips. Check the recording, key and provider usage before retrying.")
