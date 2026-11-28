# Maritime Law Index

A static maritime provision browser. Search opens at the homepage. Select a provision to see its source, a tag to see its evidence, or a provision title to open the original PDF. The Library groups editions by issuer, category, title and year. Compare is reserved for future use.

The included examples cover seven provisions from three Norwegian editions. [Source mapping guide](SOURCE_MAPPING.md)

## Run locally

Use Node.js 22 or later. Run `npm ci`, then `npm run dev`. [Open the local site](http://127.0.0.1:4173/Vendanor/)

## Project files

| Path | Contents |
| --- | --- |
| `site/` | The complete public website, with Search, Compare and Library as HTML entry points |
| `site/js/` and `site/css/` | Application code, source records and styles |
| `site/pdf/` and `site/assets/` | Original editions and page images used for evidence |
| `site/vendor/` | The PDF reader and its bundled resources and licences |
| `tools/` and `tests/` | Local server, source checks, unit tests and browser tests |

## Verify and publish

Run `npm run check` to validate original PDF hashes, evidence coordinates, tag references and local page links. Run `npm test` for filtering and mapping tests. With the local server running, use `npm run test:browser` to exercise desktop, tablet and phone layouts in Edge or Chromium. Set `BROWSER_PATH` to use a specific browser executable.

The manual GitHub Pages workflow tests the site and publishes the contents of `site/`.
