"""Install optional local tracking assets. Run with Python 3.9+ before starting Next."""
import argparse
import base64
import hashlib
import io
from pathlib import Path
import tarfile
import urllib.request

PUBLIC = Path(__file__).resolve().parents[1] / "public"
MODELS = {
    "image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite":
        "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
    "face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite":
        "b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f",
    "face_landmarker/face_landmarker/float16/1/face_landmarker.task":
        "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
}
PACKAGES = [
    ("onnx", "onnxruntime-web", "1.30.0",
     "q0y+JrrtukXSzsBWEMccVfqX25LRmosXHF+CaRJmg8pZClzcV7svNc4rKY3jL02Vb7QmRMDs1SigqR4CXAfKYQ==",
     ["dist/ort.min.mjs", "dist/ort.webgpu.min.mjs"] +
     [f"dist/ort-wasm-simd-threaded{variant}.{ext}" for variant in ("", ".jsep") for ext in ("mjs", "wasm")]),
    ("mediapipe", "@mediapipe/tasks-vision", "0.10.21",
     "TuhKH+credq4zLksGbYrnvJ1aLIWMc5r0UHwzxzql4BHECJwIAoBR61ZrqwGOW6ZmSBIzU1t4VtKj8hbxFaKeA==",
     ["vision_bundle.mjs"] + [f"wasm/vision_wasm{variant}_internal.{ext}"
                              for variant in ("", "_nosimd") for ext in ("js", "wasm")]),
]


def fetch(url, digest, cache):
    if cache:
        data = (cache / Path(url).name).read_bytes()
    else:
        print("Downloading", url)
        with urllib.request.urlopen(url, timeout=120) as response:
            data = response.read(64 * 1024 * 1024)
    if hashlib.new("sha512" if len(digest) == 64 else "sha256", data).digest() != digest:
        raise SystemExit(f"Checksum mismatch for {url}")
    return data


def install(relative, data):
    path = PUBLIC / relative
    if any(p.is_symlink() for p in [path, *path.parents] if PUBLIC in p.parents or p == PUBLIC):
        raise SystemExit(f"Refusing symbolic link at {relative}")
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        if path.read_bytes() != data:
            raise SystemExit(f"Back up and move the existing {relative} before installing.")
    else:
        with path.open("xb") as output:
            output.write(data)
    print("Verified", relative)


# User-supplied files only. Published LFS sizes and SHA-256 at momolesang/InstantHMR
# revision fcde80ffe1181c946ef99251484c80083e8faede. No model URLs or licence acceptance.
PUBLISHED_BODY = {
    "instanthmr-nano.onnx": (80499078, "a9e78fb89649d59bc8df294c6d23cd460168003b6419386bb053d353c3f85a69"),
    "mhr-body.onnx": (12676712, "eca2224d724f91b9e4f4bd7c86f6eafc74ab59ff0494bfb462e375cd04dac0fb"),
}
LIVE_NETWORK = "instanthmr-nano-w16.onnx"
LIVE_BODY = "mhr-body.onnx"


def checked_body_files(folder):
    """Check both files before unpacking anything or fetching a runtime."""
    published = folder / "instanthmr-nano.onnx"
    legacy = folder / LIVE_NETWORK
    if legacy.exists() and published.exists():
        raise SystemExit("Choose one network. Put just the network and its matching body file in a folder.")
    network = published if published.exists() else legacy
    result = {}
    for source, destination in [(network, LIVE_NETWORK), (folder / LIVE_BODY, LIVE_BODY)]:
        if source.is_symlink() or not source.is_file():
            raise SystemExit("Choose a folder with instanthmr-nano.onnx or instanthmr-nano-w16.onnx and mhr-body.onnx. Use regular files.")
        size = source.stat().st_size
        if not size or size > 512 * 1024 * 1024:
            raise SystemExit(f"Unexpected size for {source.name}. Check the original ONNX file.")
        data = source.read_bytes()
        if data.startswith(b"version https://git-lfs"):
            raise SystemExit(f"{source.name} is a pointer. Provide the actual licensed ONNX file.")
        if network == published:
            expected, checksum = PUBLISHED_BODY[source.name]
            if size != expected or hashlib.sha256(data).hexdigest() != checksum:
                raise SystemExit(f"Checksum mismatch for {source.name}. Use the matching published pair.")
        else:
            # Older local weight-only conversions have no single public digest. Check their
            # expected bindings here. The real session and tensor shapes are checked by Live.
            fields = [b"mhr_params", b"shape_params"]
            fields += ([b"image", b"cliff_cond", b"joints_2d", b"cam_trans"] if destination == LIVE_NETWORK
                       else [b"vertices", b"joints_3d", b"mesh_faces"])
            if any(field not in data for field in fields):
                raise SystemExit(f"{source.name} lacks fields required by the Live tracker.")
        relative = "models/body-double/" + destination
        existing = PUBLIC / relative
        if existing.is_symlink() or (existing.exists() and (not existing.is_file() or existing.read_bytes() != data)):
            raise SystemExit(f"Back up and move the existing {relative} before installing.")
        result[relative] = data
    print("Published checksums matched." if network == published else "Legacy fields present. Confirm the source of your own files.")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Use only local archives and models from this folder")
    parser.add_argument("--body-models", type=Path, help="Folder with your own licensed Body Double weights")
    parser.add_argument("--check-body-models", type=Path, help="Validate a licensed pair offline without writing files")
    args = parser.parse_args()
    if args.check_body_models:
        if args.body_models:
            parser.error("Use --check-body-models and --body-models separately.")
        checked_body_files(args.check_body_models)
        return
    body = checked_body_files(args.body_models) if args.body_models else {}
    for folder, package, version, checksum, files in PACKAGES:
        url = f"https://registry.npmjs.org/{package}/-/{package.split('/')[-1]}-{version}.tgz"
        data = fetch(url, base64.b64decode(checksum), args.cache)
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            for name in files:
                member = archive.getmember("package/" + name)
                if not member.isfile():
                    raise SystemExit(f"Unexpected archive entry {name}")
                install(f"runtime/{folder}/" + name.removeprefix("dist/"), archive.extractfile(member).read())
    for name, digest in MODELS.items():
        url = "https://storage.googleapis.com/mediapipe-models/" + name
        install("models/mediapipe/" + Path(name).name, fetch(url, bytes.fromhex(digest), args.cache))
    for relative, content in body.items():
        install(relative, content)


if __name__ == "__main__":
    main()
