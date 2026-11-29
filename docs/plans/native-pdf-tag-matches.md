# Native PDF tag matches

1. Test Chrome and Edge with encoded PDF text fragments and page links. Keep the original PDF iframe and native controls.
2. Send all active tags that occur in the selected PDF as native text fragments. Refresh the embed when its matching tags change and preserve the reader's selection. Use the native zoom for text-fragment links because forcing fit-to-width can shift Chrome's jump away from the match.
3. Let readers click a matching tag to jump to its first page. Read page text on demand and cache it for the current PDF. Send the native viewer both the page number and the exact phrase so that page navigation can also work in a viewer that ignores text fragments.
4. Verify multiple tags, phrases, and Norwegian characters. Check that Chrome displays the highlight and jumps, that Edge follows the page number, and that clearing tags restores the usual PDF view.
