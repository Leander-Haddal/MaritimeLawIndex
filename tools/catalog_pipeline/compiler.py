import hashlib
import itertools
import json
import math
import re
from datetime import date
from urllib.parse import quote

from .jobs import check_key
from .tag_rules import VOCABULARY, derived_facts

OPERATORS = {"<", "≤", ">", "≥", "="}
TYPES = {"number", "date", "choice", "flag", "length", "year"}
SEMANTIC_ROLES = {"subject", "criterion", "obligation", "reference", "scope", "definition", "connector"}
MAX_BRANCHES = 256
ORIGINAL_PDF = "original.pdf"
MAX_ASSET_PATH = 190
ASSET_FIELDS = {"libraryRegion": 16, "country": 22, "authority": 26, "category": 24,
                "title": 30, "year": 12, "id": 20}


def compact(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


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


def add_concepts(target, definitions):
    for key, spec in definitions.items():
        if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]*", key) or key in {"constructor", "prototype"}:
            raise ValueError(f"Invalid concept ID: {key}")
        previous = target.get(key)
        if not previous:
            target[key] = spec
            continue
        if (previous.get("type"), previous.get("unit")) != (spec.get("type"), spec.get("unit")):
            raise ValueError(f"Conflicting type or unit for concept {key}")
        if spec.get("aliases") and spec["aliases"] != previous.get("aliases"):
            target[key] = {**previous, "aliases": " ".join(filter(None, [previous.get("aliases"), spec["aliases"]]))}


def validate_fact(assignment, concepts):
    concept = assignment.get("concept")
    if concept not in concepts or not assignment.get("label"):
        raise ValueError(f"Unknown or unlabelled concept: {concept}")
    criterion = assignment.get("criterion")
    if not criterion:
        if concepts[concept].get("type"):
            raise ValueError(f"Missing criterion for {concept}")
        return
    kind = concepts[concept].get("type")
    operator, value = criterion.get("op"), criterion.get("value")
    if kind == "flag":
        if not criterion.get("values") or not set(criterion["values"]) <= {"NO", "foreign"}:
            raise ValueError("Invalid flag values")
        return
    if not kind or operator not in OPERATORS:
        raise ValueError(f"Invalid comparator for {concept}")
    if kind in {"number", "length", "year"} and (type(value) not in {int, float} or not math.isfinite(value)):
        raise ValueError(f"Expected a number for {concept}")
    if kind == "length" and criterion.get("kind", "") not in {"", "L", "LOA"}:
        raise ValueError("Invalid length definition")
    if kind == "choice" and (operator != "=" or not isinstance(value, str) or not value):
        raise ValueError(f"Expected an exact choice for {concept}")
    if kind == "date" and (not isinstance(value, str) or date.fromisoformat(value).isoformat() != value):
        raise ValueError(f"Expected an ISO date for {concept}")


def validate_term(term, passages):
    if "options" in term:
        if len(term["options"]) < 2:
            raise ValueError("An OR group needs at least two alternatives")
        for option in term["options"]:
            validate_term(option, passages)
    else:
        source = passages.get(term.get("proof"), {})
        if not term.get("text") or term["text"] not in source.get("text", ""):
            raise ValueError(f"Logic phrase lacks exact PDF evidence: {term.get('text')!r}")


def term_paths(term):
    if "options" in term:
        return list(itertools.chain.from_iterable(map(term_paths, term["options"])))
    return [term]


def paths(groups):
    groups = [term_paths(term) for term in groups]
    if math.prod(map(len, groups)) > MAX_BRANCHES:
        raise ValueError(f"Split the rule into smaller groups of at most {MAX_BRANCHES} paths")
    return list(itertools.product(*groups))


