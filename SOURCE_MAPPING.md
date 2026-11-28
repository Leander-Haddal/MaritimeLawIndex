# Mapping a provision

Use the three Norwegian editions in the Library as worked examples. Each tag assignment points to the exact wording that supports it. The original edition, its page images, the provision and its evidence are connected by stable IDs.

| Record | Where it lives | What it identifies |
| --- | --- | --- |
| Source edition | `sourceDocuments` in [source-data.js](site/js/source-data.js) | Official title, issuer, jurisdiction, edition year, known publication and effective dates, publisher URL, original PDF, page count and SHA-256 |
| Evidence passage | `sourcePassages` in the same file | Edition ID, printed citation, one-based physical PDF page, original-language quote and one or more highlight rectangles |
| Provision and tag assignments | [collection.js](site/js/collection.js) | Edition, section and paragraph, title, main passage, controlled concepts, legal roles, values and proof IDs |
| Logic and semantic roles | [library-rules.js](site/js/library-rules.js) and [library-annotations.js](site/js/library-annotations.js) | Conditions, alternatives, outcomes, qualifications and references, plus the exact phrases that support them |

## Work from the original edition

1. Identify the exact edition. Save its publisher PDF in `site/pdf/` and record its digest. Keep the date of issue, publication, commencement, and vessel construction distinct. Record a date only when the source supports its meaning.
2. Identify the citable unit. Include its main passage and any applicable definitions, exceptions, commencement clauses or amendments. Follow references to the governing edition and provision.
3. Save the source page image in `site/assets/`. Record rectangles as `[left, top, right, bottom]` in PDF points measured from the top left. The existing images use `<document ID>-<physical page>.webp`. A passage can specify its page dimensions and image filename when they differ from the examples.
4. Assign a stable concept and legal role to each supported fact. Preserve the comparator, unit, date precision and measurement definition. For an inherited claim, record its origin and point to the wording in the governing provision. Use separate evidence passages for independent claims, including source metadata.
5. Represent alternatives and exceptions explicitly in the logic map. Preserve the original wording in the semantic view. Check that the card opens its provision evidence, each tag opens its own proof, and each original link lands on the correct page.

## Worked example

For cargo regulation § 58(1), the provision passage is `small`. The tag “LOA < 15 m” points to `loaSmall` on PDF page 16. The Norwegian flag scope comes from `national` in § 1(1). The regulatory length limit has its own proof and measurement definition. The source jurisdiction, a vessel’s flag and the waters it visits are separate facts.

## Coverage

Run `npm run check` and `npm test` after editing the records. The checks detect an untagged mapped provision, missing proofs, invalid rectangles, missing image files and changed PDF bytes. To establish whole-document coverage, reconcile the edition’s complete list of provisions, schedules and amendments against the mapped IDs. The current seven provisions are examples of partial coverage.
