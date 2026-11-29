import json
import re
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from .jobs import read_json
from .repository import atomic_write

HOSTS = ("publications.europa.eu", "eur-lex.europa.eu", "op.europa.eu")
ENDPOINT = "https://publications.europa.eu/webapi/rdf/sparql"
QUERY = """
PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX dir: <http://publications.europa.eu/resource/authority/dir-eu-legal-act/>
SELECT DISTINCT ?id ?code ?title ?item WHERE {
  VALUES ?code { dir:0405 dir:0407 dir:0410 dir:041010 dir:041020 dir:041030 dir:04103010
    dir:04103020 dir:041040 dir:0420 dir:042010 dir:042020 dir:0730 dir:073010 dir:073020
    dir:073030 dir:073040 dir:073050 dir:073060 }
  ?work cdm:resource_legal_is_about_concept_directory-code ?code ; cdm:resource_legal_id_celex ?id .
  FILTER(REGEX(STR(?id), "^[23](19|20)[0-9]{2}[A-Z]"))
  ?expr cdm:expression_belongs_to_work ?work ; cdm:expression_title ?title ;
    cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> .
  ?manif cdm:manifestation_manifests_expression ?expr ; cdm:manifestation_type ?format .
  ?item cdm:item_belongs_to_manifestation ?manif .
  FILTER(STRSTARTS(STR(?format), "pdf") && STRENDS(STR(?item), "/DOC_1"))
} ORDER BY DESC(?id) ?code ?item
"""


def feed_file(root):
    return root / ".work" / "catalog" / "cellar-maritime.json"


def cellar_sources(data):
    sources = {}
    for row in data["results"]["bindings"]:
        identifier, code, title, item = (row[field]["value"] for field in ("id", "code", "title", "item"))
        code = code.rsplit("/", 1)[-1]
        if not re.fullmatch(r"[23](?:19|20)\d{2}[A-Z][A-Z0-9]*(?:\(\d+\))?", identifier):
            continue
        item_url = urlsplit(item)
        if item_url.hostname != HOSTS[0] or not item_url.path.startswith("/resource/cellar/"):
            continue
        category = "Shipping" if code.startswith("0730") else "Fisheries"
        if identifier in sources and (category == "Fisheries" or sources[identifier]["category"] == category):
            continue
        official_title = " ".join(title.split())
        short_title = official_title.split(" concerning ", 1)[0].split(" of ", 1)[0]
        if not short_title or len(short_title) > 80:
            short_title = identifier
        sources[identifier] = {
            "id": identifier, "title": f"{short_title} ({identifier})", "officialTitle": official_title,
            "authority": "Publications Office of the European Union", "jurisdiction": "EU",
            "country": "European Union", "libraryRegion": "EU", "category": category,
            "language": "en", "publisher": f"https://{HOSTS[0]}{item_url.path}",
            "landing": f"https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:{identifier}",
            "year": int(identifier[1:5]), "directoryCode": code,
        }
    return sorted(sources.values(), key=lambda doc: (doc["category"] != "Shipping", -doc["year"], doc["id"]))


def load_cellar(root, refresh=False, offline=False):
    path = feed_file(root)
    if path.is_file() and not refresh:
        return cellar_sources(read_json(path))
    if offline:
        return []
    query = urlencode({"query": QUERY, "format": "application/sparql-results+json"})
    request = Request(f"{ENDPOINT}?{query}", headers={"User-Agent": "MaritimeLawIndex/1.3"})
    with urlopen(request, timeout=60) as response:
        data = json.load(response)
    sources = cellar_sources(data)
    if not sources:
        raise ValueError("Cellar returned no maritime source records")
    atomic_write(path, json.dumps(data, ensure_ascii=False))
    return sources
