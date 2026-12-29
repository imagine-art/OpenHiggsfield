import base64
import copy
import http.client
import io
import json
import re
import secrets
import time
from pathlib import Path


def comfy(path, body=None):
    conn = http.client.HTTPConnection("127.0.0.1", 8188, timeout=10)
    try:
        conn.request("GET" if body is None else "POST", path,
                     None if body is None else json.dumps(body), {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("ComfyUI refused the request. Check the runtime log.")
        data = response.read(2 ** 20)
        return json.loads(data) if data else {}
    finally:
        conn.close()


def save_picture(data, target):
    from PIL import Image, UnidentifiedImageError
    try:
        picture = Image.open(io.BytesIO(data), formats=["PNG", "JPEG", "WEBP"])
    except (UnidentifiedImageError, Image.DecompressionBombError) as error:
        raise ValueError("Use a small PNG, JPEG or WebP.") from error
    with picture as image:
        if image.width * image.height > 2_000_000 or max(image.size) > 2048 or getattr(image, "is_animated", False):
            raise ValueError("Choose a still picture up to 2 megapixels and 2048 pixels per side.")
        image.convert("RGB").save(target)


class Render:
    def __init__(self, root, task):
        self.root = root
        self.task = task
        self.job = None

    def start(self, prompt, picture=b""):
        if self.job or not isinstance(prompt, str) or len(prompt) > 2000 or len(picture) > 8 * 2**20:
            raise ValueError("Check the prompt and picture size.")
        kind = self.task["kind"]
        if (kind in ("upscale", "edit") and not picture) or (kind in ("image", "audio") and picture):
            raise ValueError("Check the picture for this task.")
        if kind != "upscale" and not prompt.strip():
            raise ValueError("Write a prompt.")
        # Only the notebook can choose a graph, model, settings and filenames.
        graph = copy.deepcopy(self.task["startFrame" if kind == "video" and picture else "graph"])
        self.prefix = secrets.token_hex(16)
        if picture:
            save_picture(picture, self.root / "input" / (self.prefix + ".png"))
        for node in graph.values():
            args = node["inputs"]
            name = node["class_type"]
            if name == "LoadImage":
                args["image"] = self.prefix + ".png"
            elif name == "CLIPTextEncode" and "Negative" not in node["_meta"]["title"]:
                args["text"] = prompt
            elif name == "CLIPTextEncodeFlux":
                args.update(clip_l=prompt, t5xxl=prompt)
            elif name == "KSampler":
                args["seed"] = secrets.randbits(48)
            elif name == "TextEncodeAceStepAudio1.5":
                args.update(tags=prompt, seed=secrets.randbits(48))
            elif name == "Wan22ImageToVideoLatent":
                args.update(width=832, height=480, length=73)
            elif name in ("SaveImage", "SaveVideo", "SaveAudioAdvanced"):
                args["filename_prefix"] = self.prefix
        self.job = comfy("/prompt", {"prompt": graph})["prompt_id"]
        self.started = time.monotonic()

    def poll(self):
        if not self.job:
            raise ValueError("No active run.")
        if time.monotonic() - self.started > 1500:
            self.cancel()
            raise RuntimeError("Run timed out.")
        entry = comfy("/history/" + self.job).get(self.job)
        if not entry:
            return None
        self.job = None
        if entry["status"]["status_str"] != "success":
            raise RuntimeError("Run failed. Check the runtime log and GPU memory.")
        ext = {"video": "mp4", "audio": "mp3"}.get(self.task["kind"], "png")
        for path in (self.root / "output").glob(self.prefix + "_*." + ext):
            if not path.is_symlink() and 0 < path.stat().st_size <= 64 * 2**20:
                return path
        raise RuntimeError("Missing result or file over 64 MB.")

    def cancel(self):
        if self.job:
            job, self.job = self.job, None
            comfy("/queue", {"delete": [job]})
            comfy("/interrupt", {"prompt_id": job})
