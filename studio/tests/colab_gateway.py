"""Run with python3 tests/colab_gateway.py. Only loopback and temporary files."""
import ast
import http.client
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
CELLS = ["".join(cell["source"]) for cell in json.loads((ROOT / "notebooks/OpenHiggsfield-Colab.ipynb").read_text())["cells"] if cell["cell_type"] == "code"]
for cell in CELLS:
    compile(cell, "<notebook>", "exec")
# Read the embedded task data and execute only definitions from the setup cell.
TASKS = json.loads(ast.literal_eval(ast.parse(CELLS[0]).body[2].value.args[0]))
exec(CELLS[1].split("import os\n")[0])
BRIDGE = ast.literal_eval(ast.parse(CELLS[3]).body[1].value)
ORIGIN = "https://local-test-8787-colab.googleusercontent.com"
STUDIO = "http://localhost:3000"


def stub(kind="image"):
    render = Mock(task=dict(name="Test model", kind=kind))
    return Gateway(render, "Test GPU", ORIGIN, STUDIO, BRIDGE, port=0)


class GatewayTests(unittest.TestCase):
    def test_studio_routes(self):
        for kind in ("image", "video", "upscale", "edit"):
            gateway = stub(kind)
            try:
                self.assertIn(("/" + kind + "#colab").encode(), gateway.page)
                self.assertNotIn(b"STUDIO_PATH", gateway.page)
            finally:
                gateway.server_close()
        for kind, project, path in [("audio", None, "/audio/music"), ("image", "canvas", "/canvas"), ("video", "cinema", "/cinema")]:
            gateway = Gateway(Mock(task=dict(kind=kind)), "Test GPU", ORIGIN, STUDIO, BRIDGE, port=0, project=project)
            try:
                self.assertIn((path + "#colab").encode(), gateway.page)
            finally:
                gateway.server_close()
        for kind, destination in [("audio", "canvas"), ("image", "cinema"), ("video", "canvas"), ("image", "other")]:
            with self.assertRaisesRegex(ValueError, "Canvas"):
                Gateway(Mock(task=dict(kind=kind)), "Test GPU", ORIGIN, STUDIO, BRIDGE, port=0, project=destination)

    def setUp(self):
        self.g = stub()
        self.thread = threading.Thread(target=self.g.serve)
        self.thread.start()
        self.code = json.loads(base64.urlsafe_b64decode(self.g.code()))
        self.token = ""

    def tearDown(self):
        self.g.done.set()
        self.thread.join(3)
        self.assertFalse(self.thread.is_alive())

    def request(self, path, body=None, origin=ORIGIN, method="POST", **headers):
        conn = http.client.HTTPConnection(*self.g.server_address, timeout=3)
        try:
            conn.request(method, path, json.dumps(body or {}), {"Origin": origin, "X-Colab-Token": self.token, **headers})
            reply = conn.getresponse()
            return reply.status, reply.read()
        finally:
            conn.close()

    def pair(self):
        creds = {k: self.code[k] for k in ["secret", "session"]}
        status, body = self.request("/pair", creds)
        self.assertEqual(status, 200)
        self.token = json.loads(body)["token"]
        self.assertNotEqual(self.token, creds["secret"])
        self.assertEqual(self.request("/pair", creds)[0], 401)

    def test_origin_session_token_and_replay(self):
        creds = {k: self.code[k] for k in ["secret", "session"]}
        for path in ["/run", "/status", "/stop"]:
            self.assertEqual(self.request(path)[0], 401)
        self.assertEqual(self.request("/pair", creds, ORIGIN + ".example")[0], 403)
        self.assertEqual(self.request("/pair", dict(creds, session="wrong"))[0], 401)
        self.assertEqual(self.request("/pair", dict(creds, secret="wrong"))[0], 401)
        self.pair()
        self.assertEqual(self.request("/stop", origin="null")[0], 403)
        self.assertEqual(self.request("/status", **{"X-Colab-Token": creds["secret"]})[0], 401)
        self.assertEqual(self.request("/stop")[0], 200)
        self.thread.join(2)
        self.g.render.cancel.assert_called_once()
        self.assertIsNone(self.g.token)

    def test_paths_graph_and_sizes(self):
        self.pair()
        page = self.request("/", method="GET")[1]
        self.assertNotIn(self.code["secret"].encode(), page)
        self.assertNotIn(self.token.encode(), page)
        for path in ["/prompt", "/run?url=other", "/view", "/upload/image", "/history/1", "/../run", "/interrupt"]:
            self.assertEqual(self.request(path)[0], 404)
            self.assertEqual(self.request(path, method="GET")[0], 403)
        self.assertEqual(self.request("/run", dict(prompt="hi", picture="", graph={}))[0], 400)
        self.assertEqual(self.request("/run", **{"Content-Length": str(13 * 2**20)})[0], 413)
        self.assertEqual(self.request("/status", {"x": "a" * 1024})[0], 413)
        self.g.render.start.assert_not_called()

    def test_expiry(self):
        self.g.until = time.monotonic() - 1
        self.assertTrue(self.g.expired())
        self.thread.join(2)
        self.assertIsNone(self.g.secret)

    def test_idle_revoke(self):
        self.pair()
        self.g.last -= 301
        self.assertTrue(self.g.expired())
        self.thread.join(2)
        self.g.render.cancel.assert_called_once()


