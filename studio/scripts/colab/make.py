from google.colab import files
from IPython.display import display, Image, Video, Audio

if not globals().get("check_selected_task"):
    raise RuntimeError("Run steps 1 and 2 first.")
check_selected_task()
if gateway and worker.is_alive():
    raise RuntimeError("Stop the app connection first.")
if use_start_frame and "startFrame" not in render.task:
    raise ValueError("A start frame is available only for video. Turn it off or select a video task.")
print("Selected task:", render.task["name"])
picture = b""
if render.task["kind"] in ("upscale", "edit") or (render.task["kind"] == "video" and use_start_frame):
    print("Choose one PNG, JPEG or WebP up to 8 MB and 2 megapixels.")
    chosen = files.upload()
    if len(chosen) != 1:
        raise ValueError("Choose exactly one picture.")
    picture = next(iter(chosen.values()))
    if not picture:
        raise ValueError("That picture is empty. Choose a different file.")
try:
    render.start(prompt, picture)
    print("Working on", render.task["name"])
    result = render.poll()
    while result is None:
        time.sleep(2)
        result = render.poll()
    receipt = hashlib.sha256()
    with result.open("rb") as saved:
        for block in iter(lambda: saved.read(4 * 2**20), b""):
            receipt.update(block)
    print("Step 3 SHA-256:", receipt.hexdigest())
    if result.suffix == ".mp3":
        display(Audio(filename=str(result)))
    elif result.suffix == ".mp4":
        display(Video(str(result), embed=True))
    else:
        display(Image(filename=str(result)))
    files.download(str(result))
finally:
    render.cancel()
