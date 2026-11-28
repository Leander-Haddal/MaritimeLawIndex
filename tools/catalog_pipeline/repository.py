import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from .compiler import ORIGINAL_PDF, asset_parts, compile_catalog, import_mapping
from .jobs import PDF_TOOL, check_key, read_json, staged_directory


@contextmanager
def catalog_lock(root):
    staging = root / ".work" / "catalog"
    staging.mkdir(parents=True, exist_ok=True)
    with (staging / "catalog.lock").open("a+b") as lock:
        if lock.tell() == 0:
            lock.write(b"0")
            lock.flush()
        lock.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            lock.seek(0)
            if os.name == "nt":
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(lock, fcntl.LOCK_UN)


def read_editions(root):
    directory = root / "catalog" / "editions"
    return {file.stem: read_json(file) for file in sorted(directory.glob("*.json"))}


def concepts_for(root):
    return read_json(root / "catalog" / "concepts.json")


def asset_directory(root, doc):
    site = (root / "site").resolve()
    assets = site / "assets"
    folder = site.joinpath(*asset_parts(doc)).resolve()
    if not folder.is_relative_to(assets) or folder == assets:
        raise ValueError("Edition is outside the site asset folder")
    return folder


def atomic_write(path, content):
    data = content.encode("utf-8")
    if path.is_file() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    handle = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with handle:
            handle.write(data)
        Path(handle.name).replace(path)
    finally:
        Path(handle.name).unlink(missing_ok=True)


def validate_assets(root, compiled):
    for key, doc in compiled["documents"].items():
        folder = asset_directory(root, doc)
        pdf = folder / ORIGINAL_PDF
        with pdf.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != doc["sha256"]:
                raise ValueError(f"PDF hash mismatch: {doc['id']}")
        for proof_id, proof in compiled["passages"].items():
            if proof["doc"] != key:
                continue
            if not 1 <= proof["page"] <= doc["pages"]:
                raise ValueError(f"Evidence page outside PDF: {proof_id}")
            width, height = proof["size"]
            if not proof["boxes"] or any(not (0 <= left < right <= width and 0 <= top < bottom <= height)
                                         for left, top, right, bottom in proof["boxes"]):
                raise ValueError(f"Evidence box outside PDF: {proof_id}")
            image_path = (folder / "evidence" / proof["image"]).resolve()
            if image_path.parent != folder / "evidence" or not image_path.is_file():
                raise ValueError(f"Missing evidence image: {proof_id}")


def artifacts(root, compiled):
    def json_data(data):
        return json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)

    for key, doc in compiled["documents"].items():
        folder = asset_directory(root, doc)
        yield folder / "logic" / "map.js", f"libraryRules[{json.dumps(key)}] = {json_data(compiled['logic'][key])};\n"
        yield folder / "semantic" / "map.js", f"passageSteps[{json.dumps(key)}] = {json_data(compiled['semantic'][key])};\n"
    yield root / "site" / "js" / "source-catalog.js", "const sourceCatalog = " + json_data(compiled) + ";\n"


def build(root, editions=None, *, check=False):
    compiled = compile_catalog(concepts_for(root), read_editions(root) if editions is None else editions)
    validate_assets(root, compiled)
    for path, content in artifacts(root, compiled):
        if check:
            if not path.is_file() or path.read_bytes() != content.encode("utf-8"):
                raise ValueError(f"Generated file is out of date: {path.relative_to(root)}. Run python tools/catalog.py build")
        else:
            atomic_write(path, content)
    return compiled


def job_directory(root, key):
    return root / ".work" / "catalog" / "jobs" / check_key(key)


def publish(root, key):
    with catalog_lock(root):
        original = read_editions(root)
        job = job_directory(root, key)
        doc = read_json(job / "source.json")
        layout = read_json(job / "layout.json")
        mapping = read_json(job / "mapping.json")
        edition = import_mapping(key, doc, layout, mapping)
        if key in original:
            if original[key] == edition:
                return build(root, original)
            raise ValueError(f"Edition {key} already exists. Remove it before publishing a different mapping.")
        next_editions = dict(sorted({**original, key: edition}.items()))
        compile_catalog(concepts_for(root), next_editions)
        folder = asset_directory(root, edition["document"])
        if folder.exists():
            raise ValueError(f"Edition assets already exist: {folder}")
        staging = root / ".work" / "catalog"
        record = root / "catalog" / "editions" / (key + ".json")
        with staged_directory(staging) as temporary:
            stage = temporary / "edition"
            evidence = stage / "evidence"
            evidence.mkdir(parents=True)
            pdf = job / "source.pdf"
            shutil.copyfile(pdf, stage / ORIGINAL_PDF)
            wanted = sorted({proof["page"] for proof in edition["passages"].values()})
            subprocess.run(["node", str(PDF_TOOL), "render", str(pdf), str(evidence), *map(str, wanted)], check=True)
            folder.parent.mkdir(parents=True, exist_ok=True)
            stage.rename(folder)
            try:
                atomic_write(record, json.dumps(edition, ensure_ascii=False, indent=2) + "\n")
                return build(root, next_editions)
            except Exception:
                record.unlink(missing_ok=True)
                folder.rename(stage)
                build(root, original)
                raise


def remove(root, key):
    check_key(key)
    with catalog_lock(root):
        original = read_editions(root)
        if key not in original:
            raise ValueError(f"Unknown edition: {key}")
        next_editions = {name: edition for name, edition in original.items() if name != key}
        folder = asset_directory(root, original[key]["document"])
        record = root / "catalog" / "editions" / (key + ".json")
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
        archive = root / ".work" / "catalog" / "removed" / f"{key}-{stamp}"
        archive.mkdir(parents=True)
        record.rename(archive / record.name)
        try:
            build(root, next_editions)
            folder.rename(archive / "assets")
        except Exception:
            (archive / record.name).rename(record)
            build(root, original)
            raise
        return archive
