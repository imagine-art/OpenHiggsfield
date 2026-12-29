from google.colab import output

if not globals().get("check_selected_task"):
    raise RuntimeError("Run steps 1 and 2 first.")
check_selected_task()
project = {"Matching studio": None, "Canvas": "canvas", "Cinema": "cinema"}.get(open_in, "unsupported")
if project and (project, render.task["kind"]) not in (("canvas", "image"), ("cinema", "video")):
    raise ValueError("Canvas takes an image task. Cinema takes a video task. Choose Matching studio for other tasks.")
if not re.fullmatch(LOCAL, studio):
    raise ValueError("Enter the local address shown in Settings, without a trailing slash.")
if gateway and worker.is_alive():
    gateway.done.set()
    worker.join(30)
    if worker.is_alive():
        raise RuntimeError("Still stopping. Try again in a moment.")
if render.job or process.poll() is not None:
    raise RuntimeError("Check the runtime or finish the current run first.")
if input("Paid Colab with units left? Check your balance now. Type PAID to connect. ") != "PAID":
    raise ValueError("Use the notebook alone on the free plan or without units.")

origin = output.eval_js("google.colab.kernel.proxyPort(8787)").rstrip("/")
gateway = Gateway(render, device["name"], origin, studio, bridge, project=project)
worker = threading.Thread(target=gateway.serve, daemon=True)
worker.start()

# Ephemeral DOM only. Never print the code or embed it in saved cell output.
output.eval_js("""(code => {
  const button = document.createElement('button');
  button.textContent = 'Copy pairing code';
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code);
      button.textContent = 'Copied';
    } catch {
      const field = document.createElement('input');
      field.value = code;
      field.readOnly = true;
      button.after(field);
      field.select();
      button.textContent = 'Copy the selected code';
      setTimeout(() => field.remove(), 120000);
    }
  };
  document.body.appendChild(button);
  setTimeout(() => button.remove(), 120000);
})(""" + json.dumps(gateway.code()) + ")")
output.serve_kernel_port_as_iframe(8787, height=68, cache_in_notebook=False)
