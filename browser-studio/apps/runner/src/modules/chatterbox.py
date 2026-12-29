"""Adapter for the multilingual Chatterbox entry point. See vendor/chatterbox."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tomllib

root = Path(sys.argv[2])
weights = root / "weights"
os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"


def stage(message):
    print("STAGE", message, flush=True)


def fail(message):
    print("ERROR", message, flush=True)
    raise SystemExit(1)


def install():
    stage("Installing speech tools")
    source = root / "source"
    # Keep the upstream dependency markers, replacing only the floating Git ref.
    deps = tomllib.loads((source / "pyproject.toml").read_text())["project"]["dependencies"]
    requirements = [d.replace("Perth.git@master", "Perth.git@ff1c8ac55a976971245cdd53c18d6131ca00d993")
                    for d in deps if not d.startswith("gradio")]
    pip = [sys.executable, "-m", "pip", "install"]
    subprocess.check_call([*pip, *requirements])
    subprocess.check_call([*pip, "--no-deps", str(source)])

    stage("Downloading the multilingual voice and built-in speaker")
    from huggingface_hub import snapshot_download
    snapshot_download(
        "ResembleAI/chatterbox", revision="5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18",
        local_dir=weights, allow_patterns=["ve.pt", "t3_mtl23ls_v2.safetensors", "s3gen.pt",
                                          "grapheme_mtl_merged_expanded_v1.json", "conds.pt", "Cangjie5_TC.json"],
    )


def speak(options):
    text = options["text"].strip()
    if not 1 <= len(text) <= 300:
        fail("Enter a script of 1 to 300 characters.")
    clone = options.get("clone") is True
    if clone and (options.get("allowed") is not True or not Path("voice.wav").is_file()):
        fail("Choose a recording and confirm you have permission to clone the speaker.")
    if not clone and Path("voice.wav").exists():
        fail("Choose whether to copy this voice or remove the sample first.")

    os.environ["HF_HUB_OFFLINE"] = "1"
    stage("Opening the speech model")
    import torch
    import soundfile
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS, SUPPORTED_LANGUAGES

    if options["language"] not in SUPPORTED_LANGUAGES:
        fail("Select a supported script language.")
    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    if options.get("cpu") is True:
        device = "cpu"
    model = ChatterboxMultilingualTTS.from_local(weights, device)
    if options.get("seed"):
        torch.manual_seed(int(options["seed"]))
    stage("Reading your script")
    track = model.generate(
        text, language_id=options["language"], audio_prompt_path="voice.wav" if clone else None,
        exaggeration=float(options["expression"]), cfg_weight=float(options["guidance"]),
        temperature=float(options["temperature"]),
    )
    stage("Saving the recording")
    soundfile.write("result.wav", track.squeeze(0).detach().cpu().numpy(), model.sr, subtype="PCM_16")


try:
    if sys.argv[1] == "install":
        install()
    else:
        speak(json.load(sys.stdin))
except Exception as exc:
    if sys.argv[1] == "install":
        fail("Could not install Chatterbox. Check the connection, Git and available space, then retry setup.")
    if "out of memory" in str(exc).lower():
        fail("Chatterbox ran out of memory. Close other apps or select CPU only in Advanced.")
    fail("Could not make speech. Check the sample, try a shorter script or select CPU only in Advanced.")
