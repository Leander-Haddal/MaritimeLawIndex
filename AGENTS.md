# Maritime Law Index

Maritime Law Index is a Library of official maritime source editions and their original PDFs. The Library lives at `site/index.html`. Preserve existing code comments unless asked to change them. Write a detailed plan under `docs/plans/` for complex changes. Suggest splitting files when their complexity makes maintenance difficult.

## Source editions

`catalog/editions/` contains one metadata record per edition. The import pipeline generates `site/js/source-catalog.js` from those records. Each source stores its PDF as `original.pdf` under `site/assets/<region>/<country>/<publisher>/<category>/<title>/<year>/<source ID>/`. The pipeline shortens long folder names for Windows. Preserve the printed title, original filename, and official publisher URL. Show the documented publication and effective dates when available.

The Library uses custom AND and OR tags to filter by the selectable text of the original PDFs. `npm run index:text` extracts the text once, caches it locally by PDF hash, and generates the static text index. The browser uses that index and can read PDFs directly for newly published editions. The Library tree counts matching editions throughout each folder's subtree.

## Import sources

Use Node.js 22 or newer and Python 3.11 or newer. Run `npm ci` once, then `npm run dev`. The site runs at [localhost](http://127.0.0.1:4173/MaritimeLawIndex/).

Use the official feed for bulk EU discovery. Harvest checkpoints are stored under `.work/catalog/`. Downloads use bounded concurrency, and publication rebuilds the catalog once per successful batch. The `--target` value is the total number of published Library editions. Use `--refresh` for a new metadata snapshot and `--retry-failed` to retry earlier download failures.

```powershell
python tools/catalog.py harvest --target 1000
python tools/catalog.py inventory
npm run index:text
```

The CSVs under `catalog/inventory/` track published, missing, staged, failed, and duplicate candidates by jurisdiction. `coverage.csv` records the configured discovery scope. Its counts describe the inventory, and countries without feeds still need research. Add a jurisdiction to `catalog/jurisdictions.json` when expanding the inventory.

Use the finder agent for gaps outside an official feed. It runs in an isolated directory with a short metadata-only job through a signed-in Codex CLI. The default model is GPT-6 Luna. Use `--finder` to override the model, `--host` to select the publisher, and `--jurisdiction` to set the country. The default publisher host is `www.sdir.no` for Norway. The pipeline checks normalized official IDs and PDF URLs before download and SHA-256 afterward. The finder receives only a short list of recent candidates and stops after two passes without new results.

The finder returns a `sources` array using `FINDER_SCHEMA` in `tools/catalog_pipeline/contracts.py`. Each candidate identifies the edition and provides its printed title, verified year, official landing page, and direct PDF URL. The Python pipeline validates the original, records its SHA-256 and page count, and stages the source under `.work/catalog/jobs/`.

```powershell
python tools/catalog.py run "chart equipment rules for cargo ships" --count 1
python tools/catalog.py publish <source-key>
```

Use `run --publish` to publish successfully prepared sources in the same command. Use `find` and `prepare` to run the stages individually. `prepare --pdf` accepts an existing original for a single candidate. `remove <source-key>` archives an edition and rebuilds the catalog. Rebuild the text index after a group of catalog changes.

```powershell
python tools/catalog.py find "chart equipment" --output .work/catalog/found.json
python tools/catalog.py prepare .work/catalog/found.json
python tools/catalog.py build --check
python -m unittest discover -s tests -p '*_test.py'
npm run check
npm run test:browser
```

Run the browser checks while the dev server is running. Set `BROWSER_PATH` to an Edge or Chromium executable if the test runner cannot find one.