def compile_tags(record, logic, passages, concepts):
    tags = {}

    def add(assignment, path=None, conditions=()):
        validate_fact(assignment, concepts)
        if not set(assignment["proofs"]) <= passages.keys():
            raise ValueError(f"Tag evidence missing in {record['id']}")
        key = compact([assignment.get(field) for field in ("concept", "label", "role", "criterion")])
        combined = tags.setdefault(key, {**assignment, "proofs": list(assignment["proofs"])})
        combined["proofs"] = list(dict.fromkeys([*combined["proofs"], *assignment["proofs"]]))
        if path is not None:
            combined.setdefault("paths", [])
            if path not in combined["paths"]:
                combined["paths"].append(path)
            if conditions:
                summary = " AND ".join(conditions)
                origins = combined.setdefault("conditions", [])
                if summary not in origins:
                    origins.append(summary)

    def term_tags(term, role, path=None, conditions=()):
        proof = term["proof"]
        for item in [*term.get("facts", []), *derived_facts(term["text"], role)]:
            add({**item, "role": role, "proofs": [proof], "origin": "Logic map"}, path, conditions)

    for assignment in record.get("tags", []):
        add(assignment)
    count = 0
    for term in logic.get("scope", []):
        validate_term(term, passages)
        term_tags(term, "Scope")
    for rules, classification in ((logic.get("rules", []), False), (logic.get("classifications", []), True)):
        for rule in rules:
            when, unless, refs = (rule.get(field, []) for field in ("when", "unless", "refs"))
            then = rule.get("thenNot", rule.get("then", []))
            if not then or ("then" in rule and "thenNot" in rule):
                raise ValueError(f"Rule needs one outcome polarity in {record['id']}")
            for term in [*when, *unless, *then, *refs]:
                validate_term(term, passages)
            active_paths = paths(when)
            exception_paths = paths(unless) if unless else []
            if count + len(active_paths) * (1 + len(exception_paths)) > MAX_BRANCHES:
                raise ValueError(f"Too many conditional paths in {record['id']}")
            for active in active_paths:
                count += 1
                path = str(count)
                conditions = [term["text"] for term in active]
                if unless:
                    conditions.append("Unless " + " AND ".join(
                        "(" + " OR ".join(option["text"] for option in term_paths(group)) + ")" for group in unless))
                for term in active:
                    term_tags(term, "Condition", path, conditions)
                outcome = "Exclusion" if "thenNot" in rule else "Definition" if classification else "Requirement"
                for term in then:
                    term_tags(term, outcome, path, conditions)
                for term in refs:
                    term_tags(term, "Reference", path, conditions)
                for exception in exception_paths:
                    count += 1
                    blocked = str(count)
                    details = [term["text"] for term in [*active, *exception]]
                    for term in active:
                        term_tags(term, "Condition", blocked, details)
                    for term in exception:
                        term_tags(term, "Exception", blocked, details)
    return list(tags.values())


def compile_catalog(base_concepts, editions):
    compiled = {name: {} for name in ("documents", "passages", "logic", "semantic")}
    concepts = {**base_concepts}
    add_concepts(concepts, VOCABULARY)
    compiled.update(concepts=concepts, provisions=[])
    identities = {field: set() for field in ("id", "sha256", "filename")}
    folders = set()
    for key, edition in editions.items():
        check_key(key)
        add_concepts(concepts, edition.get("concepts", {}))
        doc = dict(edition["document"])
        for field, seen in identities.items():
            if doc[field] in seen:
                raise ValueError(f"Duplicate edition {field}: {doc[field]}")
            seen.add(doc[field])
        if path_segment(doc["filename"]) != doc["filename"]:
            raise ValueError(f"Unsafe PDF filename: {doc['filename']}")
        parts = asset_parts(doc)
        folder_key = tuple(part.casefold() for part in parts)
        if folder_key in folders:
            raise ValueError(f"Duplicate asset folder: {doc['id']}")
        folders.add(folder_key)
        check_asset_path(*parts, ORIGINAL_PDF)
        doc["assetFolder"] = "/".join(map(url_part, parts))
        doc["pdf"] = doc["assetFolder"] + "/" + ORIGINAL_PDF
        compiled["documents"][key] = doc
        compiled["logic"][key] = edition["logic"]
        compiled["semantic"][key] = edition["semantic"]
        for proof_id, proof in edition["passages"].items():
            if proof_id in compiled["passages"] or proof.get("doc", key) != key:
                raise ValueError(f"Duplicate or misplaced evidence: {proof_id}")
            image = proof.get("image") or f"{proof['page']}.webp"
            if path_segment(image) != image:
                raise ValueError(f"Unsafe evidence filename: {image}")
            check_asset_path(*parts, "evidence", image)
            compiled["passages"][proof_id] = {**proof, "doc": key, "image": image}

    proof_data = compiled["passages"]
    ids = set()
    for key, edition in editions.items():
        if not edition["provisions"]:
            raise ValueError(f"Edition has no mapped passages: {key}")
        for record in edition["provisions"]:
            check_key(record["id"])
            passage = record["passage"]
            if record["id"] in ids or proof_data.get(passage, {}).get("doc") != key:
                raise ValueError(f"Duplicate provision or missing evidence: {record['id']}")
            ids.add(record["id"])
            logic = edition["logic"][passage]
            if not logic.get("rules") and not logic.get("classifications"):
                raise ValueError(f"Missing logic in {record['id']}")
            if not edition["semantic"][passage]:
                raise ValueError(f"Missing semantic roles in {record['id']}")
            tags = compile_tags(record, logic, proof_data, concepts)
            compiled["provisions"].append({**record, "doc": key, "tags": tags})
    return compiled


