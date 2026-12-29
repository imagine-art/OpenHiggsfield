"""Offline installer checks. The tiny byte strings exercise file handling only."""
import hashlib
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

MODULE = Path(__file__).resolve().parents[1] / "scripts" / "setup-tracking.py"
SPEC = importlib.util.spec_from_file_location("tracking", MODULE)
tracking = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(tracking)


class BodySetup(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.folder = Path(scratch.name)
        self.public = self.folder / "test-output"
        public = patch.object(tracking, "PUBLIC", self.public)
        public.start()
        self.addCleanup(public.stop)
        self.network = self.folder / "instanthmr-nano.onnx"
        self.body = self.folder / "mhr-body.onnx"

    def test_no_runtime_download_for_missing_or_incomplete_pair(self):
        with patch.object(tracking, "fetch", side_effect=AssertionError("unexpected fetch")):
            with patch("sys.argv", ["setup", "--body-models", str(self.folder)]):
                with self.assertRaisesRegex(SystemExit, "Choose a folder"):
                    tracking.main()
                self.network.write_text("version https://git-lfs.github.com/spec/v1")
                with self.assertRaisesRegex(SystemExit, "pointer"):
                    tracking.main()
                self.network.write_bytes(b"wrong version")
                self.body.write_bytes(b"unrelated")
                with self.assertRaisesRegex(SystemExit, "Checksum mismatch"):
                    tracking.main()
        self.assertFalse(self.public.exists())

    def test_current_names_checked_before_any_writes(self):
        self.network.write_bytes(b"sample network")
        self.body.write_bytes(b"sample body")
        pins = {p.name: (p.stat().st_size, hashlib.sha256(p.read_bytes()).hexdigest()) for p in (self.network, self.body)}
        with patch.object(tracking, "PUBLISHED_BODY", pins), patch.object(tracking, "fetch", side_effect=AssertionError("unexpected fetch")):
            with patch("sys.argv", ["setup", "--check-body-models", str(self.folder)]):
                tracking.main()
            self.assertFalse(self.public.exists())
            # Runtime and vision downloads are separate from the local pair.
            with patch.object(tracking, "PACKAGES", []), patch.object(tracking, "MODELS", {}):
                with patch("sys.argv", ["setup", "--body-models", str(self.folder)]):
                    tracking.main()
                    tracking.main()
                    installed = self.public / "models" / "body-double"
                    self.assertEqual((installed / tracking.LIVE_NETWORK).read_bytes(), self.network.read_bytes())
                    self.assertEqual((installed / tracking.LIVE_BODY).read_bytes(), self.body.read_bytes())
                    self.body.write_bytes(b"wrong bytes")
                    with self.assertRaisesRegex(SystemExit, "Checksum mismatch"):
                        tracking.main()
                    self.assertEqual((installed / tracking.LIVE_BODY).read_bytes(), b"sample body")

    def test_older_file_binding_validation_and_existing_work(self):
        network = self.folder / tracking.LIVE_NETWORK
        network.write_bytes(b"not a body network")
        with self.assertRaisesRegex(SystemExit, "lacks fields"):
            tracking.checked_body_files(self.folder)
        network.write_bytes(b"mhr_params shape_params image cliff_cond joints_2d cam_trans")
        self.body.write_bytes(b"mhr_params shape_params vertices joints_3d mesh_faces")
        self.assertEqual(len(tracking.checked_body_files(self.folder)), 2)
        existing = self.public / "models" / "body-double"
        existing.mkdir(parents=True)
        (existing / self.body.name).write_bytes(b"keep")
        with self.assertRaisesRegex(SystemExit, "Back up"):
            tracking.checked_body_files(self.folder)
        self.assertEqual((existing / self.body.name).read_bytes(), b"keep")
        self.assertFalse((existing / tracking.LIVE_NETWORK).exists())

    def test_refuses_missing_or_ambiguous_sources(self):
        self.network.write_bytes(b"current")
        legacy = self.folder / tracking.LIVE_NETWORK
        legacy.write_bytes(b"older")
        with self.assertRaisesRegex(SystemExit, "Choose one"):
            tracking.checked_body_files(self.folder)
        legacy.unlink()
        self.network.unlink()
        self.body.write_bytes(b"data")
        self.network.symlink_to(self.body)
        with self.assertRaisesRegex(SystemExit, "regular files"):
            tracking.checked_body_files(self.folder)


if __name__ == "__main__":
    unittest.main()
