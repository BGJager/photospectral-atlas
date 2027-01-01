"""Release safeguards. Run from the repository root with python -IB tests/pages_test.py."""
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import pages


def stable(tag="v1.2.3"):
    return {"id": 1, "tag_name": tag, "draft": False, "prerelease": False,
            "published_at": "2027-01-01T00:00:00Z", "assets": []}


class PagesTests(unittest.TestCase):
    def test_release_filter(self):
        self.assertEqual(pages.stable(stable()), "v1.2.3")
        for update in ({"draft": True}, {"prerelease": True}, {"published_at": None},
                       {"tag_name": "v1.2.3-rc1"}, {"tag_name": "main"}, {"tag_name": "v1.2.3\nx=y"}):
            with self.assertRaises(ValueError):
                pages.stable({**stable(), **update})

    def test_versioned_assets(self):
        r = stable()
        with self.assertRaises(ValueError):
            pages.archive_for(r, "changed")
        self.assertEqual(pages.archive_for(r, pages.RENDERER_SHA)[0], pages.BASE)
        a = {"name": "photospectral-atlas-v1.2.3-offline.zip", "size": 345,
             "digest": "sha256:" + "a"*64, "state": "uploaded"}
        r["assets"] = [a]
        self.assertEqual(pages.archive_for(r, "changed")[0], "v1.2.3")
        for update in ({"state": "open"}, {"digest": None}, {"size": 0}):
            r["assets"] = [{**a, **update}]
            with self.assertRaises(ValueError):
                pages.archive_for(r, pages.RENDERER_SHA)
        a["name"] = "photospectral-atlas-v0.8.6-offline.zip"
        with self.assertRaises(ValueError):
            pages.archive_for({**stable("v0.8.6"), "assets": [a]}, pages.RENDERER_SHA)

    def test_no_attachment_code_or_arbitrary_files(self):
        with tempfile.TemporaryDirectory() as folder:
            p = Path(folder) / "test.zip"
            def make(text):
                with zipfile.ZipFile(p, "w") as z:
                    z.writestr("offline.js", text)
                    z.writestr("unrelated.html", "discard")
                return hashlib.sha256(p.read_bytes()).hexdigest()
            webp = b"RIFF\x04\0\0\0WEBP"
            url = "data:image/webp;base64," + base64.b64encode(webp).decode("ascii")
            payload = "window.ATLAS_MAPS=" + json.dumps({name: url for name in pages.MAPS}) + ";"
            good = make(payload)
            self.assertEqual(set(pages.load_maps(p, good)), pages.MAPS)
            with self.assertRaises(ValueError):
                pages.load_maps(p, "wrong")
            with self.assertRaises(ValueError):
                pages.load_maps(p, make(payload + "console.log(1);"))
            with self.assertRaises(ValueError):
                pages.load_maps(p, make(payload.replace("image/webp", "image/png")))
            self.assertFalse((p.parent / "unrelated.html").exists())

    def test_dispatch_and_latest_only(self):
        with tempfile.TemporaryDirectory() as folder:
            evt, out = Path(folder)/"event", Path(folder)/"output"
            env = {"GITHUB_EVENT_NAME": "release", "GITHUB_EVENT_PATH": str(evt), "GITHUB_SHA": "c"*64,
                   "GITHUB_REPOSITORY": "owner/name", "GITHUB_OUTPUT": str(out)}
            data = {"action": "published", "release": stable()}
            with patch.dict(os.environ, env), patch.object(pages, "run") as run, patch.object(pages, "build") as build:
                evt.write_text(json.dumps(data), encoding="utf8")
                run.return_value = json.dumps({**stable(), "id": 2})
                pages.main()
                build.assert_not_called()
                run.side_effect = [json.dumps(stable()), json.dumps({**stable(), "id": 2})]
                pages.main()
                self.assertFalse(out.exists())
                run.side_effect = None
                run.return_value = json.dumps(stable())
                pages.main()
                self.assertEqual(build.call_args.args[-1], env["GITHUB_SHA"])
                self.assertEqual(out.read_text().strip(), "tag=v1.2.3")
                os.environ.update(GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_REF="refs/heads/test")
                with self.assertRaises(ValueError):
                    pages.main()
                os.environ["GITHUB_REF"] = "refs/heads/main"
                pages.main()
                self.assertIsNone(build.call_args.args[-1])
                self.assertEqual(out.read_text().splitlines(), ["tag=v1.2.3"] * 2)


if __name__ == "__main__":
    unittest.main()
