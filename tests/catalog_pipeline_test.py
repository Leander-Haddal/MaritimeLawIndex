import sys
import unittest
from pathlib import Path
from urllib.parse import unquote
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from catalog_pipeline.compiler import MAX_ASSET_PATH, asset_parts, compile_catalog, windows_length
from catalog_pipeline.cellar import cellar_sources
from catalog_pipeline.finder import find_new_sources
from catalog_pipeline.identity import SourceIndex
from catalog_pipeline.jobs import prepare_job, staged_directory
from catalog_pipeline.repository import asset_directory, build, publish, read_editions, remove


class CatalogPipelineTest(unittest.TestCase):
    def setUp(self):
        self.doc = read_editions(ROOT)["sjokart"]["document"]
        self.pdf = asset_directory(ROOT, self.doc) / "original.pdf"

    def test_long_source_names_produce_short_windows_asset_paths(self):
        long_name = "Sj\u00f8\U0001f6a2" * 60
        doc = {**self.doc, **dict.fromkeys(("id", "title", "country", "libraryRegion", "authority", "category"), long_name)}
        source = compile_catalog({"test-1": {"document": doc}})["documents"]["test-1"]
        self.assertLessEqual(windows_length("site/" + unquote(source["pdf"])), MAX_ASSET_PATH)
        self.assertTrue(source["pdf"].endswith("/original.pdf"))
        self.assertEqual(source["title"], doc["title"])
        self.assertEqual(source["filename"], doc["filename"])
        self.assertNotEqual(asset_parts(doc), asset_parts({**doc, "title": doc["title"] + " different"}))

    def test_duplicate_pdf_content_is_rejected(self):
        other = {**self.doc, "id": "TEST-2", "filename": "test-2.pdf"}
        with self.assertRaisesRegex(ValueError, "Duplicate edition sha256"):
            compile_catalog({"test-1": {"document": self.doc}, "test-2": {"document": other}})

    def test_prepare_publish_verify_and_remove_original_pdf(self):
        candidate = {**self.doc, "id": "TEST-1", "landing": "https://www.sdir.no/"}
        with staged_directory(ROOT / ".work") as root:
            job = prepare_job(root, candidate, "www.sdir.no", self.pdf)
            self.assertEqual({path.name for path in job.iterdir()}, {"source.json", "source.pdf"})
            compiled = publish(root, job.name)
            doc = compiled["documents"][job.name]
            folder = asset_directory(root, doc)
            self.assertEqual(doc["pages"], self.doc["pages"])
            self.assertEqual({path.name for path in folder.iterdir()}, {"original.pdf"})
            self.assertEqual((folder / "original.pdf").read_bytes(), self.pdf.read_bytes())
            self.assertEqual(build(root, check=True), compiled)
            self.assertEqual(publish(root, job.name), compiled)
            archive = remove(root, job.name)
            self.assertEqual(build(root, check=True), {"documents": {}})
            self.assertEqual((archive / "assets" / "original.pdf").read_bytes(), self.pdf.read_bytes())

    def test_duplicate_lookup_normalizes_country_ids_and_pdf_urls(self):
        doc = {**self.doc, "publisher": "https://www.sdir.no/get?lang=no&id=42"}
        index = SourceIndex({"test-1": {"document": doc}})
        self.assertEqual(index.duplicate({**doc, "id": doc["id"].lower().replace("-", " ")}), "official ID")
        other = {**doc, "id": "TEST-2", "publisher": "https://sdir.no/get?id=42&lang=no#page=1"}
        self.assertEqual(index.duplicate(other), "PDF URL")
        self.assertEqual(index.duplicate({**other, "publisher": "https://sdir.no/other.pdf"}), "PDF hash")
        self.assertEqual(index.duplicate({**other, "publisher": "https://sdir.no/other.pdf", "sha256": "a" * 64}), "")

    def test_finder_stops_after_two_duplicate_only_passes(self):
        editions = {"test-1": {"document": self.doc}}
        with patch("catalog_pipeline.finder.discover", return_value=[self.doc]) as search:
            found = find_new_sources(editions, "test topic", "www.sdir.no", 100, "test-model", "NO")
        self.assertEqual(found, [])
        self.assertEqual(search.call_count, 2)
        self.assertTrue(all(call.args[2] <= 12 for call in search.call_args_list))

    def test_cellar_deduplicates_classifications_and_preserves_official_pdf(self):
        def row(code):
            fields = {"id": "32019R1239", "title": "Regulation (EU) 2019/1239 of the European Parliament",
                      "code": f"http://publications.europa.eu/resource/authority/dir-eu-legal-act/{code}",
                      "item": "http://publications.europa.eu/resource/cellar/some-id/DOC_1"}
            return {key: {"value": value} for key, value in fields.items()}

        documents = cellar_sources({"results": {"bindings": [row("0410"), row("073040")]}})
        self.assertEqual(len(documents), 1)
        self.assertEqual(documents[0]["directoryCode"], "073040")
        self.assertEqual(documents[0]["category"], "Shipping")
        self.assertEqual(documents[0]["publisher"], "https://publications.europa.eu/resource/cellar/some-id/DOC_1")
