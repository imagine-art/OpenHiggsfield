"""Write a CSV of tracked public assets to stdout, comparing an optional local Git tree."""
import argparse
import csv
from collections import Counter
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=root).decode().rstrip("\0").split("\0")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="Local Git revision to compare against")
    args = parser.parse_args()
    reference = {}
    if args.base:
        rev = git("rev-parse", "--verify", "--end-of-options", args.base + "^{tree}")[0].strip()
        for entry in git("ls-tree", "-rz", rev, "--", "public"):
            if entry:
                meta, name = entry.split("\t", 1)
                reference[name] = meta.split()[2]
    writer = csv.writer(sys.stdout)
    writer.writerow(["path", "bytes", "sha256", "comparison", "identical_to"])
    seen = {}
    counts = Counter()
    changed = set(git("diff", "--name-only", "-z", "--", "public"))
    for entry in git("ls-files", "-sz", "--", "public"):
        meta, name = entry.split("\t", 1)
        mode, blob, stage = meta.split()
        if not mode.startswith("100") or stage != "0":
            raise SystemExit("Unresolved or non-regular file " + name)
        path = root / name
        if path.is_symlink() or root / "public" not in path.resolve().parents:
            raise SystemExit("Unexpected link " + name)
        data = path.read_bytes()
        digest = sha256(data).hexdigest()
        status = "uncompared"
        if args.base:
            status = "added" if name not in reference else "same" if reference[name] == blob else "changed"
        if name in changed:
            status = "unstaged"
        writer.writerow([name, len(data), digest, status, seen.get(digest, "")])
        seen.setdefault(digest, name)
        counts[status] += 1
    print(dict(counts), len(seen), "distinct files", file=sys.stderr)


if __name__ == "__main__":
    main()
