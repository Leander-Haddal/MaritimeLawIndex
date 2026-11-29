function normalizePdfText(text) {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

function pdfTextLines(items) {
  const lines = [];
  let value = '', size = 0, font, baseline;

  function finishLine() {
    const text = normalizePdfText(value);
    if (text) lines.push({text, size, font});
    value = '';
    size = 0;
    font = undefined;
    baseline = undefined;
  }

  for (const {str = '', hasEOL, transform, height = 0, fontName} of items) {
    if (str.trim()) {
      const y = transform?.[5];
      if (baseline !== undefined && Math.abs(y - baseline) > Math.max(4, size * .6)) finishLine();
      baseline ??= y;
      font ??= fontName;
      size = Math.max(size, height);
    }
    value += str;
    if (hasEOL) finishLine();
  }
  finishLine();
  return lines;
}

function isPdfHeading(line, next, bodySize) {
  const {text, size, font} = line;
  if (text.length > 120 || !/\p{L}/u.test(text) || /^(?:https?:\/\/|www\.)/i.test(text)) return false;
  if (/^(?:(?:chapter|kapittel|part|del|section|seksjon|article|artikkel|annex|appendix|vedlegg)\s+(?:\d+|[IVXLCDM]+|[A-Z])(?=\s|[.:()–—-]|$)|§\s*\d)/i.test(text)) return true;
  if (size && bodySize && size >= bodySize * 1.16) return true;
  return Boolean(next && font && font !== next.font && size >= next.size && text.length < next.text.length
    && next.text.length >= 45 && /^\p{Lu}/u.test(text) && !/[.?!,:;–—-]$/.test(text));
}

function pdfPageFromItems(items, includeSections) {
  if (!includeSections) {
    const text = items.map(({str = '', hasEOL}) => str + (hasEOL ? '\n' : '')).join('');
    return {text:normalizePdfText(text), headings:[]};
  }
  const lines = pdfTextLines(items);
  const sizes = new Map();
  let bodySize = 0, weight = 0;
  for (const {text, size} of lines) {
    if (!size || text.length < 35) continue;
    const rounded = Math.round(size * 2) / 2;
    const total = (sizes.get(rounded) || 0) + text.length;
    sizes.set(rounded, total);
    if (total > weight) {
      bodySize = rounded;
      weight = total;
    }
  }
  let offset = 0;
  const headings = [];
  for (const [index, line] of lines.entries()) {
    if (isPdfHeading(line, lines[index + 1], bodySize)) headings.push({title:line.text, offset});
    offset += line.text.length + 1;
  }
  return {text:lines.map(line => line.text).join(' '), headings};
}

async function pdfSectionBookmarks(pdf) {
  const entries = [];
  function collect(items) {
    for (const item of items ?? []) {
      if (item.title && item.dest) entries.push(item);
      collect(item.items);
    }
  }
  collect(await pdf.getOutline().catch(() => null));
  const bookmarks = [];
  for (const {title, dest} of entries) {
    try {
      const destination = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
      if (!destination?.[0] && destination?.[0] !== 0) continue;
      const page = typeof destination[0] === 'number' ? destination[0] : await pdf.getPageIndex(destination[0]);
      if (page >= 0 && page < pdf.numPages) bookmarks.push({title:normalizePdfText(title), page});
    } catch {
      continue;
    }
  }
  return bookmarks;
}

async function readLibraryPdfDocument(url, includeSections = false) {
  const {loadPdfSource} = await import('./pdf-loader.js');
  const task = await loadPdfSource({url:new URL(url, document.baseURI).href});
  try {
    const pdf = await task.promise;
    const pages = [];
    const bookmarks = includeSections ? pdfSectionBookmarks(pdf) : [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const {items} = await page.getTextContent();
      pages.push(pdfPageFromItems(items, includeSections));
      page.cleanup();
    }
    return {pages, bookmarks:await bookmarks};
  } finally {
    await task.destroy();
  }
}