class NotebookTests(unittest.TestCase):
    def test_pins_and_cache(self):
        data = b"verified weight"
        pin = dict(sizeBytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "weight"
            for bad in [b"short", data + b"extra", b"a" * len(data)]:
                with self.assertRaises(ValueError):
                    transfer(io.BytesIO(bad), path, pin)
                self.assertFalse(path.exists())
                self.assertFalse(path.with_suffix(".part").exists())
            transfer(io.BytesIO(data), path, pin)
            self.assertTrue(verified(path, pin))

    def test_drive_restore_rejects_corruption(self):
        data = b"example"
        digest = hashlib.sha256(data).hexdigest()
        pins = {"vae/file": dict(sizeBytes=len(data), sha256=digest, url="https://example.test/file")}
        with tempfile.TemporaryDirectory() as directory:
            cache = Path(directory)
            (cache / digest).write_bytes(b"invalid")
            with patch("urllib.request.urlopen", return_value=io.BytesIO(data)) as get:
                weights(cache / "first", pins, cache)
                weights(cache / "second", pins, cache)
                get.assert_called_once()
            self.assertEqual((cache / digest).read_bytes(), data)
            self.assertEqual((cache / "second/models/vae/file").read_bytes(), data)

    def test_targeted_cancel(self):
        render = Render(Path("."), {})
        render.job = "mine"
        with patch(__name__ + ".comfy") as api:
            render.cancel()
            api.assert_any_call("/queue", {"delete": ["mine"]})
            api.assert_any_call("/interrupt", {"prompt_id": "mine"})
            self.assertIsNone(render.job)

    def test_templates_and_scoped_results(self):
        global comfy, save_picture
        originals = comfy, save_picture
        try:
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                (root / "output").mkdir()
                (root / "output/other_00001_.png").write_bytes(b"other")
                for task in TASKS.values():
                    for picture in ([b"", b"frame"] if task["kind"] == "video" else [b"pic" if task["kind"] in ("upscale", "edit") else b""]):
                        render = Render(root, task)
                        comfy = Mock(return_value={"prompt_id": "one"})
                        save_picture = Mock()
                        with self.assertRaises(ValueError):
                            render.start("x" * 2001)
                        with self.assertRaises(ValueError):
                            render.start("x", bytes(8 * 2**20 + 1))
                        if task["kind"] == "edit":
                            with self.assertRaises(ValueError):
                                render.start("garden")
                            with self.assertRaises(ValueError):
                                render.start("  ", picture)
                            comfy.assert_not_called()
                            save_picture.assert_not_called()
                        render.start("garden", picture)
                        graph = comfy.call_args.args[1]["prompt"]
                        self.assertEqual(save_picture.called, bool(picture))
                        if task["kind"] != "upscale":
                            self.assertIn("garden", json.dumps(graph))
                        if task["kind"] == "edit":
                            self.assertEqual(graph["1"]["inputs"]["image"], render.prefix + ".png")
                            save_picture.assert_called_once_with(picture, root / "input" / (render.prefix + ".png"))
                        if task["kind"] == "video":
                            self.assertEqual(graph["55"]["inputs"]["length"], 73)
                            self.assertEqual("start_image" in graph["55"]["inputs"], bool(picture))
                        if task["kind"] == "audio":
                            self.assertEqual(graph["94"]["inputs"]["tags"], "garden")
                            self.assertEqual(graph["94"]["inputs"]["duration"], 30)
                            self.assertEqual(graph["98"]["inputs"]["seconds"], 30)
                            self.assertEqual(graph["94"]["inputs"]["lyrics"], "[Instrumental]")
                            self.assertEqual(graph["106"]["inputs"]["filename_prefix"], render.prefix)
                        with self.assertRaises(ValueError):
                            render.start("second", picture)
                        comfy.return_value = {}
                        self.assertIsNone(render.poll())
                        comfy.return_value = {"one": {"status": {"status_str": "success"}}}
                        with self.assertRaises(RuntimeError):
                            render.poll()
                        self.assertIsNone(render.job)
        finally:
            comfy, save_picture = originals


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--browser":
        kind = sys.argv[2]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / {"video": "clip.mp4", "audio": "instrumental.mp3", "image": "picture.png"}[kind]
            header = {"video": b"\0\0\0\x18ftypisom", "audio": b"ID3", "image": b"\x89PNG\r\n\x1a\n"}[kind]
            path.write_bytes(header + bytes(2**20))
            server = stub(kind)
            server.render.poll.return_value = path
            print(json.dumps(dict(port=server.server_port, code=server.code())), flush=True)
            server.serve()
            server.render.start.assert_called_once_with("flowers", b"frame" if kind == "video" else b"")
    else:
        unittest.main()
