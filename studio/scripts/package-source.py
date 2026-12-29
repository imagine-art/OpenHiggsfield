"""Write an offline, history-free source archive from the current commit only."""

import gzip
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
BASE = "OpenHiggsfield"
ROOT_FILES = {
    ".gitattributes", ".gitignore", "AGENTS.md", "CREDITS.md", "LICENSE", "NOTICE",
    "README.md", "components.json", "eslint.config.mjs", "next.config.ts", "package.json",
    "pnpm-lock.yaml", "pnpm-workspace.yaml", "start.bat", "tsconfig.json", "vitest.config.ts",
}
TREES = {
    ".agents", "bin", "comfy-nodes", "docs", "integrations", "licenses", "notebooks",
    "scripts", "skills", "src", "tests", "workers", "workflows",
}
ICONS = {
    "src/app/icon.svg", "src/app/apple-icon.png", "src/app/favicon.ico",
    "public/brand/fuobe-icon.svg", "public/brand/fuobe-icon-192.png",
    "public/brand/fuobe-icon-512.png",
}
TEXT = {
    ".bat", ".cjs", ".css", ".html", ".in", ".ini", ".ipynb", ".js", ".json",
    ".md", ".mjs", ".patch", ".py", ".sh", ".toml", ".ts", ".tsx", ".txt", ".yaml", ".yml",
}
EXCLUDED = {
    ".git", ".ssh", ".next", ".venv", "__pycache__", "node_modules",
    "results", "coverage", "research-notes", ".aws", "secrets", ".codex",
}


def include(name):
    path = PurePosixPath(name)
    if (not name or path.is_absolute() or str(path) != name or "\\" in name
            or any(ord(ch) < 32 for ch in name)):
        raise ValueError(f"Invalid path {name!r}")
    if any(p.lower() in EXCLUDED | {".."} or p.lower().startswith(".env") for p in path.parts):
        return False
    if name in ROOT_FILES or name in ICONS:
        return True
    if name.startswith("public/fonts/kinetic/"):
        return path.suffix in {".woff2", ".txt"}
    if name.startswith("public/vendor/"):
        return name in {"public/vendor/meshopt_decoder.js", "public/vendor/glint-b4b3f45f.wasm"} or path.suffix == ".txt"
    if path.parts[0] not in TREES or name.startswith((
            "docs/research/", "scripts/eval/local/", "bin/lib/worker/dist/")):
        return False
    return (path.suffix in TEXT or path.name in {"LICENSE", "NOTICE", ".comfyignore", ".gitignore"}
            or path.name.startswith("LICENSE."))


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def entries(commit):
    files = {}
    for line in git("ls-tree", "-rz", commit).split(b"\0"):
        if not line:
            continue
        meta, name = line.decode().split("\t", 1)
        if not include(name):
            continue
        mode, kind, oid = meta.split()
        if kind != "blob" or mode not in {"100644", "100755"}:
            raise ValueError(f"Expected a regular source file at {name}")
        files[name] = (oid, int(mode, 8) & 0o777)
    files["integrations/fuobe-connect/assets/icon.png"] = files["public/brand/fuobe-icon-192.png"]
    required = ROOT_FILES | ICONS | {"scripts/package-source.py", "src/lib/illustrated.ts", "docs/source-edition.md", "src/app/api/uploads/route.ts"}
    if required - files.keys():
        raise ValueError(f"Missing files {sorted(required - files.keys())}")
    return files


def write_source(stream, commit, files):
    with gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0) as compressed, \
            tarfile.open(fileobj=compressed, mode="w|") as archive, \
            subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT,
                             stdin=subprocess.PIPE, stdout=subprocess.PIPE) as blobs:
        for name, (oid, mode) in sorted(files.items()):
            blobs.stdin.write(oid.encode() + b"\n")
            blobs.stdin.flush()
            actual, kind, length = blobs.stdout.readline().decode().split()
            if actual != oid or kind != "blob":
                raise ValueError(f"Unexpected object for {name}")
            data = blobs.stdout.read(int(length))
            if len(data) != int(length) or blobs.stdout.read(1) != b"\n":
                raise ValueError(f"Incomplete file {name}")
            if name not in ICONS and not name.endswith((".woff2", ".png", ".wasm")):
                data.decode("utf-8")
            if name == "README.md":
                data = data.replace(b"# OpenHiggsfield\n", (
                    "# OpenHiggsfield\n\n"
                    f"Source edition from local commit `{commit[:12]}`. "
                    "The galleries use illustrations. Start with your own files. "
                    "See [source edition](docs/source-edition.md) for details.\n"
                ).encode(), 1)
            info = tarfile.TarInfo(f"{BASE}/{name}")
            info.mode = mode
            info.size = len(data)
            archive.addfile(info, io.BytesIO(data))
        blobs.stdin.close()
        if blobs.wait():
            raise RuntimeError("Git could not read the complete tree")


def main():
    commit = git("rev-parse", "HEAD").decode().strip()
    files = entries(commit)
    folder = ROOT / "coverage"
    folder.mkdir(exist_ok=True)
    output = folder / f"{BASE}-source-{commit[:12]}.tar.gz"
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        staging = Path(temp) / output.name
        with staging.open("wb") as stream:
            write_source(stream, commit, files)
        with tarfile.open(staging, "r:gz") as archive:
            if archive.getnames() != [f"{BASE}/{name}" for name in sorted(files)]:
                raise ValueError("Source index mismatch")
        digest = hashlib.sha256(staging.read_bytes()).hexdigest()
        os.replace(staging, output)
    output.with_suffix(".gz.sha256").write_text(f"{digest}  {output.name}\n")
    print(f"{output.relative_to(ROOT)} contains {len(files)} files. SHA-256 {digest}")


if __name__ == "__main__":
    main()
