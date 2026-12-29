import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

PROXY = r"https://[a-z0-9][a-z0-9-]{0,50}-8787-colab\.googleusercontent\.com"
LOCAL = r"https?://(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9][0-9]{0,4})?"


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        pass

    def reply(self, status, body=b"", mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        if mime in ("video/mp4", "image/png", "audio/mpeg"):
            self.send_header("X-Result-SHA256", hashlib.sha256(body).hexdigest())
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors https://colab.research.google.com https://*.googleusercontent.com https://*.colab.google; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/" or self.headers.get("Origin", self.server.origin) != self.server.origin:
            return self.reply(403)
        self.reply(200, self.server.page, "text/html; charset=utf-8")

    def do_POST(self):
        g = self.server
        if self.headers.get_all("Origin") != [g.origin]:
            return self.reply(403)
        if self.path not in ("/pair", "/run", "/status", "/stop"):
            return self.reply(404)
        if self.path != "/pair" and (not g.token or not secrets.compare_digest(self.headers.get("X-Colab-Token", "").encode(), g.token.encode())):
            return self.reply(401)
        lengths = self.headers.get_all("Content-Length", [])
        cap = 12 * 2**20 if self.path == "/run" else 1024
        if self.headers.get("Transfer-Encoding") or len(lengths) != 1 or not re.fullmatch("[0-9]{1,8}", lengths[0]) or int(lengths[0]) > cap:
            return self.reply(413)
        try:
            raw = self.rfile.read(int(lengths[0]))
            if len(raw) != int(lengths[0]) or g.expired():
                return self.reply(410)
            data = json.loads(raw or b"{}")
            if not isinstance(data, dict):
                return self.reply(400)
            if self.path == "/pair":
                if g.token or data != {"session": g.session, "secret": g.secret}:
                    return self.reply(401)
                g.secret = None
                g.token = secrets.token_urlsafe(32)
                g.last = time.monotonic()
                g.until = g.last + 1800
                info = dict(token=g.token, gpu=g.gpu, name=g.render.task["name"], kind=g.render.task["kind"])
                if g.project:
                    info["project"] = g.project
                return self.reply(200, json.dumps(info).encode())
            if self.path == "/stop":
                g.done.set()
                return self.reply(200)
            if self.path == "/run":
                if set(data) != {"prompt", "picture"} or not isinstance(data["picture"], str):
                    return self.reply(400)
                g.render.start(data["prompt"], base64.b64decode(data["picture"], validate=True))
            else:
                if data:
                    return self.reply(400)
                result = g.render.poll()
                if result:
                    g.last = time.monotonic()
                    mime = {".mp4": "video/mp4", ".png": "image/png", ".mp3": "audio/mpeg"}[result.suffix]
                    return self.reply(200, result.read_bytes(), mime)
            g.last = time.monotonic()
            self.reply(202)
        except (ValueError, RecursionError, TypeError):
            self.reply(400)
        except Exception:
            self.reply(502)


class Gateway(HTTPServer):
    # One request at a time. Redemption and job ownership are atomic.
    def __init__(self, render, gpu, origin, studio, bridge, port=8787, project=None):
        if not re.fullmatch(PROXY, origin) or not re.fullmatch(LOCAL, studio):
            raise ValueError("Check the local studio address or use the notebook alone.")
        self.render, self.gpu, self.origin = render, gpu, origin
        kind = render.task["kind"]
        path = {"image": "/image", "video": "/video", "upscale": "/upscale", "edit": "/edit", "audio": "/audio/music"}[kind]
        if project:
            if (project, kind) not in (("canvas", "image"), ("cinema", "video")):
                raise ValueError("Canvas takes an image task. Cinema takes a video task.")
            path = "/" + project
        self.project = project
        self.page = bridge.replace("STUDIO_ORIGIN", json.dumps(studio)).replace("STUDIO_PATH", json.dumps(path + "#colab")).encode()
        self.session = secrets.token_hex(16)
        self.secret = secrets.token_urlsafe(32)
        self.token = None
        self.until = time.monotonic() + 120
        self.done = threading.Event()
        self.timeout = 0.5
        super().__init__(("127.0.0.1", port), Handler)

    def code(self):
        code = dict(origin=self.origin, session=self.session, secret=self.secret, expires=int(time.time() + self.until - time.monotonic()))
        return base64.urlsafe_b64encode(json.dumps(code).encode()).decode()

    def expired(self):
        now = time.monotonic()
        return self.done.is_set() or now >= self.until or (self.token and now - self.last > 300)

    def serve(self):
        try:
            while not self.expired():
                self.handle_request()
        finally:
            self.done.set()
            self.token = self.secret = None
            self.server_close()
            self.render.cancel()
