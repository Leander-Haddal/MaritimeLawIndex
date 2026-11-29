const libraryTabList = byId('library-tabs');
const libraryTabs = Array.from(libraryTabList.querySelectorAll('button'));
const libraryPanel = byId('library-panel');
const libraryEmpty = byId('library-empty');
const indexDrawer = byId('library-index');
const narrowLibrary = window.matchMedia('(max-width: 720px)');
const libraryEntries = new Map();
const libraryFolders = [];
let selectedFile = null;
let selectedView = 'info';
let matchPdfTags = () => [];
let hasActiveTags = false;
let pdfPageCache;

function appendEditions(parent, files) {
  const byLabel = Map.groupBy(files, ([, doc]) => doc.edition || doc.id);
  const sorted = files.toSorted(([, a], [, b]) => b.year - a.year
    || (b.published || '').localeCompare(a.published || '') || a.filename.localeCompare(b.filename));
  for (const [key, doc] of sorted) {
    const label = doc.edition || doc.id;
    const entry = button(label, 'library-entry', () => {
      selectedFile = selectedFile === key ? null : key;
      if (!selectedFile) selectedView = 'info';
      showSelection();
      if (selectedFile && narrowLibrary.matches) {
        indexDrawer.open = false;
        libraryPanel.focus();
      }
    });
    const file = doc.filename;
    const needsFilename = byLabel.get(label).length > 1;
    entry.title = file;
    if (needsFilename) entry.append(element('span', 'edition-filename', file));
    entry.setAttribute('aria-label', doc.title + ', ' + label + (needsFilename ? ', ' + file : ''));
    libraryEntries.set(key, entry);
    parent.append(entry);
  }
}

function appendIndexGroups(parent, files, levels = sourceIndexLevels) {
  const [[level, folderName], ...remaining] = levels;
  const groups = Map.groupBy(files, ([, doc]) => folderName(doc));
  for (const [name, members] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const branch = element('details', 'index-branch index-' + level);
    const summary = element('summary');
    const label = element('span', 'index-folder-label');
    const count = element('span', 'index-folder-count');
    label.append(element('span', 'index-folder-name', name), count);
    summary.append(label);
    libraryFolders.push({branch, summary, name, count, members});
    const children = element('div', 'index-children');
    if (remaining.length) appendIndexGroups(children, members, remaining);
    else appendEditions(children, members);
    branch.append(summary, children);
    parent.append(branch);
  }
}

function updateLibraryIndex(matches) {
  for (const [key, entry] of libraryEntries) entry.hidden = matches !== null && !matches.has(key);
  for (const {branch, summary, name, count, members} of libraryFolders) {
    const total = matches === null ? members.length : members.filter(([key]) => matches.has(key)).length;
    branch.hidden = total === 0;
    count.textContent = total;
    summary.setAttribute('aria-label', `${name}, ${total} ${total === 1 ? 'source' : 'sources'}`);
  }
}

function renderEditionInfo(doc) {
  const edition = element('section', 'library-metadata');
  const title = element('p', 'library-official-title', doc.officialTitle);
  title.lang = doc.language || 'nb';
  const fields = element('dl');
  for (const [label, value] of [
    ['Source ID', doc.id], ['Jurisdiction', sourceCountry(doc)],
    ['Issued by', doc.authority], ['Edition', doc.edition],
    ['Published', doc.published], ['Effective from', doc.effective], ['Extent', doc.pages + ' pages']
  ]) {
    fields.append(element('dt', '', label), element('dd', '', value || 'Unverified'));
  }
  const publisher = element('a', 'library-source-link', 'Publisher’s PDF');
  publisher.href = doc.publisher;
  publisher.target = '_blank';
  publisher.rel = 'noopener';
  edition.append(element('h2', '', 'Source edition'), title, fields, publisher);
  return edition;
}

function updateLibrarySearch(matches, matchTags = () => []) {
  updateLibraryIndex(matches);
  matchPdfTags = matchTags;
  hasActiveTags = matches !== null;
  const doc = sourceDocuments[selectedFile];
  const tags = matchPdfTags(selectedFile);
  discardStalePdfPreview(doc, tags);
  if (doc && selectedView === 'tags') {
    renderTagsPanel(doc, tags.map(tag => tag.term));
    return;
  }
  const frame = libraryPanel.querySelector('.pdf-frame');
  if (frame && frame.dataset.highlightKey !== pdfHighlightKey(doc, tags)) {
    frame.replaceWith(renderEditionPdf(doc, tags));
  }
}