def import_mapping(key, doc, layout, mapping):
    concepts = {}
    for entry in mapping["concepts"]:
        concept_id, kind = entry["id"], entry["type"]
        if kind not in TYPES | {""} or not entry["name"].strip():
            raise ValueError(f"Invalid concept definition: {concept_id}")
        definition = {"name": entry["name"], "aliases": entry["aliases"]}
        if kind:
            definition["type"] = kind
        if entry["unit"]:
            definition["unit"] = entry["unit"]
        add_concepts(concepts, {concept_id: definition})

    source = {**doc, "filename": key + ".pdf", "publisherName": doc["authority"], "short": doc["title"], "edition": doc["id"]}
    edition = {"document": source, "concepts": concepts, "passages": {}, "provisions": [],
               "logic": {}, "semantic": {}, "coverage": mapping["coverage"]}
    seen = set()
    for index, entry in enumerate(mapping["provisions"], 1):
        proof_id = f"{key}-{index}"
        number, first, last = (entry[field] for field in ("page", "firstLine", "lastLine"))
        if not 1 <= number <= len(layout):
            raise ValueError(f"Invalid PDF page for {entry['citation']}")
        page = layout[number - 1]
        if not 1 <= first <= last <= len(page["lines"]):
            raise ValueError(f"Invalid PDF line range for {entry['citation']}")
        lines = page["lines"][first - 1:last]
        transcript = " ".join(line["text"] for line in lines)
        text = " ".join(entry["quote"].split())
        if not entry["citation"].strip() or not entry["title"].strip() or not entry["topic"].strip():
            raise ValueError("Every provision needs a citation, title and topic")
        if not text or text not in transcript:
            raise ValueError(f"Quote differs from PDF wording in {entry['citation']}")
        if (number, text) in seen:
            raise ValueError(f"Duplicate PDF excerpt in {entry['citation']}")
        seen.add((number, text))
        start = transcript.index(text)
        end = start + len(text)
        offset, boxes = 0, []
        for line in lines:
            if offset < end and offset + len(line["text"]) > start:
                boxes.append(line["box"])
            offset += len(line["text"]) + 1
        edition["passages"][proof_id] = {"doc": key, "page": number, "citation": entry["citation"],
                                         "text": text, "size": page["size"], "boxes": boxes}

        def term(raw):
            phrase = " ".join(raw["phrase"].split())
            if not phrase or phrase not in text:
                raise ValueError(f"Logic term differs from source in {entry['citation']}: {phrase}")
            facts = []
            for item in raw["facts"]:
                operator = {"<=": "≤", ">=": "≥"}.get(item["op"], item["op"])
                value = item["value"]
                tag = {"concept": item["concept"], "label": item["label"]}
                if item["concept"] == "flag" and value in {"NO", "foreign"}:
                    tag["criterion"] = {"values": [value]}
                elif value is not None:
                    tag["criterion"] = {"op": operator, "value": value}
                    if item["kind"]:
                        tag["criterion"]["kind"] = item["kind"]
                elif operator or item["kind"]:
                    raise ValueError("A comparison needs a value")
                facts.append(tag)
            return {"text": phrase, "proof": proof_id, "facts": facts}

        def groups(raw):
            result = []
            for group in raw:
                options = list(map(term, group["alternatives"]))
                if not options:
                    raise ValueError("An AND group needs at least one term")
                result.append(options[0] if len(options) == 1 else {"options": options})
            return result

        rules = [{"when": groups(rule["when"]), "unless": groups(rule["unless"]),
                  ("thenNot" if rule["negative"] else "then"): list(map(term, rule["outcomes"])),
                  "refs": list(map(term, rule["references"]))} for rule in entry["rules"]]
        if not rules:
            raise ValueError(f"Rule mapping missing in {entry['citation']}")
        edition["logic"][proof_id] = {"rules": rules}
        cursor, steps = 0, []
        for part in entry["semantic"]:
            phrase = " ".join(part["phrase"].split())
            at = text.find(phrase, cursor)
            if not phrase or at < 0 or part["role"] not in SEMANTIC_ROLES:
                raise ValueError(f"Invalid semantic phrase in {entry['citation']}: {phrase}")
            steps.append([part["role"], phrase, proof_id])
            cursor = at + len(phrase)
        if not steps:
            raise ValueError(f"Semantic mapping missing in {entry['citation']}")
        edition["semantic"][proof_id] = [["Source wording", steps]]
        edition["provisions"].append({"id": proof_id, "doc": key, "section": index, "paragraph": 1,
                                       "cite": entry["citation"], "title": entry["title"], "topic": entry["topic"],
                                       "passage": proof_id})
    return edition
