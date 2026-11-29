import csv
import io
import re
from collections import Counter, defaultdict

from .cellar import load_cellar
from .harvest import harvest_state
from .identity import SourceIndex, edition_identity
from .jobs import read_json
from .repository import atomic_write, read_editions, read_staged_editions

FIELDS = ("jurisdiction", "id", "status", "category", "year", "officialTitle", "landing", "publisher",
          "directoryCode", "key", "sha256", "detail")
SCOPES = {
    "EU": "Cellar shipping and fisheries classifications, English PDFs",
    "NO": "Norwegian Maritime Authority, targeted discovery",
}


def write_csv(path, rows, fields):
    output = io.StringIO(newline="")
    writer = csv.DictWriter(output, fields, extrasaction="ignore", lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    atomic_write(path, output.getvalue())


def write_inventory(root, extra_sources=()):
    output = root / "catalog" / "inventory"
    jurisdiction_file = root / "catalog" / "jurisdictions.json"
    jurisdictions = read_json(jurisdiction_file) if jurisdiction_file.is_file() else {}
    editions = read_editions(root)
    index = SourceIndex(editions)
    feed = load_cellar(root, offline=True)
    state_path = harvest_state(root)
    state = read_json(state_path) if state_path.is_file() else {}
    rows = {}

    for path in output.glob("[A-Z][A-Z].csv"):
        with path.open(encoding="utf-8", newline="") as stream:
            for row in csv.DictReader(stream):
                if row["jurisdiction"] != "EU" or not feed:
                    rows[edition_identity(row)] = {**row, "status": "missing"} if row["status"] == "published" else row

    for doc in [*feed, *extra_sources]:
        if not re.fullmatch(r"[A-Z]{2}", doc["jurisdiction"]):
            raise ValueError(f"Invalid inventory jurisdiction: {doc['jurisdiction']}")
        result = state.get(doc["id"], {}) if doc["jurisdiction"] == "EU" else {}
        reason = index.duplicate(doc)
        if not result:
            result = {"status": "duplicate", "detail": reason} if reason else {"status": "missing"}
        rows[edition_identity(doc)] = {**doc, **result}

    for key, edition in read_staged_editions(root).items():
        doc = edition["document"]
        previous = rows.get(edition_identity(doc), {})
        if previous.get("status") in {"failed", "duplicate"}:
            continue
        if reason := index.duplicate(doc):
            rows[edition_identity(doc)] = {**doc, "key": key, "status": "duplicate", "detail": reason}
        else:
            rows[edition_identity(doc)] = {**doc, "key": key, "status": "staged"}

    for key, edition in editions.items():
        doc = edition["document"]
        rows[edition_identity(doc)] = {**doc, "key": key, "status": "published"}
        jurisdictions.setdefault(doc["jurisdiction"], doc["country"])

    by_jurisdiction = defaultdict(list)
    for (jurisdiction, _), row in sorted(rows.items()):
        by_jurisdiction[jurisdiction].append(row)

    coverage = []
    statuses = ("published", "missing", "staged", "failed", "duplicate")
    for jurisdiction in sorted(jurisdictions.keys() | by_jurisdiction.keys()):
        sources = by_jurisdiction[jurisdiction]
        totals = Counter(row["status"] for row in sources)
        write_csv(output / (jurisdiction + ".csv"), sources, FIELDS)
        coverage.append({"jurisdiction": jurisdiction, "country": jurisdictions.get(jurisdiction, jurisdiction),
                         "scope": SCOPES.get(jurisdiction, "No discovery feed configured"),
                         **{status: totals[status] for status in statuses}})
    write_csv(output / "coverage.csv", coverage,
              ("jurisdiction", "country", *statuses, "scope"))
    return output
