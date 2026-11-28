import copy
import sys
import unittest
from pathlib import Path
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))

from catalog_pipeline.compiler import MAX_ASSET_PATH, asset_parts, compile_catalog, import_mapping, windows_length


class CatalogPipelineTest(unittest.TestCase):
    def setUp(self):
        text = "Papirkart eller ECDIS må være tilgjengelig, med unntak ved lagring."
        self.doc = {"id": "TEST-1", "title": "Navigation sample", "year": 2026, "country": "Norway",
                    "libraryRegion": "EU", "authority": "Example authority", "category": "Testing", "sha256": "0" * 64}
        self.layout = [{"number": 1, "size": [600, 800], "lines": [{"text": text, "box": [10, 10, 100, 20]}]}]
        self.mapping = {"concepts": [], "coverage": "One passage", "provisions": [{
            "citation": "§ 1", "title": "Navigation charts", "topic": "Navigation", "page": 1,
            "firstLine": 1, "lastLine": 1, "quote": text,
            "semantic": [{"role": "subject", "phrase": "Papirkart eller ECDIS"},
                         {"role": "obligation", "phrase": "må være tilgjengelig"}],
            "rules": [{"when": [{"alternatives": [{"phrase": "Papirkart", "facts": []}, {"phrase": "ECDIS", "facts": []}]}],
                       "unless": [{"alternatives": [{"phrase": "ved lagring", "facts": []}]}],
                       "outcomes": [{"phrase": "må være tilgjengelig", "facts": []}], "negative": False, "references": []}],
        }]}

    def test_or_choices_and_exceptions_keep_separate_paths(self):
        edition = import_mapping("test-1", self.doc, self.layout, self.mapping)
        data = compile_catalog({}, {"test-1": edition})
        tags = {tag["concept"]: tag for tag in data["provisions"][0]["tags"]}
        self.assertTrue(set(tags["paperCharts"]["paths"]).isdisjoint(tags["ecdis"]["paths"]))
        self.assertTrue(set(tags["ruleException"]["paths"]).isdisjoint(tags["ruleOutcome"]["paths"]))
        self.assertTrue(set(tags["paperCharts"]["paths"]) & set(tags["ruleOutcome"]["paths"]))
        self.assertIn("Unless (ved lagring)", tags["ruleOutcome"]["conditions"][0])

    def test_placeholders_and_misquoted_terms_are_rejected(self):
        for field, value, reason in (("quote", "Placeholder title", "Quote differs"),
                                      ("firstLine", 99, "Invalid PDF line range")):
            mapping = copy.deepcopy(self.mapping)
            mapping["provisions"][0][field] = value
            with self.assertRaisesRegex(ValueError, reason):
                import_mapping("test-1", self.doc, self.layout, mapping)
        mapping = copy.deepcopy(self.mapping)
        mapping["provisions"][0]["rules"][0]["outcomes"][0]["phrase"] = "Invented wording"
        with self.assertRaisesRegex(ValueError, "Logic term differs"):
            import_mapping("test-1", self.doc, self.layout, mapping)

    def test_long_source_names_produce_short_windows_asset_paths(self):
        doc = {**self.doc, **dict.fromkeys(("id", "title", "country", "libraryRegion", "authority", "category"), "Sjø🚢" * 60)}
        edition = import_mapping("test-1", doc, self.layout, self.mapping)
        edition["document"]["filename"] = "long-source-" * 15 + ".pdf"
        data = compile_catalog({}, {"test-1": edition})
        source = data["documents"]["test-1"]
        proof = data["passages"]["test-1-1"]
        for path in (source["pdf"], source["assetFolder"] + "/evidence/" + proof["image"]):
            self.assertLessEqual(windows_length("site/" + unquote(path)), MAX_ASSET_PATH)
        self.assertTrue(source["pdf"].endswith("/original.pdf"))
        self.assertEqual(proof["image"], "1.webp")
        self.assertEqual(source["title"], doc["title"])
        self.assertEqual(source["filename"], edition["document"]["filename"])
        self.assertNotEqual(asset_parts(doc), asset_parts({**doc, "title": doc["title"] + " different"}))
