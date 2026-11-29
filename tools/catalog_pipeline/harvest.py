import json
import time
from concurrent.futures import ThreadPoolExecutor
from itertools import islice
from urllib.error import HTTPError, URLError

from .cellar import HOSTS, load_cellar
from .identity import SourceIndex
from .jobs import DuplicatePdf, read_json, prepare_job
from .repository import atomic_write, publish_many, read_editions


def harvest_state(root):
    return root / ".work" / "catalog" / "cellar-status.json"


def stage_source(root, source, known_hashes):
    for attempt in range(3):
        try:
            job = prepare_job(root, source, HOSTS, known_hashes=known_hashes)
            return job.name, read_json(job / "source.json"), None
        except DuplicatePdf as error:
            return None, None, {"status": "duplicate", "detail": str(error)}
        except HTTPError as error:
            message = f"HTTP {error.code}"
            if error.code not in {429, 500, 502, 503, 504}:
                break
            delay = error.headers.get("Retry-After", str(2 ** attempt))
            delay = min(30, int(delay)) if delay.isdigit() else 2 ** attempt
        except (TimeoutError, URLError) as error:
            message = str(error)
            delay = 2 ** attempt
        except (ValueError, KeyError, OSError) as error:
            message = str(error)
            break
        if attempt < 2:
            time.sleep(delay)
    return None, None, {"status": "failed", "detail": message}


def harvest_cellar(root, target, workers, *, refresh=False, retry_failed=False):
    editions = read_editions(root)
    index = SourceIndex(editions)
    sources = load_cellar(root, refresh=refresh)
    path = harvest_state(root)
    state = read_json(path) if path.is_file() else {}
    pending = iter(source for source in sources if not index.duplicate(source)
                   and (source["id"] not in state or (retry_failed and state[source["id"]]["status"] == "failed")))
    published = len(editions)
    print(f"Cellar candidates: {len(sources)}. Library: {published}. Target: {target}.", flush=True)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        while published < target:
            batch = list(islice(pending, min(80, target - published)))
            if not batch:
                break
            keys = []
            failed = 0
            known_hashes = frozenset(index.hashes)
            results = pool.map(lambda source: stage_source(root, source, known_hashes), batch)
            for source, (key, doc, rejection) in zip(batch, results):
                identifier = source["id"]
                if rejection:
                    state[identifier] = rejection
                    failed += rejection["status"] == "failed"
                elif reason := index.duplicate(doc):
                    state[identifier] = {"status": "duplicate", "detail": reason}
                else:
                    keys.append(key)
                    index.add(doc, key)
                    state.pop(identifier, None)
            if keys:
                published = len(publish_many(root, keys)["documents"])
            atomic_write(path, json.dumps(state, ensure_ascii=False, indent=2) + "\n")
            print(f"Published {published}/{target}; added {len(keys)}, failed {failed}, skipped {len(batch) - len(keys) - failed}.", flush=True)
    return published
