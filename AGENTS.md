# Maritime Law Index

Maritime Law Index presents source editions, their original PDFs, evidence clips, semantic roles, and legal rules. Search can show individual provisions or sources. A search result refers to mapped wording and its conditions in a particular edition.

## Jobs

| Job | Owner | Input | Output |
| --- | --- | --- | --- |
| Layout and styling | Project maintainer | User’s interface requirements | Shared interface code and styles |
| Source discovery | GPT‑6 Luna by default | Topic and official publisher | Candidate titles, identifiers, years, original PDF URLs, and publisher page URLs |
| Source mapping | GPT‑5.6 Luna | Extracted PDF text with numbered pages and lines | Evidence-backed rules, semantic phrases, and typed facts attached to rule terms |
| Import and indexing | Python pipeline | Finder and mapper outputs | Validated edition files, evidence images, Library maps, and Search data |

The finder and mapper return structured data. The pipeline derives source keys and filenames, places assets, connects maps to evidence, and rebuilds the site catalog. The layout and styling job owns the shared HTML, CSS, and interface behavior. Keep code comments as written unless asked to change them.

## Run the project

Use Node.js 22 or newer and Python 3.11 or newer. Run `npm ci` once, then `npm run dev`. The site runs at [localhost](http://127.0.0.1:4173/MaritimeLawIndex/). Assign `BROWSER_PATH` to an Edge or Chromium executable if the pipeline cannot find one for evidence rendering.

Use a signed-in Codex CLI with access to the configured models to run the two agent jobs from Python. The finder uses live web search. The mapper receives numbered PDF text. Both run with read-only tool permissions and return JSON. Model names can be overridden with `--finder` and `--mapper`. [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive)

```powershell
python tools/catalog.py run "chart equipment rules for cargo ships" --count 1
python tools/catalog.py publish <source-key>
```

`run` stages the candidates and mappings under `.work/catalog/jobs/` and prints their keys. Add `--publish` to publish each mapping that passes validation in the same run. `find`, `prepare`, and `map` expose the individual steps when a job needs to be resumed. `prepare` also accepts an existing original with `--pdf`. `remove <source-key>` archives the edition and its assets locally, then rebuilds the catalog.

```powershell
python tools/catalog.py find "chart equipment" --output .work/catalog/found.json
python tools/catalog.py prepare .work/catalog/found.json
python tools/catalog.py map <source-key>
python tools/catalog.py build --check
npm run check
npm test
python -m unittest discover -s tests -p '*_test.py'
npm run test:browser
```

`catalog/editions/` contains the reviewed edition records. `catalog/concepts.json` defines reusable concepts. The pipeline reads those files and writes `site/js/source-catalog.js`, along with the per-edition maps under `site/assets/<region>/<country>/<issuer>/<category>/<title>/<year>/<source ID>/`. It shortens long folder names for Windows checkouts. Each edition stores its PDF as `original.pdf`. `logic/` and `semantic/` hold the maps and `evidence/` holds page images named by PDF page number. The Library displays the full titles and original filenames from the edition records. Search and Library load the same static catalog. Add and remove sources through the pipeline. Shared interface changes belong in `site/`.

## Finder contract

Return `{"sources":[...]}` using `FINDER_SCHEMA` in `tools/catalog_pipeline/contracts.py`. Identify the edition and printed title, provide the official landing and direct PDF URLs, and use verified source metadata. The default host is `www.sdir.no`. The pipeline handles downloading, verifies the PDF signature, computes its hash and physical page count, and produces the mapper input. Use a short display title and preserve the printed title separately.

## Mapping contract

Follow `MAPPER_SCHEMA` in `tools/catalog_pipeline/contracts.py`. Use exact excerpts from numbered PDF lines. Give every mapped provision a citation, title, topic, physical page, line range, quote, logic rules, and ordered semantic phrases. Report gaps in `coverage`. The pipeline derives IDs, evidence rectangles, and image filenames.

- A rule’s `when` and `unless` lists join their groups with AND. Each `alternatives` group joins its terms with OR. An empty `when` is unconditional. Preserve express exclusions as negative outcomes.
- Attach each fact to the exact logic phrase that supports it. Reuse concept IDs, and define new concepts with a stable type and unit. Use a blank comparator and `null` value for a qualitative fact. Use numbers or ISO dates for typed facts. The `length` concept uses metres and distinguishes regulatory `L` and `LOA` when the source specifies the definition.
- The importer checks that the quote and every mapped phrase occur in the extracted wording, and checks the order of semantic phrases. Preserve exceptions and references. Keep actual publication and effective dates distinct from a document’s issue date.

## Conditional tags

The compiler generates tags from rule conditions, outcomes, exclusions, exceptions, definitions, and references. It combines explicit mapper facts with the deterministic vocabulary in `tools/catalog_pipeline/tag_rules.py`. When a user combines filters within one provision, the chosen tags must share a compatible rule branch. Source results can combine tags from separate provisions. A tag’s evidence panel shows its original PDF excerpt and rule conditions.

The current Library contains ten official Sjøfartsdirektoratet PDFs and 45 selected mapped passages. PDF originals remain available in the Library, with source links on each edition. The optional offline draft mapper is `npm run map:laws -- site/assets`.

## Implementation plan

1. Consolidate the current editions into individual data records. Generate the static site catalog from those records and replace the Library’s per-source script registrations with a single stable catalog import.
2. Build the Python commands for discovering a source, downloading and extracting the PDF, handing numbered text to the mapper, validating its returned excerpts, rendering evidence images, and publishing or removing an edition.
3. Compile tags from sourced facts in logic conditions, outcomes, exceptions, and references. Supplement those facts with deterministic tags for recognized maritime quantities and concepts. Attach each conditional tag to the rule branches that support it.
4. Require compatible branches when two selected tags depend on the same provision. Allow a source to match across separate provisions. Show the supporting wording and conditions when a tag opens its evidence.
5. Verify the importer on an edition in a temporary workspace and run the content, unit, and browser checks. Record the workflow and agent contracts in this file.
