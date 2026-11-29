# Drag and drop Library tags

1. Add a grip to each tag. Use pointer events for mouse and touch, mark the target group and insertion point, and cancel a drag outside the groups. Keep the tag's PDF jump and remove buttons separate from its grip.
2. Use the visible chip order as the group order. Moving a chip changes the AND or OR filter and refreshes the index and PDF highlights. If the destination already contains that tag, keep its existing chip and remove the duplicate. Treat reordering within a group as a visual move.
3. Let keyboard users activate the grip to switch groups and press Left or Right to reorder. Keep focus on the moved tag and announce the result.
4. Verify desktop drag, touch drag, ordering, duplicate handling, filter results, and the existing PDF tag actions.

## Whole-tag dragging and PDF opening

1. Put the grip and label in one focusable drag surface and accept drags from the entire chip outside its remove button. Leave pointer clicks on the tag inactive. Preserve the keyboard shortcuts for moving tags.
2. Remove selection-dependent tag buttons and the first-match page tracking used to jump to those matches. Open both the highlighted PDF and its fallback at the beginning. Keep page-specific navigation from the Tags tab when the reader chooses a numbered page.
3. Verify that mouse and touch drags can start on the label, clicking the tag leaves the active view and URL alone, and a search match later in a PDF still opens the document at the beginning. Run the existing highlight and explicit page-link checks.
