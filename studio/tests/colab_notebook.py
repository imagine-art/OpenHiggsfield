"""Execute all five shipped notebook cells offline. No GPU, Colab credentials or downloads."""
import hashlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, call, mock_open, patch

NOTEBOOK = Path(__file__).resolve().parents[1] / "notebooks/OpenHiggsfield-Colab.ipynb"
CELLS = ["".join(c["source"]) for c in json.loads(NOTEBOOK.read_text())["cells"] if c["cell_type"] == "code"]


class Notebook(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.root.joinpath("output").mkdir()
        self.scope = {}
        self.files = Mock()
        self.display = Mock()
        self.output = Mock()
        self.modules = {
            "google.colab": SimpleNamespace(files=self.files, output=self.output),
            "IPython.display": SimpleNamespace(display=self.display, Image=Mock(), Video=Mock(), Audio=Mock()),
        }
        # Any dependency that tries to contact a service outside the test must fail.
        deny = patch("socket.socket.connect", side_effect=AssertionError("unexpected network request"))
        deny.start()
        self.addCleanup(deny.stop)

    def cell(self, step, **params):
        text = CELLS[step - 1]
        for key, value in params.items():
            line = next(line for line in text.splitlines() if line.startswith(key + " = ") and "# @param" in line)
            text = text.replace(line, key + " = " + repr(value), 1)
        with patch.dict(sys.modules, self.modules), redirect_stdout(io.StringIO()) as output:
            exec(compile(text, f"<Colab step {step}>", "exec"), self.scope)
        return output.getvalue()

    def choose(self, memory=24576, **params):
        with patch("shutil.disk_usage", return_value=SimpleNamespace(free=100 * 10**9)), \
             patch("builtins.open", mock_open(read_data="MemAvailable: 23498765 kB\n")), \
             patch("subprocess.check_output", return_value=f"Offline GPU, {memory}, {memory}"):
            self.cell(1, **params)

    def start(self, **params):
        self.choose(**params)
        # Keep the workflow and file paths. Substitute only the bytes and matching pins.
        data = b"local test data"
        files = self.scope["task"]["files"]
        for pin in files.values():
            pin.update(sizeBytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        self.process = Mock()
        self.process.poll.return_value = None
        with patch("shutil.disk_usage", return_value=SimpleNamespace(free=100 * 10**9)), \
             patch("socket.socket.connect_ex", return_value=1), \
             patch("tempfile.mkdtemp", return_value=str(self.root)), \
             patch("urllib.request.urlopen", side_effect=lambda *a, **kw: io.BytesIO(data)) as get, \
             patch("subprocess.run") as command, patch("subprocess.Popen", return_value=self.process) as server, \
             patch("importlib.metadata.version", return_value="1.0.0"), patch("http.client.HTTPConnection") as connection:
            response = connection.return_value.getresponse.return_value
            response.status = 200
            response.read.return_value = b'{"devices":[{"type":"cuda","name":"Offline GPU"}]}'
            self.cell(2)
        self.assertEqual([c.args[0] for c in get.call_args_list], [pin["url"] for pin in files.values()])
        self.assertTrue(all((self.root / "models" / name).read_bytes() == data for name in files))
        self.assertTrue(any("requirements.txt" in c.args[0] for c in command.call_args_list))
        args = server.call_args.args[0]
        self.assertEqual(args[args.index("--listen") + 1], "127.0.0.1")
        self.assertTrue({"--offline", "--disable-all-custom-nodes", "--disable-metadata"} <= set(args))

    def test_setup_checks_before_downloading(self):
        with self.assertRaisesRegex(RuntimeError, "more GPU memory"):
            self.choose(memory=4096)
        self.assertIsNone(self.scope["gpu"])
        with patch("urllib.request.urlopen") as get:
            with self.assertRaisesRegex(RuntimeError, "step 1"):
                self.cell(2)
            self.choose()
            with patch("socket.socket.connect_ex", return_value=0):
                with self.assertRaisesRegex(RuntimeError, "busy"):
                    self.cell(2)
            with patch("socket.socket.connect_ex", return_value=1), patch("tempfile.mkdtemp", return_value=str(self.root)), \
                 patch("shutil.disk_usage", return_value=SimpleNamespace(free=1)):
                with self.assertRaisesRegex(RuntimeError, "disk space"):
                    self.cell(2)
            get.assert_not_called()

    def test_notebook_job_preview_download_and_stop(self):
        self.start()
        self.assertEqual(self.scope["task"]["name"], "Z-Image Turbo")
        render = self.scope["render"]
        calls = []

        def local(path, body=None):
            calls.append(path)
            if path == "/prompt":
                self.assertIn("A blue ceramic cup", json.dumps(body))
                return {"prompt_id": "selected"}
            self.assertEqual(path, "/history/selected")
            path = self.root / "output" / (render.prefix + "_00001_.png")
            path.write_bytes(b"offline output")
            return {"selected": {"status": {"status_str": "success"}}}

        self.scope["comfy"] = local
        text = self.cell(3, prompt="A blue ceramic cup")
        self.assertIn("Step 3 SHA-256: " + hashlib.sha256(b"offline output").hexdigest(), text)
        self.assertEqual(calls, ["/prompt", "/history/selected"])
        self.files.upload.assert_not_called()
        self.files.download.assert_called_once_with(str(self.root / "output" / (render.prefix + "_00001_.png")))
        self.display.assert_called_once()
        self.cell(5)
        self.process.terminate.assert_called_once()
        self.process.wait.assert_called_once_with(timeout=30)
        self.process.poll.return_value = 0
        self.cell(5)
        self.process.terminate.assert_called_once()
        with self.assertRaisesRegex(RuntimeError, "stopped"):
            self.cell(3)

    def test_wrong_task_never_submits(self):
        self.start()
        self.scope["comfy"] = Mock()
        with self.assertRaisesRegex(ValueError, "start frame"):
            self.cell(3, use_start_frame=True)
        self.choose(model="Z-Image Turbo Restyle")
        for step in [3, 4]:
            with self.assertRaisesRegex(RuntimeError, "task changed"):
                self.cell(step)
        self.scope["comfy"].assert_not_called()
        self.files.upload.assert_not_called()
        self.output.eval_js.assert_not_called()

    def test_no_unintended_submissions_or_duplicate_uploads(self):
        self.start(model="Z-Image Turbo Restyle")
        self.scope["comfy"] = Mock()
        for result in [{}, {"one": b""}, {"one": b"image", "two": b"other"}]:
            self.files.upload.return_value = result
            with self.assertRaises(ValueError):
                self.cell(3)
        self.scope["comfy"].assert_not_called()
        self.files.download.assert_not_called()

    def test_audio_download_and_wrong_destination(self):
        self.start(model="ACE-Step 1.5 Turbo")
        render = self.scope["render"]
        for project in ["Canvas", "Cinema"]:
            with self.assertRaisesRegex(ValueError, "Matching studio"):
                self.cell(4, open_in=project)
        self.output.eval_js.assert_not_called()
        with self.assertRaisesRegex(ValueError, "picture"):
            render.start("an instrumental", b"any-picture")

        def local(path, body=None):
            if path == "/prompt":
                self.assertEqual(body["prompt"]["94"]["inputs"]["tags"], "woodwind and percussion")
                return {"prompt_id": "sound"}
            self.assertEqual(path, "/history/sound")
            path = self.root / "output" / (render.prefix + "_00001_.mp3")
            path.write_bytes(b"offline output")
            return {"sound": {"status": {"status_str": "success"}}}

        self.scope["comfy"] = local
        self.cell(3, prompt="woodwind and percussion")
        self.files.upload.assert_not_called()
        self.files.download.assert_called_once_with(str(self.root / "output" / (render.prefix + "_00001_.mp3")))
        self.modules["IPython.display"].Audio.assert_called_once()

    def test_pairing_is_optional_and_shutdown_is_scoped(self):
        self.start()
        with patch("builtins.input", return_value=""):
            with self.assertRaisesRegex(ValueError, "free plan"):
                self.cell(4)
        self.output.eval_js.assert_not_called()
        gateway = self.scope["Gateway"]
        self.scope["Gateway"] = lambda *args, **kw: gateway(*args, port=0, **kw)
        self.output.eval_js.side_effect = ["https://offline-8787-colab.googleusercontent.com/", None]
        with patch("builtins.input", return_value="PAID"):
            self.cell(4)
        try:
            self.output.serve_kernel_port_as_iframe.assert_called_once_with(8787, height=68, cache_in_notebook=False)
            self.assertTrue(self.scope["worker"].is_alive())
            with self.assertRaisesRegex(RuntimeError, "connection"):
                self.cell(3)
        finally:
            self.process.wait.side_effect = [subprocess.TimeoutExpired("local engine", 30), 0]
            self.cell(5)
        self.assertFalse(self.scope["worker"].is_alive())
        self.assertIsNone(self.scope["gateway"].secret)
        self.process.kill.assert_called_once()
        self.assertEqual(self.process.wait.call_args_list, [call(timeout=30), call(timeout=10)])


if __name__ == "__main__":
    unittest.main()