function cachedPdfText(doc) {
  if (pdfPageCache?.doc === doc) return pdfPageCache.text;
  const cache = {doc};
  cache.text = readLibraryPdfDocument(doc.pdf, true).catch(error => {
    if (pdfPageCache === cache) pdfPageCache = null;
    throw error;
  });
  pdfPageCache = cache;
  return cache.text;
}

function openPdfPage(page) {
  selectedView = 'pdf';
  showSelection(page);
  libraryTabList.scrollIntoView({block:'start'});
  libraryPanel.focus({preventScroll:true});
}

function renderTagsPanel(doc, terms) {
  const excerpts = renderLibraryTagExcerpts(doc, terms, hasActiveTags, cachedPdfText, openPdfPage);
  libraryPanel.replaceChildren(excerpts);
}

function renderLibraryPanel(pdfPage) {
  const tags = matchPdfTags(selectedFile);
  for (const [key, entry] of libraryEntries) {
    if (key === selectedFile) entry.setAttribute('aria-current', 'true');
    else entry.removeAttribute('aria-current');
  }
  const doc = selectedFile ? sourceDocuments[selectedFile] : null;
  discardStalePdfPreview(doc, tags);
  libraryTabList.hidden = !doc;
  libraryPanel.hidden = !doc;
  libraryEmpty.hidden = Boolean(doc);
  if (!doc) {
    libraryPanel.replaceChildren();
    return;
  }
  const tabId = 'tab-' + selectedView;
  for (const tab of libraryTabs) {
    const current = tab.id === tabId;
    tab.setAttribute('aria-selected', String(current));
    tab.tabIndex = current ? 0 : -1;
  }
  libraryPanel.setAttribute('aria-labelledby', tabId);
  if (selectedView === 'pdf') {
    libraryPanel.replaceChildren(renderEditionPdf(doc, tags, pdfPage));
    return;
  }
  if (selectedView === 'tags') {
    renderTagsPanel(doc, tags.map(tag => tag.term));
    return;
  }
  const header = element('header', 'library-heading');
  header.append(element('p', 'library-location', doc.filename), element('h1', '', doc.title));
  libraryPanel.replaceChildren(header, renderEditionInfo(doc));
}

function showSelection(pdfPage) {
  const url = selectedFile
    ? '#' + new URLSearchParams({file:sourceDocuments[selectedFile].filename, view:selectedView})
    : location.pathname + location.search;
  history.replaceState(null, '', url);
  renderLibraryPanel(pdfPage);
}

function readSelection() {
  const query = new URLSearchParams(location.hash.slice(1));
  const file = Object.entries(sourceDocuments).find(([, doc]) => doc.filename === query.get('file'));
  selectedFile = file?.[0] ?? null;
  if (file) {
    let branch = libraryEntries.get(selectedFile).closest('.index-branch');
    while (branch) {
      branch.open = true;
      branch = branch.parentElement.closest('.index-branch');
    }
  }
  const view = query.get('view');
  selectedView = file && libraryTabs.some(tab => tab.id === 'tab-' + view) ? view : 'info';
  renderLibraryPanel();
}

libraryTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => {
    selectedView = tab.id.slice(4);
    showSelection();
  });
  tab.addEventListener('keydown', event => {
    const last = libraryTabs.length - 1;
    const keys = {Home:0, End:last, ArrowLeft:(index + last) % libraryTabs.length,
      ArrowRight:(index + 1) % libraryTabs.length};
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = libraryTabs[keys[event.key]];
    next.focus();
    next.click();
  });
});

const libraryFiles = Object.entries(sourceDocuments);
appendIndexGroups(byId('library-tree'), libraryFiles);
updateLibraryIndex(null);
setupLibraryTags(libraryFiles, updateLibrarySearch);
if (!libraryEntries.size) libraryEmpty.textContent = 'No source editions are available.';
indexDrawer.open = !narrowLibrary.matches;
narrowLibrary.addEventListener('change', () => { indexDrawer.open = !narrowLibrary.matches; });
window.addEventListener('hashchange', readSelection);
readSelection();
