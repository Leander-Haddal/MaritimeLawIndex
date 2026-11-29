import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import uuid4

from .contracts import FINDER_SCHEMA, SOURCE

FINDER_MODEL = "gpt-6-luna"
PDF_TOOL = Path(__file__).resolve().parents[1] / "catalog-pdf.mjs"
MAX_PDF_BYTES = 40 * 1024 * 1024


class DuplicatePdf(ValueError):
    pass


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


@contextmanager
def staged_directory(parent):
    parent.mkdir(parents=True, exist_ok=True)
    root = parent.resolve()
    directory = root / ("stage-" + uuid4().hex)
    directory.mkdir()
    try:
        yield directory
    finally:
        if directory.exists():
            resolved = directory.resolve()
            if resolved.parent != root or resolved.name != directory.name:
                raise ValueError("Unsafe catalog staging path")
            shutil.rmtree(resolved)


def key_for(source):
    identity = f"{source['jurisdiction']}-{source['id']}"
    return re.sub(r"[^a-z0-9]+", "-", identity.lower()).strip("-")[:70].rstrip("-")


def check_key(key):
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,79}", key):
        raise ValueError(f"Invalid source key: {key}")
    return key


def official_url(value, host):
    parts = urlsplit(value)
    hosts = (host,) if isinstance(host, str) else host
    allowed = {name for entry in hosts for name in (entry, entry.removeprefix("www."))}
    if (parts.scheme != "https" or parts.hostname not in allowed
            or parts.netloc.lower() not in {parts.hostname, f"{parts.hostname}:443"}):
        raise ValueError(f"Expected an HTTPS URL under {host}: {value}")
    return value


class OfficialRedirects(HTTPRedirectHandler):
    def __init__(self, host):
        self.host = host

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        official_url(newurl, self.host)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def source_metadata(raw, host):
    doc = {}
    for key in SOURCE["required"]:
        value = raw.get(key)
        if key == "year":
            if type(value) is not int or not 1700 <= value <= 2200:
                raise ValueError("Source needs a verified edition year")
        elif not isinstance(value, str) or not value.strip():
            raise ValueError(f"Source needs {key}")
        doc[key] = value.strip() if isinstance(value, str) else value
    if not re.fullmatch(r"[A-Z]{2}", doc["jurisdiction"]):
        raise ValueError("Use a two-letter jurisdiction code")
    for key in ("publisher", "landing"):
        official_url(doc[key], host)
    if isinstance(raw.get("directoryCode"), str):
        doc["directoryCode"] = raw["directoryCode"]
    return doc


def prepare_job(root, candidate, host, local_pdf=None, *, known_hashes=()):
    doc = source_metadata(candidate, host)
    key = check_key(key_for(doc))
    jobs = root / ".work" / "catalog" / "jobs"
    directory = jobs / key
    if directory.exists():
        previous = read_json(directory / "source.json")
        if all(previous.get(field) == value for field, value in doc.items()):
            return directory
        raise ValueError(f"A different source is already staged under {key}")
    with staged_directory(jobs) as staging:
        stage = staging / key
        stage.mkdir()
        if local_pdf:
            if local_pdf.stat().st_size > MAX_PDF_BYTES:
                raise ValueError("The source must be a PDF of at most 40 MiB")
            data = local_pdf.read_bytes()
        else:
            opener = build_opener(OfficialRedirects(host))
            request = Request(doc["publisher"], headers={"User-Agent": "MaritimeLawIndex/1.3", "Accept": "*/*"})
            with opener.open(request, timeout=30) as response:
                data = response.read(MAX_PDF_BYTES + 1)
        if not data.startswith(b"%PDF-") or len(data) > MAX_PDF_BYTES:
            raise ValueError("The source must be a PDF of at most 40 MiB")
        digest = hashlib.sha256(data).hexdigest()
        if digest in known_hashes:
            raise DuplicatePdf("PDF hash")
        pdf = stage / "source.pdf"
        pdf.write_bytes(data)
        result = subprocess.run(["node", str(PDF_TOOL), str(pdf)], capture_output=True, encoding="utf-8")
        if result.returncode:
            raise ValueError(result.stderr.strip().splitlines()[-1] if result.stderr.strip() else "PDF inspection failed")
        pages = json.loads(result.stdout)
        write_json(stage / "source.json", {**doc, "sha256": digest, "pages": pages})
        stage.rename(directory)
    return directory


def run_finder(model, prompt):
    executable = shutil.which("codex")
    if not executable:
        raise ValueError("Install and sign in to the Codex CLI to run an agent")
    with tempfile.TemporaryDirectory() as name:
        schema_file, output = Path(name) / "schema.json", Path(name) / "output.json"
        write_json(schema_file, FINDER_SCHEMA)
        command = [executable, "-a", "never", "--search", "exec", "--ephemeral", "--skip-git-repo-check",
                   "--sandbox", "read-only", "--model", model, "-c", 'model_reasoning_effort="low"',
                   "--output-schema", str(schema_file), "-o", str(output)]
        subprocess.run([*command, "-"], cwd=name, input=prompt.encode("utf-8"), check=True, timeout=150)
        return read_json(output)


def discover(topic, host, count, model, jurisdiction=None, recent=()):
    scope = f" Jurisdiction: {jurisdiction}." if jurisdiction else ""
    hints = f" Skip these recent IDs: {', '.join(recent)}." if recent else ""
    prompt = (f"Find up to {count} official maritime legal documents on {host} for: {topic}.{scope}{hints} "
              "Use at most four web lookups. Prefer a publisher list or circular with PDF links. Copy the linked PDF "
              "URL without opening the PDF. In the response, publisher is that direct HTTPS PDF URL, authority is the "
              "issuer name, and landing is the publisher web page URL. Skip candidates without both URLs. "
              "Use the official ID, printed title, year, English country name, ISO jurisdiction, and Library region EU.")
    result = run_finder(model, prompt)
    sources = []
    for source in result["sources"][:count]:
        try:
            doc = source_metadata(source, host)
        except ValueError:
            continue
        if not jurisdiction or doc["jurisdiction"] == jurisdiction:
            sources.append(doc)
    return sources
