"""Assemble only a stable tag's static web files for GitHub Pages (stdlib + git + gh)."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASE = "v0.8.6"
BASE_SITE = "8e13f2435d5b3eaa68d836bdc723e607bae99f9c3f0efe91bf7f9b0611d4d827"
BASE_SHA = "b0dbc8511e4c8ee031b52c50301af8b2e40812598827d888fd99d14af87e079b"
RENDERER_SHA = "3e67b91b091c5476f5fc7a1585458e564034771a03128d2333cb9f2d1ac740b1"
MAPS = {"trappist1-" + letter for letter in "cdefgh"}


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def run(*args):
    return subprocess.check_output(args, cwd=ROOT, timeout=180)


def stable(release):
    tag = release.get("tag_name", "")
    check(not release["draft"] and not release["prerelease"] and release["published_at"],
          "Expected a published stable release")
    check(re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag), "Expected a vX.Y.Z tag")
    return tag


def archive_for(release, renderer_sha):
    tag = stable(release)
    filename = f"photospectral-atlas-{tag}-offline.zip"
    assets = [a for a in release["assets"] if a["name"] == filename]
    if not assets and tag != BASE:
        # Releases without the offline ZIP can reuse only the six original illustrations,
        # never a previous version's application code, data or science files.
        check(renderer_sha == RENDERER_SHA, "Renderer changed: attach the matching release ZIP")
        return BASE, f"photospectral-atlas-{BASE}-offline.zip", BASE_SHA
    check(len(assets) == 1 and assets[0]["state"] == "uploaded", "Incomplete release asset")
    check(0 < assets[0]["size"] < 250_000_000, "Invalid release asset size")
    digest = assets[0].get("digest") or ""
    check(re.fullmatch(r"sha256:[a-f0-9]{64}", digest), "Release asset lacks a SHA-256 digest")
    if tag == BASE:
        check(digest[7:] == BASE_SHA, "Initial release asset changed")
    return tag, filename, digest[7:]


def load_maps(package, digest):
    check(hashlib.sha256(package.read_bytes()).hexdigest() == digest, "Release ZIP checksum")
    with zipfile.ZipFile(package) as z:
        records = [i for i in z.infolist() if i.filename == "offline.js"]
        check(len(records) == 1 and records[0].file_size < 150_000_000, "Invalid map manifest")
        payload = z.read(records[0]).decode("utf8").strip()
    prefix = "window.ATLAS_MAPS="
    check(payload.startswith(prefix) and payload.endswith(";"), "Unknown offline format")
    # Strict JSON only. Never execute an attachment or extract its paths.
    textures = json.loads(payload[len(prefix):-1])
    result = {}
    for key in sorted(MAPS):
        header, data = textures[key].split(",", 1)
        check(header == "data:image/webp;base64", key)
        b = base64.b64decode(data, validate=True)
        check(b[:4] == b"RIFF" and b[8:12] == b"WEBP" and
              int.from_bytes(b[4:8], "little") + 8 == len(b), "Invalid WebP: " + key)
        result[key] = b
    return result


def build(release, out, download, expected_commit=None):
    tag = stable(release)
    ref = "refs/tags/" + tag
    commit = run("git", "rev-parse", "--verify", ref + "^{commit}").decode().strip()
    if expected_commit:
        check(commit == expected_commit, "Tag does not match the release event")
    out.mkdir(exist_ok=False)
    export = run("git", "-c", "core.autocrlf=false", "archive", "--format=tar", commit, "dist")
    with tarfile.open(fileobj=io.BytesIO(export)) as tar:
        for m in tar:
            path = PurePosixPath(m.name)
            check(path.parts[0] == "dist" and not any(part.startswith(".") or "\\" in part
                  for part in path.parts), "Invalid website path")
            if m.isdir():
                continue
            check(m.isfile() and path.suffix in {".js", ".css", ".html", ".txt", ".webp",
                  ".jpg", ".png", ".svg", ".ico", ".json", ".woff2"}, "Unexpected file: " + m.name)
            target = out.joinpath(*path.parts[1:])
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("xb") as f:
                f.write(tar.extractfile(m).read())
    missing = [name for name in sorted(MAPS) if not (out / "materials" / (name + ".webp")).exists()]
    if missing:
        code = run("git", "show", commit + ":tools/render_maps.py")
        version, filename, checksum = archive_for(release, hashlib.sha256(code).hexdigest())
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp) / filename
            download(version, filename, package)
            images = load_maps(package, checksum)
        for name in missing:
            (out / "materials" / (name + ".webp")).write_bytes(images[name])
        print(f"Restored {len(missing)} illustrations from {filename}")
    for f in ("index.html", "credits.html", "whats-new.html", "ExoColumn-LICENSE.txt"):
        check((out / f).stat().st_size > 0, "Missing " + f)
    html = (out / "index.html").read_text(encoding="utf-8")
    check(tag in html, "Website version and release tag disagree")
    for f in re.findall(r'<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"', html):
        check(not f.startswith(("/", ".")) and ":" not in f and ".." not in f
              and (out / f).is_file(), "Missing or non-relative resource: " + f)
    hashes = {f.relative_to(out).as_posix(): hashlib.sha256(f.read_bytes()).hexdigest()
              for f in out.rglob("*") if f.is_file()}
    listing = "".join(f"{v}  {k}\n" for k, v in sorted(hashes.items()))
    digest = hashlib.sha256(listing.encode()).hexdigest()
    if tag == BASE:
        check(digest == BASE_SITE, "The v0.8.6 site differs from the reviewed distribution")
    print(f"Built {tag} at {commit} with {len(hashes)} files, manifest SHA-256 {digest}")


def main():
    repo = os.environ["GITHUB_REPOSITORY"]
    event = os.environ["GITHUB_EVENT_NAME"]
    intent = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
    check(event in ("release", "workflow_dispatch"), "Unexpected event")
    if event == "release":
        if intent["action"] != "published" or intent["release"]["draft"] or intent["release"]["prerelease"]:
            return
    else:
        check(os.environ["GITHUB_REF"] == "refs/heads/main", "Dispatch from main only")

    def latest():
        return json.loads(run("gh", "api", "repos/" + repo + "/releases/latest"))

    def download(version, filename, out):
        run("gh", "release", "download", version, "--repo", repo,
            "--pattern", filename, "--dir", str(out.parent))

    release = latest()
    if event == "release" and release["id"] != intent["release"]["id"]:
        print("Skipping a release which is no longer Latest")
        return
    tag = stable(release)
    build(release, ROOT / "_site", download, os.environ["GITHUB_SHA"] if event == "release" else None)
    if latest()["id"] != release["id"]:
        print("Superseded while building. No deployment.")
        return
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf8") as fp:
        print("tag=" + tag, file=fp)


if __name__ == "__main__":
    main()
