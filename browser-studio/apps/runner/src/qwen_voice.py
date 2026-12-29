"""Adapter for QwenLM/Qwen3-TTS (Apache-2.0, see licenses/qwen-tts.txt).
Uses only an operator-supplied local checkpoint. Run by voice-tools.ts.
"""
import json
import os
from pathlib import Path

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

request = json.loads(Path("line.json").read_text(encoding="utf-8"))
clone = request["kind"] == "clone"
checkpoint = os.environ["STUDIO_VOICE_BASE" if clone else "STUDIO_VOICE_DESIGN"]
model = Qwen3TTSModel.from_pretrained(
    checkpoint, device_map="cpu", dtype=torch.float32, attn_implementation="eager",
    local_files_only=True,
)
settings = dict(text=request["text"], language=request["language"], max_new_tokens=2048)
if clone:
    sample, rate = sf.read("speech.wav", dtype="float32")
    words = request["reference"].strip()
    speech, rate = model.generate_voice_clone(
        **settings, ref_audio=(sample, rate), ref_text=words or None,
        x_vector_only_mode=not words,
    )
else:
    speech, rate = model.generate_voice_design(**settings, instruct=request["description"])
sf.write("take.wav", speech[0], rate, subtype="PCM_16")
