const libraryTabs = Array.from(document.querySelectorAll('.library-tabs button'));
const indexDrawer = byId('library-index');
const narrowLibrary = window.matchMedia('(max-width: 720px)');
const libraryEntries = new Map();
let selectedFile = Object.keys(sourceDocuments)[0];
let selectedView = 'info';

function appendEditions(parent, files) {
  const years = Map.groupBy(files, ([, doc]) => doc.year);
  for (const [year, editions] of [...years].sort(([a], [b]) => b - a)) {
    editions.sort(([, a], [, b]) => (b.published || '').localeCompare(a.published || '') || a.filename.localeCompare(b.filename));
    for (const [key, doc] of editions) {
      const entry = button(String(year), 'library-entry', () => {
        selectedFile = key;
        showSelection();
        if (narrowLibrary.matches) {
          indexDrawer.open = false;
          byId('library-panel').focus();
        }
      });
      const file = doc.filename;
      entry.title = file;
      if (editions.length > 1) entry.append(element('span', 'edition-filename', file));
      entry.setAttribute('aria-label', doc.title + ', ' + year + (editions.length > 1 ? ', ' + file : ''));
      libraryEntries.set(key, entry);
      parent.append(entry);
    }
  }
}

function appendIndexGroups(parent, files, levels = sourceIndexLevels) {
  const [[level, folderName], ...remaining] = levels;
  const groups = Map.groupBy(files, ([, doc]) => folderName(doc));
  for (const [name, members] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const branch = element('details', 'index-branch index-' + level);
    branch.open = true;
    branch.append(element('summary', '', name));
    const children = element('div', 'index-children');
    if (remaining.length) appendIndexGroups(children, members, remaining);
    else appendEditions(children, members);
    branch.append(children);
    parent.append(branch);
  }
}

function renderEditionInfo(doc, records) {
  const info = element('div', 'library-info');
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
  const coverage = element('section', 'library-coverage');
  coverage.append(element('h2', '', 'Mapped in this file'));
  const list = element('ul', 'coverage-list');
  for (const record of records) {
    const item = element('li');
    item.append(element('span', 'library-cite', record.cite), originalLink(sourcePassages[record.passage], record.title));
    list.append(item);
  }
  coverage.append(list);
  info.append(edition, coverage);
  return info;
}

function renderEditionPdf(doc) {
  const view = element('div', 'library-pdf');
  const toolbar = element('div', 'pdf-toolbar');
  const link = element('a', 'library-source-link', 'Open PDF in a new tab');
  link.href = doc.pdf;
  link.target = '_blank';
  link.rel = 'noopener';
  toolbar.append(element('span', '', doc.pages + ' pages'), link);
  const frame = element('iframe');
  frame.title = doc.filename + ' · original PDF';
  frame.src = doc.pdf;
  view.append(toolbar, frame);
  return view;
}

function renderLibraryPanel() {
  for (const [key, entry] of libraryEntries) {
    if (key === selectedFile) entry.setAttribute('aria-current', 'true');
    else entry.removeAttribute('aria-current');
  }
  const tabId = 'tab-' + selectedView;
  const doc = sourceDocuments[selectedFile];
  for (const tab of libraryTabs) {
    const current = tab.id === tabId;
    tab.setAttribute('aria-selected', String(current));
    tab.tabIndex = current ? 0 : -1;
    tab.disabled = !doc;
  }
  const panel = byId('library-panel');
  panel.setAttribute('aria-labelledby', tabId);
  if (!doc) {
    panel.replaceChildren(element('p', 'analysis-note', 'No source editions are available.'));
    return;
  }
  const records = provisions.filter(record => record.doc === selectedFile)
    .sort((a, b) => a.section - b.section || a.paragraph - b.paragraph);
  const header = element('header', 'library-heading');
  header.append(element('p', 'library-location', doc.filename), element('h1', '', doc.title));
  const view = selectedView === 'info' ? renderEditionInfo(doc, records)
    : selectedView === 'pdf' ? renderEditionPdf(doc) : renderFileAnalysis(records, selectedView);
  panel.replaceChildren(header, view);
}

function showSelection() {
  const query = new URLSearchParams({file:sourceDocuments[selectedFile].filename, view:selectedView});
  history.replaceState(null, '', '#' + query);
  renderLibraryPanel();
}

function readSelection() {
  const query = new URLSearchParams(location.hash.slice(1));
  const file = Object.entries(sourceDocuments).find(([, doc]) => doc.filename === query.get('file'));
  if (file) {
    selectedFile = file[0];
    let branch = libraryEntries.get(selectedFile).closest('.index-branch');
    while (branch) {
      branch.open = true;
      branch = branch.parentElement.closest('.index-branch');
    }
  }
  if (libraryTabs.some(tab => tab.id === 'tab-' + query.get('view'))) selectedView = query.get('view');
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

appendIndexGroups(byId('library-tree'), Object.entries(sourceDocuments));
indexDrawer.open = !narrowLibrary.matches;
narrowLibrary.addEventListener('change', () => { indexDrawer.open = !narrowLibrary.matches; });
window.addEventListener('hashchange', readSelection);
readSelection();
