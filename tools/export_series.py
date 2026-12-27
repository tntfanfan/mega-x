"""Prepare an offline preview from canonical dept-series cuts; never deploy it.

Run with --help. The default output is .cache/shorts-preview, never public/.
Only selected final videos and the supplied poster are copied, never project files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile


def safe_file(root: Path, relative: str) -> Path:
    file = (root / relative).resolve()
    if not file.is_relative_to(root.resolve()) or not file.is_file():
        raise ValueError(f"Missing file or path outside project: {relative}")
    return file


def digest(file: Path) -> str:
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def export_project(project: Path, output: Path, *, poster: Path, genre: str,
                   synopsis: str, tagline: str, tags: list[str], complete: bool = False) -> dict:
    project, output, poster = project.resolve(), output.resolve(), poster.resolve()
    public_root = Path(__file__).resolve().parents[1] / "public"
    if output.is_relative_to(public_root.resolve()):
        raise ValueError("Public video export is disabled. Use platform.shorts.publish for paid releases.")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", project.name):
        raise ValueError("Project ID must be an ASCII slug")
    if not all(value.strip() for value in (genre, synopsis, tagline)):
        raise ValueError("Genre, synopsis and tagline are required")
    if poster.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp") or not poster.is_file():
        raise ValueError("Supply a PNG, JPEG or WebP cover")
    with poster.open("rb") as stream:
        signature = stream.read(16)
    if not (signature.startswith(b"\x89PNG\r\n\x1a\n") or signature.startswith(b"\xff\xd8\xff") or
            signature.startswith(b"RIFF") and signature[8:12] == b"WEBP"):
        raise ValueError("Cover is not a supported image")
    meta = project / ".project"
    snapshot = {name: safe_file(project, f".project/{name}").read_bytes()
                for name in ("project.json", "published.jsonl", "status.json")}
    metadata = json.loads(snapshot["project.json"])
    rows = [json.loads(line) for line in snapshot["published.jsonl"].splitlines() if line.strip()]
    rows = [row for row in rows if row.get("event", "publish") == "publish"]
    statuses = json.loads(snapshot["status.json"])
    by_ref = {f"{row['path']}@v{row['version']}": row for row in rows}
    checked: set[str] = set()

    def check_dependencies(row: dict, visiting: set[str]) -> None:
        ref = f"{row['path']}@v{row['version']}"
        if ref in visiting:
            raise ValueError(f"Cyclic dependency: {ref}")
        if ref in checked:
            return
        if row["kind"] != "reference" and statuses.get(row["path"]) != "canonical":
            raise ValueError(f"Upstream is not canonical: {ref}")
        if row["kind"] == "reference" and statuses.get(row["path"]) in ("deprecated", "stale"):
            raise ValueError(f"Reference is no longer usable: {ref}")
        for dependency in row.get("depends_on", []):
            if dependency not in by_ref:
                raise ValueError(f"Missing dependency: {dependency}")
            check_dependencies(by_ref[dependency], visiting | {ref})
        checked.add(ref)

    cuts = [row for row in rows if row["kind"] == "cut" and statuses.get(row["path"]) == "canonical"]
    if not cuts:
        raise ValueError("No canonical final cuts; drafts and raw clips cannot be released")
    cuts.sort(key=lambda row: row["scope"]["episode"])
    numbers = [row["scope"]["episode"] for row in cuts]
    if any(type(n) is not int for n in numbers) or numbers != list(range(1, len(numbers) + 1)):
        raise ValueError("Canonical episodes must be unique and consecutive, starting at 1")
    sources = []
    for cut in cuts:
        check_dependencies(cut, set())
        videos = [safe_file(project, path) for path in cut.get("media", []) if Path(path).suffix.lower() == ".mp4"]
        if len(videos) != 1:
            raise ValueError(f"Expected exactly one MP4 for {cut['path']}")
        with videos[0].open("rb") as stream:
            if stream.read(12)[4:8] != b"ftyp":
                raise ValueError(f"Not an MP4: {videos[0].name}")
        sources.append((cut, videos[0], digest(videos[0])))
    # Prevent two release preparations from overwriting each other's catalog.
    output.mkdir(parents=True, exist_ok=True)
    lock = output / ".export.lock"
    fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        catalog_file = output / "catalog.json"
        catalog = json.loads(catalog_file.read_text(encoding="utf-8")) if catalog_file.exists() else {"schema": 1, "shows": []}
        if catalog.get("schema") != 1 or not isinstance(catalog.get("shows"), list):
            raise ValueError("Unsupported catalog")
        episodes = []
        with tempfile.TemporaryDirectory(prefix="series-release-") as temporary:
            stage = Path(temporary)
            files = []
            for cut, source, sha in sources:
                number = cut["scope"]["episode"]
                filename = f"ep-{number:03d}-{sha[:16]}.mp4"
                shutil.copyfile(source, stage / filename)
                if digest(stage / filename) != sha:
                    raise ValueError("Source video changed during export; retry after generation finishes")
                files.append(filename)
                episodes.append({"number": number, "title": f"第 {number} 集",
                    "url": f"/assets/shorts/releases/{project.name}/{filename}",
                    "sourceRef": f"{cut['path']}@v{cut['version']}"})
            poster_name = f"cover-{digest(poster)[:16]}{poster.suffix.lower()}"
            shutil.copyfile(poster, stage / poster_name)
            files.append(poster_name)
            if any((meta / name).read_bytes() != value for name, value in snapshot.items()):
                raise ValueError("Project changed during export; retry against a stable canonical version")
            release = output / "releases" / project.name
            release.mkdir(parents=True, exist_ok=True)
            for filename in files:
                target = release / filename
                if target.exists():
                    if digest(target) != digest(stage / filename):
                        raise ValueError(f"Conflicting immutable release: {filename}")
                    continue
                temporary_target = target.with_suffix(target.suffix + ".tmp")
                try:
                    shutil.copyfile(stage / filename, temporary_target)
                    os.replace(temporary_target, target)
                finally:
                    temporary_target.unlink(missing_ok=True)
        show = {"id": project.name, "title": metadata.get("title") or project.name,
            "genre": genre, "synopsis": synopsis, "tagline": tagline, "tags": tags,
            "poster": f"/assets/shorts/releases/{project.name}/{poster_name}", "accent": "#ff663e",
            "episodes": episodes, "complete": complete, "updatedAt": max(row.get("created_at", "") for row in cuts)}
        catalog["shows"] = [row for row in catalog["shows"] if row.get("id") != project.name] + [show]
        pending = output / ".catalog.pending.json"
        try:
            pending.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            os.replace(pending, catalog_file)
        finally:
            pending.unlink(missing_ok=True)
        return show
    finally:
        os.close(fd)
        lock.unlink()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, type=Path, help="Local dept-series project directory")
    parser.add_argument("--poster", required=True, type=Path)
    parser.add_argument("--genre", required=True)
    parser.add_argument("--synopsis", required=True)
    parser.add_argument("--tagline", required=True)
    parser.add_argument("--tag", action="append", default=[])
    parser.add_argument("--complete", action="store_true")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / ".cache/shorts-preview")
    args = parser.parse_args()
    try:
        show = export_project(args.project, args.output, poster=args.poster, genre=args.genre,
            synopsis=args.synopsis, tagline=args.tagline, tags=args.tag, complete=args.complete)
    except (ValueError, OSError, KeyError) as exc:
        parser.exit(1, f"Release not prepared: {exc}\n")
    print(f"Prepared {show['title']}: {len(show['episodes'])} episodes. Review locally; nothing deployed.")


if __name__ == "__main__":
    main()
