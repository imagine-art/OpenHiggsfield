/** Run with node scripts/build-colab.mjs after changing a workflow, pin or notebook source. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const source = (name) => read(`colab/${name}`);
const workflow = (name) => JSON.parse(read(`../workflows/comfyui/${name}.json`));
const revision = "5841c187a76ffdb565c14d9565aacbdb9a54b056";
const models = [
  ["SDXL Base 1.0", "sdxl-t2i", "image", "Open RAIL++-M (use restrictions)", "stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md"],
  ["Real-ESRGAN x4+", "upscale-image-esrgan", "upscale", "BSD-3-Clause", "Comfy-Org/Real-ESRGAN"],
  ["Wan 2.2 TI2V 5B", "wan22-ti2v-5b", "video", "Apache-2.0", "Wan-AI/Wan2.2-TI2V-5B"],
  ["Z-Image Turbo", "z-image-turbo-t2i", "image", "Apache-2.0", "Tongyi-MAI/Z-Image-Turbo"],
  ["Z-Image Turbo Restyle", "z-image-turbo-i2i", "edit", "Apache-2.0", "Tongyi-MAI/Z-Image-Turbo"],
  ["FLUX.1 schnell", "flux1-schnell-t2i", "image", "Apache-2.0", "black-forest-labs/FLUX.1-schnell"],
  ["ACE-Step 1.5 Turbo", "music-ace-step-15", "audio", "MIT", "ACE-Step/Ace-Step1.5"],
];

export function manifest() {
  const index = workflow("requirements");
  const pins = workflow("model-pins");
  assert(revision.startsWith(index.comfyui.testedCommit));
  const tasks = {};
  for (const [name, id, kind, licence, link] of models) {
    const req = index.workflows[id];
    assert.deepEqual(req.packs, {});
    assert.deepEqual(req.firstRun, []);
    const files = {};
    for (const key of req.files) {
      const file = index.files[key];
      const pin = pins[file.url];
      assert(!file.gated && /^[\w.-]+\/[\w.-]+\.safetensors$/.test(key));
      assert(/^[0-9a-f]{40}$/.test(pin.revision) && /^[0-9a-f]{64}$/.test(pin.sha256));
      assert.equal(file.sizeBytes, pin.sizeBytes);
      assert.equal(file.pinnedUrl, file.url.replace("/resolve/main/", `/resolve/${pin.revision}/`));
      assert(file.pinnedUrl.startsWith("https://huggingface.co/") && file.pinnedUrl.includes(`/resolve/${pin.revision}/`));
      files[key] = { url: file.pinnedUrl, sizeBytes: pin.sizeBytes, sha256: pin.sha256 };
    }
    tasks[name] = { name, kind, licence, link: "https://huggingface.co/" + link, vram: req.vramGb, files, graph: workflow(id) };
    if (kind === "audio") {
      const graph = tasks[name].graph;
      assert.equal(graph["106"].inputs.format, "mp3");
      assert.equal(graph["94"].class_type, "TextEncodeAceStepAudio1.5");
      assert.equal(graph["98"].class_type, "EmptyAceStep1.5LatentAudio");
      Object.assign(graph["94"].inputs, { tags: "", lyrics: "[Instrumental]", duration: 30 });
      graph["98"].inputs.seconds = 30;
    }
    if (kind === "video") {
      const frame = index.workflows[id + "-i2v"];
      assert.deepEqual(frame.files, req.files);
      assert.deepEqual(frame.packs, {});
      tasks[name].startFrame = workflow(id + "-i2v");
    }
  }
  return tasks;
}

const lines = (text) => text.trim().split(/(?<=\n)/);
const code = (title, body) => ({
  cell_type: "code", execution_count: null, metadata: { cellView: "form" }, outputs: [],
  source: lines(`# @title ${title}\n${body}`),
});

export function notebook() {
  const tasks = manifest();
  const first = "Z-Image Turbo";
  assert.equal(tasks[first].licence, "Apache-2.0");
  const choices = [first, ...Object.keys(tasks).filter(name => name !== first)];
  const cells = [
    { cell_type: "markdown", metadata: {}, source: lines(`# OpenHiggsfield on Google Colab
Choose **Runtime → Change runtime type → GPU**. Use a fresh runtime. Run steps 1 and 2, then **either** 3 or 4. Run 5 to stop.

**Free or no units left?** Use step 3 only. Step 4 is experimental, for your own paid Colab with a positive balance. Stop as soon as your units run out. No sharing, deepfakes or unattended use. [Colab rules](https://research.google.com/colaboratory/faq.html#disallowed-activities)

Weights stay on this runtime unless you opt into Drive. Mounting Drive gives notebook code access to your other files. Only use a private folder. Check model and auxiliary licences before use.

Workflows from Fuobe (MIT), by workingprototype and the Fuobe contributors. [ComfyUI](https://github.com/Comfy-Org/ComfyUI) runs separately.`) },
    code("1. Choose a task and check the GPU", `model = ${JSON.stringify(first)} # @param ${JSON.stringify(choices)}
import json, shutil, subprocess
tasks = json.loads(${JSON.stringify(JSON.stringify(tasks))})
task = tasks[model]
total = sum(pin["sizeBytes"] for pin in task["files"].values())
print(model, task["kind"], "·", round(total / 1e9, 3), "GB of weights · about", task["vram"], "GB GPU memory")
print("Main licence:", task["licence"], task["link"])
if task["kind"] == "edit":
    print("Restyle uses one photo and a description of the final look. It changes the whole image.")
if task["kind"] == "audio":
    print("Write a style, mood and instruments for a new 30-second instrumental. No covers, voice cloning or lyrics.")
gpu = None
print("Free disk:", round(shutil.disk_usage("/content").free / 1e9, 1), "GB")
with open("/proc/meminfo") as memory:
    print("Available RAM:", round(next(int(line.split()[1]) for line in memory if line.startswith("MemAvailable:")) / 2**20, 1), "GiB")
try:
    row = subprocess.check_output(["nvidia-smi", "--query-gpu=name,memory.free,memory.total", "--format=csv,noheader,nounits"], text=True).strip()
    device_name, free_mb, total_mb = row.splitlines()[0].rsplit(",", 2)
    memory_gb = round(int(total_mb) / 1024, 1)
    free_gb = round(int(free_mb) / 1024, 1)
except (OSError, subprocess.CalledProcessError, ValueError, IndexError):
    raise RuntimeError("Choose a GPU runtime and run this step again.") from None
print("GPU:", device_name, "·", free_gb, "GiB free of", memory_gb, "GiB")
if memory_gb < task["vram"]:
    raise RuntimeError("This task needs more GPU memory. Select a smaller task or a larger GPU, then repeat step 1.")
gpu = device_name
print("Memory needs are estimates. Try L4 or A100 for Wan or Z-Image and A100 for FLUX.")`),
    code("2. Download, verify and start ComfyUI", `cache_on_drive = False # @param {type:"boolean"}
revision = "${revision}"
pins = ${JSON.stringify(source("constraints.txt"))}
${source("weights.py")}
${source("render.py")}
${source("gateway.py")}
${source("setup.py")}`),
    code("3. Notebook only · Make and download a picture, clip or instrumental", `prompt = "Rain falls on a quiet garden at sunrise" # @param {type:"string"}
use_start_frame = False # @param {type:"boolean"}
${source("make.py")}`),
    code("4. Paid units only · Copy the code and open your studio within 2 minutes", `studio = "http://localhost:3000" # @param {type:"string"}
bridge = ${JSON.stringify(source("bridge.html"))}
open_in = "Matching studio" # @param ["Matching studio", "Canvas", "Cinema"]
${source("pair.py")}`),
    code("5. Stop, then disconnect and delete the runtime in Colab", source("stop.py")),
    { cell_type: "markdown", metadata: {}, source: lines(`<details><summary>Fuobe licence</summary>\n\n${read("../licenses/Fuobe-MIT.txt")}\n</details>`) },
  ];
  return JSON.stringify({
    nbformat: 4, nbformat_minor: 0,
    metadata: { accelerator: "GPU", colab: { provenance: [], private_outputs: true }, kernelspec: { name: "python3", display_name: "Python 3" } },
    cells,
  }, null, 1) + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL("../notebooks/OpenHiggsfield-Colab.ipynb", import.meta.url), notebook());
}
