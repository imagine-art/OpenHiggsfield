// Run from an extracted source edition or a maintainer checkout. Never extract members.
// Python's standard tar reader is also used by package-source.py and check-source.py.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.argv.length > 3) {
  throw new Error("Usage: node scripts/check-studio-media.mjs [archive.tar.gz]");
}

const root = fileURLToPath(new URL("../", import.meta.url));
const check = String.raw`
import base64
import hashlib
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile


def require(ok, message):
    if not ok:
        raise SystemExit(message)


root = Path(sys.argv[1])
if len(sys.argv) == 3:
    archive = Path(sys.argv[2])
else:
    archives = (root / "coverage").glob("OpenHiggsfield-source-*.tar.gz")
    archive = max(archives, key=lambda path: path.stat().st_mtime_ns, default=None)
require(archive and archive.is_file(), "Supply an existing studio source archive")
checksum = archive.with_name(archive.name + ".sha256")
require(checksum.is_file(), "Missing archive checksum")
digest = hashlib.sha256()
with archive.open("rb") as source:
    for chunk in iter(lambda: source.read(1024 * 1024), b""):
        digest.update(chunk)
require(checksum.read_text().strip() == digest.hexdigest() + "  " + archive.name, "Archive checksum mismatch")

manifest = (root / "docs/media-sources.md").read_bytes()
rows = re.findall(rb"^\| \x60([^\x60]+)\x60 \| [^|]+ \| \x60([0-9a-f]{64})\x60 \|$", manifest, re.M)
expected = {name.decode(): sha.decode() for name, sha in rows}
icons = {name for name in expected if name.endswith((".svg", ".png", ".ico"))}
require(len(icons) == 7 and len(expected) == len(rows) == 24, "Review the media inventory and expected counts")

# Collect actual image bytes, including bare base64 fixtures in worker and API tests.
# Tiny request-validation strings in tests have at most eight encoded characters.
literal = re.compile(
    rb'data:image/svg\+xml,%3Csvg [^"\\]+?%3C/svg%3E'
    rb'|data:(?:image|audio|video)/[\w+.-]+(?:;[\w=+.-]+)*,[a-zA-Z0-9+/%._=-]{9,}'
    rb'|(?:iVBORw0KGgo|/9j/|R0lGOD|UklGR|AAAAHGZ0eXB|T2dnUw|SUQz|ZkxhQw|GkXfow)[A-Za-z0-9+/=]{32,}',
)
indicators = (b"data:", b"iVBORw0KGgo", b"/9j/", b"R0lGOD", b"UklGR", b"AAAAHGZ0eXB",
              b"T2dnUw", b"SUQz", b"ZkxhQw", b"GkXfow")
text = set(".bat .cjs .css .html .in .ini .ipynb .js .json .md .mjs .patch .py .sh .toml .ts .tsx .txt .yaml .yml".split())
notices = {"LICENSE", "NOTICE", "licenses/Fuobe-MIT.txt", "licenses/glint-MIT.txt"}
seen = set()
found = {}
fonts = 0
ofl = 0


def record(name, data):
    require(name not in found, "Extra embedded image in " + name)
    found[name] = hashlib.sha256(data).hexdigest()
    require(expected.get(name) == found[name], "Unlisted or changed media in " + name)


with tarfile.open(archive, "r|gz") as bundle:
    for item in bundle:
        path = PurePosixPath(item.name)
        require(item.isfile() and len(path.parts) > 1 and path.parts[0] == "OpenHiggsfield"
                and str(path) == item.name and "\\" not in item.name and ".." not in path.parts,
                "Invalid archive member " + repr(item.name))
        name = str(path.relative_to("OpenHiggsfield"))
        require(name not in seen and item.size <= 32 * 1024 * 1024, "Duplicate or oversized file " + name)
        seen.add(name)
        require(not name.startswith(("browser-studio/", "runtime/", "coverage/", "docs/media/", "docs/research/"))
                and ".git" not in path.parts, "Private collection in " + name)
        data = bundle.extractfile(item).read()
        if name in icons:
            record(name, data)
            continue
        if name.startswith("public/fonts/kinetic/"):
            if path.suffix == ".woff2":
                require(data.startswith(b"wOF2"), "Invalid font in " + name)
                fonts += 1
                continue
            require(name.endswith("-OFL.txt") and b"SIL OPEN FONT LICENSE" in data.upper(), "Bad notice " + name)
            ofl += 1
        elif name == "public/vendor/glint-b4b3f45f.wasm":
            require(hashlib.sha256(data).hexdigest() == "ede5db038b85a0c2d7bec09654cba8f681ea83256d53490346d0c5df55b21f6c",
                    "Unrecognized Glint module")
            continue
        elif name.startswith("public/"):
            require(name.startswith("public/vendor/") and path.suffix in {".txt", ".js"}, "Unexpected public file " + name)
        require(path.suffix in text or not path.suffix or path.name.startswith("LICENSE."), "Unlisted file type " + name)
        data.decode("utf-8")
        require(b"\x00" not in data, "Binary data in " + name)
        if name in notices:
            require(data.strip(), "Empty notice " + name)
        if not any(marker in data for marker in indicators):
            continue
        for hit in literal.finditer(data):
            value = hit[0]
            if not value.startswith(b"data:image/svg+xml,%3Csvg "):
                value = base64.b64decode(value.split(b",")[-1], validate=True)
            record(name, value)

require(notices <= seen, "Missing notices " + repr(sorted(notices - seen)))
require(fonts == 23 and ofl == 17, "Review the font files and licences")
require(found == expected, "Missing media " + repr(sorted(expected.keys() - found.keys())))
print(archive.name, digest.hexdigest())
print(f"Checked {len(seen)} files, {len(icons)} icon paths, {len(found) - len(icons)} inline images, "
      f"{fonts} fonts and {ofl} font notices. No additional media files.")
`;

const result = spawnSync("python3", ["-I", "-c", check, root, ...process.argv.slice(2)], { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
