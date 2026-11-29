import hashlib
import re
from urllib.parse import quote

from .identity import edition_identity
from .jobs import check_key

ORIGINAL_PDF = "original.pdf"
MAX_ASSET_PATH = 190
ASSET_FIELDS = {"libraryRegion": 16, "country": 22, "authority": 26, "category": 24,
                "title": 30, "year": 12, "id": 20}


def windows_length(value):
    return len(value.encode("utf-16-le")) // 2


def path_segment(value, limit=None):
    clean = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", str(value)).rstrip(". ") or "_"
    if re.fullmatch(r"(?i:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?", clean):
        clean = "_" + clean
    if limit is not None and windows_length(clean) > limit:
        suffix = hashlib.sha256(clean.encode("utf-8")).hexdigest()[:8]
        prefix = clean.encode("utf-16-le")[:2 * (limit - 9)].decode("utf-16-le", errors="ignore")
        return prefix.rstrip(". ") + "-" + suffix
    return clean


def asset_parts(doc):
    return ("assets", *(path_segment(doc[field], limit) for field, limit in ASSET_FIELDS.items()))


def check_asset_path(*parts):
    path = "/".join(("site", *parts))
    if windows_length(path) > MAX_ASSET_PATH:
        raise ValueError(f"Asset path exceeds {MAX_ASSET_PATH} Windows path units: {path}")


def url_part(value):
    return quote(value, safe="-_.!~*'()")


def compile_catalog(editions):
    compiled = {"documents": {}}
    identities = {field: set() for field in ("id", "sha256", "filename")}
    folders = set()
    for key, edition in editions.items():
        check_key(key)
        doc = dict(edition["document"])
        if type(doc["pages"]) is not int or doc["pages"] < 1:
            raise ValueError(f"Invalid PDF page count: {doc['id']}")
        for field, seen in identities.items():
            identity = edition_identity(doc) if field == "id" else doc[field]
            if identity in seen:
                raise ValueError(f"Duplicate edition {field}: {doc[field]}")
            seen.add(identity)
        if path_segment(doc["filename"]) != doc["filename"]:
            raise ValueError(f"Unsafe PDF filename: {doc['filename']}")
        parts = asset_parts(doc)
        folder_key = tuple(part.casefold() for part in parts)
        if folder_key in folders:
            raise ValueError(f"Duplicate asset folder: {doc['id']}")
        folders.add(folder_key)
        check_asset_path(*parts, ORIGINAL_PDF)
        doc["pdf"] = "/".join(map(url_part, (*parts, ORIGINAL_PDF)))
        compiled["documents"][key] = doc
    return compiled
