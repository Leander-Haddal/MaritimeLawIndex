function tagExcerptSections(page, bookmarks, previousTitle) {
  const headings = new Map([[0, previousTitle]]);
  const text = page.text.toLowerCase();
  for (const {title} of bookmarks) {
    const offset = text.indexOf(title.toLowerCase());
    if (offset >= 0) headings.set(offset, title);
  }
  if (bookmarks.length && !page.headings.length && headings.size === 1 && headings.get(0) === previousTitle) {
    headings.set(0, bookmarks[0].title);
  }
  for (const {offset, title} of page.headings) headings.set(offset, title);
  return [...headings].sort(([a], [b]) => a - b);
}

function tagExcerptRanges(text, patterns) {
  const ranges = patterns.flatMap(pattern => Array.from(text.matchAll(pattern), match =>
    ({start:match.index, end:match.index + match[0].length}))).sort((a, b) => a.start - b.start);
  const merged = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range.start < last.end) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  return merged;
}

function tagExcerptWindows(text, ranges) {
  const excerpts = [];
  for (const range of ranges) {
    let before = Math.max(0, range.start - 72);
    let after = Math.min(text.length, range.end + 96);
    if (before && text[before - 1] !== ' ') {
      const space = text.indexOf(' ', before);
      if (space >= 0 && space < range.start) before = space + 1;
    }
    if (after < text.length && text[after] !== ' ') {
      const space = text.lastIndexOf(' ', after);
      if (space >= range.end) after = space;
    }
    const previous = excerpts.at(-1);
    if (previous && before <= previous.end && after - previous.start <= 400) {
      previous.end = Math.max(previous.end, after);
      previous.ranges.push(range);
    } else {
      if (previous && previous.end > range.start) previous.end = range.start;
      excerpts.push({start:Math.max(before, previous?.end ?? 0), end:after, ranges:[range]});
    }
  }
  return excerpts;
}

function renderTagExcerpt(text, {start, end, ranges}) {
  const quote = element('p', 'tag-excerpt-text');
  if (start) quote.append('… ');
  let offset = start;
  for (const range of ranges) {
    quote.append(text.slice(offset, range.start), element('mark', '', text.slice(range.start, range.end)));
    offset = range.end;
  }
  quote.append(text.slice(offset, end).trimEnd());
  if (end < text.length) quote.append(' …');
  return quote;
}

function populateTagExcerpts(view, {pages, bookmarks}, terms, openPage) {
  const patterns = terms.map(term => new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'));
  const bookmarksByPage = Map.groupBy(bookmarks, bookmark => bookmark.page);
  const content = document.createDocumentFragment();
  let chapter = '';
  for (const [index, page] of pages.entries()) {
    const sections = tagExcerptSections(page, bookmarksByPage.get(index) ?? [], chapter);
    chapter = sections.at(-1)[1];
    for (const [sectionIndex, [start, title]] of sections.entries()) {
      const text = page.text.slice(start, sections[sectionIndex + 1]?.[0] ?? page.text.length).trim();
      const ranges = tagExcerptRanges(text, patterns);
      if (!ranges.length) continue;
      const section = element('section', 'tag-excerpt');
      const header = element('header', 'tag-excerpt-heading');
      if (title) header.append(element('h2', '', title));
      const pageNumber = index + 1;
      const pageLink = button(`Page ${pageNumber}`, 'tag-excerpt-page', () => openPage(pageNumber));
      pageLink.setAttribute('aria-label', `Open PDF at page ${pageNumber}`);
      pageLink.lang = 'en';
      header.append(pageLink);
      section.append(header, ...tagExcerptWindows(text, ranges).map(excerpt => renderTagExcerpt(text, excerpt)));
      content.append(section);
    }
  }
  if (!content.childNodes.length) content.append(element('p', 'tag-excerpt-status', 'No matching excerpts were found.'));
  view.replaceChildren(content);
}

function renderLibraryTagExcerpts(doc, terms, hasActiveTags, readPdf, openPage) {
  const view = element('div', 'tag-excerpts');
  view.lang = doc.language === 'Norwegian' ? 'nb' : doc.language === 'English' ? 'en' : doc.language || 'en';
  const status = element('p', 'tag-excerpt-status');
  status.lang = 'en';
  status.setAttribute('role', 'status');
  view.append(status);
  if (!terms.length) {
    status.textContent = hasActiveTags ? 'No active tags match this PDF.' : 'Add a search tag to see matching excerpts.';
    return view;
  }
  status.textContent = 'Loading excerpts…';
  readPdf(doc).then(text => {
    if (view.isConnected) populateTagExcerpts(view, text, terms, openPage);
  }).catch(() => {
    if (view.isConnected) status.textContent = 'Excerpts could not be loaded from this PDF.';
  });
  return view;
}
