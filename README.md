# Maritime Law Index

Browse official maritime source editions, read their metadata, and open the original PDFs. The Library is the home page. [Open Maritime Law Index](https://leander-haddal.github.io/MaritimeLawIndex/)

## Use the Library

Browse by region, country, publisher, category, and title. Select an edition for its metadata or original PDF. Select it again to clear the reader.

Type a word or phrase to create a custom tag. Enter adds it to AND by default. Use Add OR tag to match any of several alternatives. Tags search the selectable text of each original PDF, ignoring case. The index counts matching editions and hides folders that contain zero matches. Remove all tags to show every edition.

## Run locally

Use Node.js 22 or newer and Python 3.11 or newer.

```powershell
npm ci
npm run dev
```

Open [the local Library](http://127.0.0.1:4173/MaritimeLawIndex/). See [AGENTS.md](AGENTS.md) for the source import workflow and checks.

## Source coverage

The [coverage table](catalog/inventory/coverage.csv) shows publication and discovery counts by jurisdiction. Individual CSVs in [the inventory](catalog/inventory/) list official IDs, PDF links, and import status. A missing row is a known candidate that has yet to be imported. A jurisdiction without a configured feed still needs a coverage audit.

The EU bulk importer uses the Publications Office's official Cellar feed for shipping and fisheries legislation. Its initial scope is English PDFs under the selected EUR-Lex directory codes. [Cellar knowledge graph](https://op.europa.eu/en/web/cellar/cellar-data/metadata/knowledge-graph)
