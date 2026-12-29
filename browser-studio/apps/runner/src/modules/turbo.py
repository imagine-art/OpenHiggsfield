"""Isolated one-shot adapter for MoneyPrinterTurbo's video pipeline."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import uuid

root = Path(sys.argv[2])
source = root / "source"
sys.path.insert(0, str(source))
os.environ.update(MPT_HOME=str(Path.cwd()), HF_HUB_DISABLE_TELEMETRY="1",
                  DO_NOT_TRACK="1", LITELLM_LOCAL_MODEL_COST_MAP="True",
                  IMAGEIO_FFMPEG_EXE=shutil.which("ffmpeg") or "ffmpeg")


def stage(text):
    print("STAGE", text, flush=True)


def fail(text):
    print("ERROR", text, flush=True)
    raise SystemExit(1)


def install():
    stage("Installing narration, captions and video tools")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-r",
                           str(source / "requirements.txt"), "fonttools[woff]"])
    stage("Preparing the studio caption font")
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    web = Path(__file__).resolve().parents[4]
    inter = web / "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"
    font = instantiateVariableFont(TTFont(inter), {"wght": 700})
    font.flavor = None
    font.save(root / "Inter.ttf")
    from app.services import task  # require all pipeline dependencies during setup


def progress(record):
    # Upstream logs may contain keys, paths or script text. Forward fixed stage names only.
    step = record.record["message"].strip().split(":", 1)[0]
    labels = {
        "## generating video script": "Preparing the script",
        "## generating video terms": "Choosing search words",
        "## generating audio": "Preparing narration",
        "## generating subtitle": "Preparing captions",
        "## preprocess local materials": "Preparing your media",
        "## downloading videos from pexels": "Getting footage from Pexels",
        "## combining video": "Combining shots",
        "## generating video": "Rendering the video",
    }
    if step in labels:
        stage(labels[step])


def run(options):
    topic = options.get("topic", "").strip()
    script = options.get("script", "").strip()
    stock = options.get("stock") is True
    recording = options.get("voice") == "recording"
    if not 1 <= len(topic) <= 240 or len(script) > 5000:
        fail("Enter a topic and keep the script under 5000 characters.")
    if (stock or not recording or not script) and options.get("approved") is not True:
        fail("Review and approve the selected online services first.")
    if not script and (recording or not options.get("writingKey", "").startswith("sk-")):
        fail("Add your script or choose a narrator and enter your writing key.")
    if stock and not options.get("footageKey", "").strip():
        fail("Enter your Pexels key or add your own footage.")
    voice = options.get("voice")
    if voice not in ("recording", "en-US-JennyNeural-Female", "en-US-GuyNeural-Male", "en-GB-SoniaNeural-Female"):
        fail("Choose a narrator or add your own recording.")
    seconds = options.get("seconds")
    if seconds not in (3, 5, 8) or options.get("aspect") not in ("9:16", "1:1", "16:9"):
        fail("Choose a frame shape and shot duration.")

    stage("Opening the video tools")
    from app.config import config
    from app.models.schema import VideoParams, MaterialInfo
    from app.utils import utils
    from app.services import task
    from loguru import logger
    logger.remove()
    logger.add(progress)
    config.app.update(llm_provider="openai", openai_model_name="gpt-4o-mini",
                      openai_api_key=options.get("writingKey", "") if not script else "",
                      pexels_api_keys=[options["footageKey"].strip()] if stock else [],
                      subtitle_provider="edge", enable_redis=False)
    job = str(uuid.uuid4())
    folder = Path(utils.task_dir(job))
    audio = None
    if recording:
        audio = next((p for p in (Path("voice.wav"), Path("voice.mp3"), Path("voice.m4a")) if p.is_file()), None)
        if not audio:
            fail("Choose a WAV, MP3 or M4A narration.")
        audio = audio.replace(folder / audio.name).resolve()

    materials = []
    if not stock:
        for media in sorted(Path.cwd().glob("shot-*")):
            if media.suffix not in (".jpg", ".jpeg", ".png", ".mp4", ".mov") or not media.is_file():
                fail("Use JPG or PNG pictures and MP4 or MOV clips.")
            materials.append(MaterialInfo(provider="local", url=str(media)))
        if not 1 <= len(materials) <= 24:
            fail("Add up to 24 pictures or clips.")
    captions = not recording and options.get("captions") is True
    if captions:
        shutil.copyfile(root / "Inter.ttf", Path(utils.font_dir()) / "Inter.ttf")
    settings = VideoParams(
        video_subject=topic, video_script=script, video_language="en",
        video_terms=[topic] if stock and script else None,
        video_source="pexels" if stock else "local", video_materials=materials or None,
        video_clip_duration=seconds, video_concat_mode="sequential", video_aspect=options["aspect"],
        video_fit_mode="contain" if options.get("fit") == "contain" else "cover",
        custom_audio_file=str(audio) if recording else None, voice_name="" if recording else voice,
        subtitle_enabled=captions, font_name="Inter.ttf", bgm_type="", bgm_volume=0, n_threads=2)
    result = task.start(job, settings, stop_at="video")
    if not result or not result.get("videos"):
        fail("No video was produced. Check your footage, narration and any service keys before retrying.")
    video = Path(result["videos"][0]).resolve()
    if not video.is_relative_to(folder.resolve()) or not video.is_file():
        fail("The video could not be saved. Check space on this computer.")
    if captions and not result.get("subtitle_path"):
        fail("The narrator did not return captions. Try another voice or turn captions off.")
    video.replace("result.mp4")


try:
    if sys.argv[1] == "install":
        install()
    else:
        run(json.load(sys.stdin))
except Exception:
    if sys.argv[1] == "install":
        fail("Setup failed. Check internet access, studio dependencies and free space, then install again.")
    fail("Could not create the video. Check the media and any online service permissions before retrying.")
