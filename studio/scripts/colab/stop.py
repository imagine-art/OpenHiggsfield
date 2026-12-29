import subprocess

if globals().get("gateway"):
    gateway.done.set()
    worker.join(30)
if globals().get("process") and process.poll() is None:
    process.terminate()
    try:
        process.wait(timeout=30)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=10)
if globals().get("gateway") and worker.is_alive():
    raise RuntimeError("The connection is still closing. Disconnect and delete the runtime in Colab.")
gpu = None
print("Stopped. Disconnect and delete the runtime to release the GPU.")
