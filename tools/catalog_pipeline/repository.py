import hashlib
import json
import os
import shutil
import tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from .compiler import ORIGINAL_PDF, asset_parts, compile_catalog
from .jobs import check_key, read_json, staged_directory


@contextmanager
def catalog_lock(root, name="catalog"):
    staging = root / ".work" / "catalog"
    staging.mkdir(parents=True, exist_ok=True)
    with (staging / (name + ".lock")).open("a+b") as lock:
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


def read_staged_editions(root):
    jobs = root / ".work" / "catalog" / "jobs"
    editions = {}
    for path in jobs.glob("*/source.json"):
        try:
            key = check_key(path.parent.name)
            editions[key] = {"document": read_json(path)}
        except (ValueError, OSError):
            continue
    return editions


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
    for doc in compiled["documents"].values():
        folder = asset_directory(root, doc)
        pdf = folder / ORIGINAL_PDF
        with pdf.open("rb") as stream:
            if stream.read(5) != b"%PDF-":
                raise ValueError(f"Invalid original PDF: {doc['id']}")
            stream.seek(0)
            if hashlib.file_digest(stream, "sha256").hexdigest() != doc["sha256"]:
                raise ValueError(f"PDF hash mismatch: {doc['id']}")


def write_catalog(root, compiled, *, check=False):
    path = root / "site" / "js" / "source-catalog.js"
    content = "const sourceCatalog = " + json.dumps(compiled, ensure_ascii=False, indent=2, allow_nan=False) + ";\n"
    if check:
        if not path.is_file() or path.read_bytes() != content.encode("utf-8"):
            raise ValueError(f"Generated file is out of date: {path.relative_to(root)}. Run python tools/catalog.py build")
    else:
        atomic_write(path, content)


def build(root, editions=None, *, check=False):
    compiled = compile_catalog(read_editions(root) if editions is None else editions)
    validate_assets(root, compiled)
    write_catalog(root, compiled, check=check)
    return compiled


def job_directory(root, key):
    return root / ".work" / "catalog" / "jobs" / check_key(key)


def publish(root, key):
    return publish_many(root, [key])


def publish_many(root, keys):
    with catalog_lock(root):
        original = read_editions(root)
        next_editions = original.copy()
        additions = []
        for key in keys:
            job = job_directory(root, key)
            doc = read_json(job / "source.json")
            edition = {"document": {**doc, "filename": key + ".pdf", "edition": doc["id"]}}
            if key in next_editions:
                if next_editions[key] == edition:
                    continue
                raise ValueError(f"Edition {key} already exists. Remove it before publishing a different source.")
            folder = asset_directory(root, doc)
            if folder.exists():
                raise ValueError(f"Edition assets already exist: {folder}")
            record = root / "catalog" / "editions" / (key + ".json")
            additions.append((job, folder, record, edition))
            next_editions[key] = edition
        next_editions = dict(sorted(next_editions.items()))
        compiled = compile_catalog(next_editions)
        staging = root / ".work" / "catalog"
        with staged_directory(staging) as temporary:
            moved = []
            for job, _, _, _ in additions:
                stage = temporary / job.name
                stage.mkdir()
                shutil.copyfile(job / "source.pdf", stage / ORIGINAL_PDF)
            try:
                for job, folder, record, edition in additions:
                    stage = temporary / job.name
                    folder.parent.mkdir(parents=True, exist_ok=True)
                    stage.rename(folder)
                    moved.append((folder, stage, record))
                    atomic_write(record, json.dumps(edition, ensure_ascii=False, indent=2) + "\n")
                validate_assets(root, {"documents": {job.name: edition["document"]
                                                     for job, _, _, edition in additions}})
                write_catalog(root, compiled)
                return compiled
            except Exception:
                for folder, stage, record in reversed(moved):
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
