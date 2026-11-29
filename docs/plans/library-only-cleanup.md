# Library-only cleanup

1. Serve the Library at the site root. Remove the Search and Compare interfaces and navigation. Keep the former Library URL as a redirect that carries the query string and edition fragment forward.
2. Keep the Library index, custom PDF text tags, edition metadata, and original PDF reader. Limit the reader to Info and Original PDF. Preserve edition selection, refresh, and PDF links. Remove client code and styles used only by the retired views.
3. Preserve the original PDF bytes, edition keys, filenames, and asset paths. Reduce the edition records and generated catalog to source metadata. Remove checked-in mapping and evidence artifacts, derived tag data, and their tooling.
4. Keep discovery as the only agent job. Prepare a source by validating the original PDF, confirming it has selectable text, and recording its hash and page count. Publish the staged source directly. Keep duplicate checks, locking, rollback, and edition removal. Allow existing staged originals and metadata to be published without their earlier mapping files.
5. Update the README, project instructions, verification scripts, and deployment checks. Verify a local prepare, publish, rebuild, and removal cycle in a temporary catalog. Verify the original PDF hashes, reader links, and custom tag filtering against the Library at the site root.
