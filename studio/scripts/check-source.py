"""Verify the source distribution from a maintainer checkout. Never unpack an unchecked member."""
import hashlib
import json
import re
import subprocess
import sys
import tarfile
from pathlib import Path, PurePosixPath


root = Path(__file__).resolve().parents[1]
sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root).decode().strip()
archive = root / "coverage" / f"OpenHiggsfield-source-{sha[:12]}.tar.gz"
required = {
    "README.md", "LICENSE", "CREDITS.md", "NOTICE", "pnpm-lock.yaml", "package.json",
    "licenses/Fuobe-MIT.txt", "licenses/glint-MIT.txt", "licenses/studio-notices.md",
    "licenses/meshoptimizer-MIT.txt", "public/vendor/meshopt_decoder.js",
    "licenses/mini-pixel-art-MIT.txt", "licenses/mini-pixel-art-NOTICE.txt", "licenses/three-MIT.txt",
    "public/vendor/openhiggsfield/cmudict.txt", "public/vendor/openhiggsfield/Apache-2.0.txt",
    "public/vendor/openhiggsfield/massless.txt", "public/vendor/openhiggsfield/mp4-muxer.txt",
    "src/lib/illustrated.ts", "docs/source-edition.md", "scripts/credits.mjs",
    "notebooks/OpenHiggsfield-Colab.ipynb", "public/vendor/glint-b4b3f45f.wasm",
}
graphics = {
    "src/app/icon.svg", "src/app/apple-icon.png", "src/app/favicon.ico",
    "public/brand/fuobe-icon.svg", "public/brand/fuobe-icon-192.png",
    "public/brand/fuobe-icon-512.png", "integrations/fuobe-connect/assets/icon.png",
}
prohibited = {".git", ".github", ".next", "node_modules", "coverage", ".ssh", ".local",
              "research-notes", "__pycache__", "secrets", ".codex", ".aws", ".."}
media = {".mp4", ".mov", ".webm", ".mp3", ".wav", ".ogg", ".aac", ".m4a", ".flac", ".avif",
         ".gif", ".jpg", ".jpeg", ".svg", ".png", ".ico", ".webp", ".heic", ".bmp",
         ".ckpt", ".safetensors", ".onnx", ".gguf", ".db", ".sqlite", ".key", ".pem"}
embedded = re.compile(rb"data:(?:image|audio|video)/[a-zA-Z0-9+.-]+;base64,[a-zA-Z0-9+/]{10000,}")


def require(test, message):
    if not test:
        raise ValueError(message)


def build():
    subprocess.run([sys.executable, "scripts/package-source.py"], cwd=root, check=True)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    require((Path(str(archive) + ".sha256")).read_text().strip() == digest + "  " + archive.name,
            "Checksum did not match")
    return digest


checksum = build()
require(checksum == build(), "Rebuilding the same tree changed the bytes")
included = set()
notices = 0
with tarfile.open(archive, "r:gz") as bundle:
    for item in bundle:
        p = PurePosixPath(item.name)
        require(p.parts[0] == "OpenHiggsfield" and item.isfile() and not item.issym()
                and not item.islnk() and not item.mtime and item.uid == item.gid == 0, item.name)
        name = str(p.relative_to("OpenHiggsfield"))
        require(name not in included and not prohibited.intersection(p.parts), name)
        require(not any(part.startswith(".env") for part in p.parts), name)
        require(name in graphics or p.suffix.lower() not in media, name)
        require(not name.startswith(("browser-studio/", "runtime/", "docs/research/")), name)
        data = bundle.extractfile(item).read()
        if name in required or name in graphics:
            require(data, "Empty " + name)
        if name == "README.md":
            require(sha[:12].encode() in data, "Wrong source revision")
        # The shipped browser decoder and notice are unchanged from meshoptimizer 1.2.0.
        if name == "public/vendor/meshopt_decoder.js":
            require(hashlib.sha256(data).hexdigest()
                    == "fedf06f101ff2ba59d66335578230b7e8f5fac5057dee084be64c67444ac6c12", name)
        if name == "licenses/meshoptimizer-MIT.txt":
            require(hashlib.sha256(data).hexdigest()
                    == "f03037ca7bad1e3eb7f4a63fa6084a8baabd5ba30d3c239a9a7f35705d873e26", name)
        if name == "CREDITS.md":
            require(b"(licenses/meshoptimizer-MIT.txt)" in data, "Missing meshoptimizer attribution")
        if name.endswith(".wasm"):
            require(name == "public/vendor/glint-b4b3f45f.wasm" and hashlib.sha256(data).hexdigest()
                    == "ede5db038b85a0c2d7bec09654cba8f681ea83256d53490346d0c5df55b21f6c", name)
        if name.endswith("-OFL.txt"):
            notices += 1
        require(not embedded.search(data), "Large embedded media in " + name)
        included.add(name)
missing = (required | graphics) - included
require(not missing and notices > 0, f"Missing files {sorted(missing)} or missing font notices")
report = dict(commit=sha, file=archive.name, sha256=checksum, bytes=archive.stat().st_size,
              entries=len(included), notices=sorted(required), fontLicences=notices,
              allowedGraphics=sorted(graphics), identicalBuilds=2)
(archive.parent / "source-audit.json").write_text(json.dumps(report, indent=2) + "\n")
print(f"Verified {len(included)} files, {notices} font notices and two identical builds.")
