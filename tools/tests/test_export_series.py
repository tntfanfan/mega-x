import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("export_series", Path(__file__).parents[1] / "export_series.py")
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


class ExportTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.project = root / "demo"
        self.meta = self.project / ".project"
        self.meta.mkdir(parents=True)
        self.output = root / "output"
        self.poster = root / "cover.png"
        self.poster.write_bytes(b"\x89PNG\r\n\x1a\nfixture")
        (self.project / "cut.mp4").write_bytes(b"\x00\x00\x00\x18ftypmp42" + bytes(40))
        (self.meta / "project.json").write_text(json.dumps({"title": "测试短剧"}))
        self.rows = [{"path": "script.md", "version": 1, "kind": "script", "depends_on": []},
            {"path": "cut.md", "version": 1, "kind": "cut", "scope": {"episode": 1}, "media": ["cut.mp4"], "depends_on": ["script.md@v1"]}]
        self.status = {"script.md": "canonical", "cut.md": "canonical"}

    def run_export(self):
        (self.meta / "published.jsonl").write_text("\n".join(json.dumps(row) for row in self.rows))
        (self.meta / "status.json").write_text(json.dumps(self.status))
        return exporter.export_project(self.project, self.output, poster=self.poster, genre="悬疑", synopsis="简介", tagline="标语", tags=[])

    def test_export_is_repeatable_and_does_not_copy_private_metadata(self):
        show = self.run_export()
        self.assertEqual(show["episodes"][0]["sourceRef"], "cut.md@v1")
        self.assertEqual(self.run_export(), show)
        catalog = json.loads((self.output / "catalog.json").read_text(encoding="utf-8"))
        self.assertEqual(len(catalog["shows"]), 1)
        self.assertFalse(any(p.name in ("script.md", "published.jsonl", "project.json") for p in self.output.rglob("*")))

    def test_draft_and_stale_dependencies_are_rejected(self):
        for state in ("draft", "stale", "deprecated"):
            self.status["script.md"] = state
            with self.assertRaisesRegex(ValueError, "not canonical"):
                self.run_export()
        self.status["cut.md"] = "draft"
        with self.assertRaisesRegex(ValueError, "No canonical"):
            self.run_export()

    def test_missing_episode_and_path_escape_are_rejected(self):
        self.rows[1]["scope"]["episode"] = 2
        with self.assertRaisesRegex(ValueError, "consecutive"):
            self.run_export()
        self.rows[1]["scope"]["episode"] = 1
        self.rows[1]["media"] = ["../outside.mp4"]
        with self.assertRaisesRegex(ValueError, "outside project"):
            self.run_export()

    def test_bad_media_does_not_replace_existing_catalog(self):
        self.run_export()
        old = (self.output / "catalog.json").read_bytes()
        (self.project / "cut.mp4").write_bytes(b"invalid video")
        with self.assertRaisesRegex(ValueError, "Not an MP4"):
            self.run_export()
        self.assertEqual((self.output / "catalog.json").read_bytes(), old)


if __name__ == "__main__":
    unittest.main()
