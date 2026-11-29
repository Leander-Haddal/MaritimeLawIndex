import re
import unicodedata
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from .jobs import key_for


def edition_identity(doc):
    code = unicodedata.normalize("NFKC", doc["id"]).casefold()
    return doc["jurisdiction"].upper(), re.sub(r"[^\w]+", "", code)


def pdf_identity(url):
    parts = urlsplit(url)
    host = (parts.hostname or "").removeprefix("www.")
    port = parts.port
    if port and port != 443:
        host += f":{port}"
    return urlunsplit((parts.scheme.lower(), host, parts.path, urlencode(sorted(parse_qsl(parts.query))), ""))


class SourceIndex:
    def __init__(self, editions):
        self.ids = set()
        self.urls = set()
        self.hashes = set()
        self.keys = set()
        for key, edition in editions.items():
            self.add(edition["document"], key)

    def duplicate(self, doc):
        if edition_identity(doc) in self.ids or key_for(doc) in self.keys:
            return "official ID"
        if pdf_identity(doc["publisher"]) in self.urls:
            return "PDF URL"
        if doc.get("sha256") in self.hashes:
            return "PDF hash"
        return ""

    def add(self, doc, key=None):
        self.ids.add(edition_identity(doc))
        self.urls.add(pdf_identity(doc["publisher"]))
        self.keys.add(key or key_for(doc))
        if doc.get("sha256"):
            self.hashes.add(doc["sha256"])
