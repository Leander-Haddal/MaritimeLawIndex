# All tag matches in the native PDF viewer

1. Prototype saving highlight annotations with the bundled PDF tools and opening the resulting bytes in the browser's existing PDF iframe. Keep the stored original unchanged.
2. Retain whether each matching tag belongs to AND or OR. Find all occurrences in the selected document and convert their text ranges to page coordinates. Use distinct translucent colors and give AND precedence when the same text matches both groups.
3. Generate an annotated copy only while viewing a PDF with matching tags. Reuse the copy for matching page jumps, keep the native page controls, and release temporary resources when the edition or tags change. Keep the original usable if PDF annotation fails.
4. Verify repeated matches on several pages, overlapping tags, color assignment, selectable text, page navigation, and rendering in Chrome and Edge. Verify that removing the tags restores the original asset.
