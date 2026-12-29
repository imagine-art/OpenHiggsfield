import hashlib
import shutil
import urllib.request


def verified(path, pin):
    if not path.is_file() or path.stat().st_size != pin["sizeBytes"]:
        return False
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(4 * 2**20), b""):
            digest.update(chunk)
    return digest.hexdigest() == pin["sha256"]


def transfer(source, path, pin):
    partial = path.with_suffix(".part")
    try:
        with partial.open("wb") as dest:
            remaining = pin["sizeBytes"]
            while remaining:
                chunk = source.read(min(4 * 2**20, remaining))
                if not chunk:
                    break
                dest.write(chunk)
                remaining -= len(chunk)
            if remaining or source.read(1):
                raise ValueError("Wrong file size for " + path.name)
        if not verified(partial, pin):
            raise ValueError("Wrong SHA-256 for " + path.name)
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)


def weights(root, pins, cache):
    for name, pin in pins.items():
        path = root / "models" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        cached = cache / pin["sha256"] if cache else None
        if not verified(path, pin):
            if cached and verified(cached, pin):
                print("Restoring", name)
                with cached.open("rb") as source:
                    transfer(source, path, pin)
            else:
                print("Downloading", name)
                with urllib.request.urlopen(pin["url"], timeout=120) as source:
                    transfer(source, path, pin)
        if cached and not verified(cached, pin):
            print("Caching", name)
            with path.open("rb") as source:
                transfer(source, cached, pin)
