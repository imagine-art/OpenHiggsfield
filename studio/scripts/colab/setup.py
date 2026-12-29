import os
import socket
import subprocess
import sys
import tempfile
from importlib.metadata import version

if not globals().get("gpu") or task["name"] != model:
    raise RuntimeError("Run step 1 with a GPU first.")
if globals().get("process") and process.poll() is None:
    raise RuntimeError("Run Stop before you start again.")

# Never attach to a different runtime's ComfyUI.
with socket.socket() as probe:
    if probe.connect_ex(("127.0.0.1", 8188)) == 0:
        raise RuntimeError("Port 8188 is busy. Choose a fresh runtime.")
root = Path(tempfile.mkdtemp(dir="/content"))
if shutil.disk_usage(root).free < total + 6 * 10**9:
    raise RuntimeError("Free more disk space or choose a smaller task.")

# Run no third-party setup or model code while Drive is mounted.
if cache_on_drive:
    from google.colab import drive
    drive.mount("/content/drive")
    try:
        cache = Path("/content/drive/MyDrive/OpenHiggsfield-weights")
        cache.mkdir(exist_ok=True)
        weights(root, task["files"], cache)
    finally:
        drive.flush_and_unmount()
else:
    weights(root, task["files"], None)

print("Installing ComfyUI")
app = root / "ComfyUI"
subprocess.run(["git", "init", "-q", str(app)], check=True)
subprocess.run(["git", "fetch", "-q", "--depth=1", "https://github.com/Comfy-Org/ComfyUI.git", revision], cwd=app, check=True)
subprocess.run(["git", "checkout", "-q", "--detach", revision], cwd=app, check=True)

# Keep Colab's CUDA build of PyTorch and install into a separate environment.
subprocess.run([sys.executable, "-m", "venv", "--without-pip", "--system-site-packages", str(root / "env")], check=True)
python = str(root / "env/bin/python")
constraints = root / "constraints.txt"
constraints.write_text(pins + "".join(f"{p}=={version(p)}\n" for p in ("torch", "torchvision")))
subprocess.run([python, "-m", "pip", "install", "-q", "-c", str(constraints), "-r", "requirements.txt"], cwd=app, check=True)

log = root / "runtime.log"
with log.open("w") as stream:
    process = subprocess.Popen([python, "main.py", "--listen", "127.0.0.1", "--port", "8188",
                                "--base-directory", str(root), "--disable-all-custom-nodes",
                                "--offline", "--disable-auto-launch", "--disable-metadata"],
                               cwd=app, stdout=stream, stderr=stream,
                               env=dict(os.environ, HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1"))
for _ in range(180):
    if process.poll() is not None:
        raise RuntimeError(f"ComfyUI stopped. See {log}")
    try:
        device = comfy("/system_stats")["devices"][0]
        if device["type"] != "cuda":
            process.terminate()
            raise RuntimeError("No CUDA device. Choose a GPU runtime.")
        break
    except (OSError, http.client.HTTPException):
        time.sleep(1)
else:
    process.terminate()
    raise RuntimeError(f"ComfyUI did not start. See {log}")
render = Render(root, task)
gateway = None
print("Ready:", task["name"], device["name"], "· Log:", log)


def check_selected_task():
    if process.poll() is not None:
        raise RuntimeError("The GPU engine stopped. Start again from step 1.")
    if not gpu or model != render.task["name"] or task != render.task:
        raise RuntimeError("The selected task changed. Run step 5 and start again from step 1 on a fresh runtime.")
