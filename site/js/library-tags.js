function normalizeLibraryTag(text) {
  return normalizePdfText(text).toLowerCase();
}

function loadLibraryTexts(files, texts) {
  const pending = files.filter(([key]) => !texts.has(key)).values();
  return Promise.all(Array.from({length:3}, async () => {
    for (const [key, doc] of pending) {
      const {pages} = await readLibraryPdfDocument(doc.pdf).catch(() => ({pages:[]}));
      const text = normalizeLibraryTag(pages.map(page => page.text).join(' '));
      if (text) texts.set(key, text);
    }
  }));
}

async function loadIndexedTexts(files, texts) {
  const base = new URL('text-index/', document.baseURI);
  const hashes = new Map(files.map(([key, doc]) => [key, doc.sha256]));
  const response = await fetch(new URL('index.json', base));
  if (!response.ok) return;
  const {shards} = await response.json();
  const pending = shards.values();
  await Promise.all(Array.from({length:4}, async () => {
    for (const name of pending) {
      if (!/^text-[a-f0-9]{24}\.json$/.test(name)) continue;
      const response = await fetch(new URL(name, base)).catch(() => null);
      if (!response?.ok) continue;
      const rows = await response.json().catch(() => []);
      for (const [key, hash, text] of rows) {
        if (hashes.get(key) === hash && typeof text === 'string') texts.set(key, text);
      }
    }
  }));
}

function setupLibraryTags(files, showMatches) {
  const form = byId('library-search-form');
  const query = byId('library-query');
  const status = byId('library-search-status');
  const lists = {must:byId('library-must-tags'), any:byId('library-any-tags')};
  const moveStatus = byId('library-tag-move-status');
  const texts = new Map();
  const chips = new Map();
  const defaultHint = query.placeholder;
  let target = 'must';
  let revision = 0;
  let loading;
  let indexedTexts;

  function groupTags(group) {
    return Array.from(lists[group].querySelectorAll('.library-tag'), chip => chips.get(chip));
  }

  function chipGroup(chip) {
    return chip.closest('[data-tag-group]').dataset.tagGroup;
  }

  async function applyTags() {
    const current = ++revision;
    const must = groupTags('must').map(({value}) => value);
    const any = groupTags('any').map(({value}) => value);
    if (!must.length && !any.length) {
      showMatches(null);
      status.textContent = '';
      return;
    }
    if (texts.size < files.length) {
      status.textContent = 'Searching source PDFs…';
      indexedTexts ??= loadIndexedTexts(files, texts).catch(() => {});
      loading ??= indexedTexts.then(() => loadLibraryTexts(files, texts)).finally(() => { loading = null; });
      await loading;
      if (current !== revision) return;
    }
    const matches = new Set();
    for (const [key, text] of texts) {
      if (must.every(tag => text.includes(tag)) && (!any.length || any.some(tag => text.includes(tag)))) {
        matches.add(key);
      }
    }
    const required = new Set(must);
    const terms = [...must.map(term => ({term, group:'must'})),
      ...any.filter(term => !required.has(term)).map(term => ({term, group:'any'}))];
    showMatches(matches, key => {
      const text = texts.get(key);
      return text ? terms.filter(({term}) => text.includes(term)) : [];
    });
    const unreadable = files.length - texts.size;
    const noMatches = matches.size === 0 ? 'No sources match these tags.' : '';
    const unavailable = unreadable ? `Could not search ${unreadable} ${unreadable === 1 ? 'PDF' : 'PDFs'}.` : '';
    status.textContent = [noMatches, unavailable].filter(Boolean).join(' ');
  }

  function updateDragLabel({dragButton, label}, group) {
    const destination = group === 'must' ? 'OR' : 'AND';
    dragButton.setAttribute('aria-label', `Move ${label} to ${destination}`);
  }

  function moveTag(chip, group, before) {
    const entry = chips.get(chip);
    if (!entry) return;
    const from = chipGroup(chip);
    const list = lists[group];
    const reference = before ?? list.querySelector('.add-tag');
    if (from === group && (reference === chip || reference === chip.nextElementSibling)) return;
    const duplicate = from !== group && groupTags(group).find(({value}) => value === entry.value);
    if (duplicate) {
      chip.remove();
      chips.delete(chip);
    } else {
      list.insertBefore(chip, reference);
      updateDragLabel(entry, group);
    }
    const moved = duplicate || entry;
    moved.dragButton.focus({preventScroll:true});
    const position = groupTags(group).indexOf(moved) + 1;
    moveStatus.textContent = `${moved.label} moved to position ${position} in ${group === 'must' ? 'AND' : 'OR'}.`;
    if (from !== group) applyTags();
  }

  function addTag(group) {
    const label = query.value.trim();
    const value = normalizeLibraryTag(label);
    if (!value) {
      target = group;
      query.placeholder = group === 'any' ? 'Type an OR tag…' : defaultHint;
      query.focus();
      return;
    }
    query.value = '';
    query.placeholder = defaultHint;
    target = 'must';
    query.focus();
    if (groupTags(group).some(tag => tag.value === value)) return;

    const list = lists[group];
    const add = list.querySelector('.add-tag');
    const chip = element('span', 'filter-chip library-tag');
    const dragButton = button('', 'library-tag-body', event => {
      if (event.detail === 0) moveTag(chip, chipGroup(chip) === 'must' ? 'any' : 'must');
    });
    const grip = element('span', 'library-tag-grip');
    grip.setAttribute('aria-hidden', 'true');
    dragButton.append(grip, element('span', 'library-tag-label', label));
    dragButton.title = 'Drag to move. Use Enter to switch groups or arrow keys to reorder.';
    dragButton.setAttribute('aria-keyshortcuts', 'Enter ArrowLeft ArrowRight');
    dragButton.addEventListener('keydown', event => {
      const next = chip.nextElementSibling;
      if (event.key === 'ArrowLeft' && chip.previousElementSibling) {
        event.preventDefault();
        moveTag(chip, chipGroup(chip), chip.previousElementSibling);
      } else if (event.key === 'ArrowRight' && next?.matches('.library-tag')) {
        event.preventDefault();
        moveTag(chip, chipGroup(chip), next.nextElementSibling);
      }
    });
    const remove = button('×', 'remove-chip', () => {
      const currentAdd = chip.parentElement.querySelector('.add-tag');
      chips.delete(chip);
      chip.remove();
      currentAdd.focus();
      applyTags();
    });
    remove.setAttribute('aria-label', 'Remove tag ' + label);
    const entry = {dragButton, label, value};
    updateDragLabel(entry, group);
    chip.append(dragButton, remove);
    list.insertBefore(chip, add);
    chips.set(chip, entry);
    applyTags();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    addTag(target);
  });
  for (const [group, list] of Object.entries(lists)) {
    list.querySelector('.add-tag').addEventListener('click', () => addTag(group));
  }
  setupLibraryTagDragging(moveTag);
}
