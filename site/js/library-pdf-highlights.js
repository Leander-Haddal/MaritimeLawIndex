import {AnnotationEditorType, TextLayer} from '../vendor/pdfjs.mjs';
import {loadPdfSource} from './pdf-loader.js';

const colors = {must:[45, 203, 176], any:[255, 180, 52]};

function pageText(items) {
  let source = '';
  const runs = [];
  for (const [index, item] of items.entries()) {
    if (item.str) {
      runs.push({index, start:source.length, end:source.length + item.str.length});
      source += item.str;
    }
    if (item.hasEOL) source += '\n';
  }

  const composed = source.normalize('NFC');
  const searchable = composed.toLowerCase();
  if (composed === source && searchable.length === source.length) return {searchable, runs};
  const original = [];
  const graphemes = new Intl.Segmenter(undefined, {granularity:'grapheme'});
  for (const {index, segment} of graphemes.segment(source)) {
    const length = segment.normalize('NFC').toLowerCase().length;
    for (let offset = 0; offset < length; offset++) original.push([index, index + segment.length]);
  }
  return {searchable, runs, original};
}

function pageHighlights({searchable, original}, patterns) {
  const boundaries = [];
  for (const {group, pattern} of patterns) {
    for (const match of searchable.matchAll(pattern)) {
      const end = match.index + match[0].length;
      boundaries.push({offset:original?.[match.index]?.[0] ?? match.index, group, delta:1},
        {offset:original?.[end - 1]?.[1] ?? end, group, delta:-1});
    }
  }
  boundaries.sort((a, b) => a.offset - b.offset);
  const active = {must:0, any:0};
  const ranges = [];
  let start = 0;
  for (const {offset, group, delta} of boundaries) {
    const color = active.must ? 'must' : active.any ? 'any' : null;
    if (color && offset > start) {
      const previous = ranges.at(-1);
      if (previous?.group === color && previous.end === start) previous.end = offset;
      else ranges.push({start, end:offset, group:color});
    }
    active[group] += delta;
    start = offset;
  }
  return ranges;
}

function highlightBoxes(ranges, runs, textDivs, layer, viewport) {
  const origin = layer.getBoundingClientRect();
  const boxes = {must:[], any:[]};
  const selection = document.createRange();
  let firstRun = 0;
  for (const {start, end, group} of ranges) {
    while (firstRun < runs.length && runs[firstRun].end <= start) firstRun++;
    for (let index = firstRun; index < runs.length && runs[index].start < end; index++) {
      const run = runs[index];
      const node = textDivs[run.index]?.firstChild;
      if (!node) continue;
      const from = Math.max(start, run.start) - run.start;
      const to = Math.min(end, run.end) - run.start;
      if (!node.textContent.slice(from, to).trim()) continue;
      selection.setStart(node, from);
      selection.setEnd(node, to);
      for (const bounds of selection.getClientRects()) {
        const [left, bottom] = viewport.convertToPdfPoint(Math.max(0, bounds.left - origin.left),
          Math.min(viewport.height, bounds.bottom - origin.top));
        const [right, top] = viewport.convertToPdfPoint(Math.min(viewport.width, bounds.right - origin.left),
          Math.max(0, bounds.top - origin.top));
        if (right > left && top > bottom) boxes[group].push([left, bottom, right, top]);
      }
    }
  }
  return boxes;
}

function storePageHighlights(storage, pageIndex, boxes) {
  for (const [group, rectangles] of Object.entries(boxes)) {
    if (!rectangles.length) continue;
    const rect = [Infinity, Infinity, -Infinity, -Infinity];
    const quadPoints = [];
    const outlines = [];
    for (const [left, bottom, right, top] of rectangles) {
      rect[0] = Math.min(rect[0], left);
      rect[1] = Math.min(rect[1], bottom);
      rect[2] = Math.max(rect[2], right);
      rect[3] = Math.max(rect[3], top);
      quadPoints.push(left, top, right, top, left, bottom, right, bottom);
      outlines.push([left, bottom, right, bottom, right, top, left, top]);
    }
    storage.setValue(`pdfjs_internal_editor_tag_${pageIndex}_${group}`, {
      annotationType:AnnotationEditorType.HIGHLIGHT, pageIndex, rect, quadPoints, outlines,
      color:colors[group], opacity:.52, rotation:0
    });
  }
}

export async function highlightPdfTags(url, tags, signal) {
  signal.throwIfAborted();
  const task = await loadPdfSource({url:new URL(url, document.baseURI).href});
  let destroyed;
  const destroy = () => { destroyed ??= task.destroy().catch(() => {}); };
  signal.addEventListener('abort', destroy, {once:true});
  const layer = document.createElement('div');
  layer.className = 'pdf-highlight-text-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  try {
    signal.throwIfAborted();
    const pdf = await task.promise;
    const patterns = tags.map(({term, group}) => ({group, pattern:new RegExp(
      term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s+'), 'gu')}));
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(number);
      const data = await page.getTextContent();
      const items = data.items.filter(item => typeof item.str === 'string');
      const text = pageText(items);
      const ranges = pageHighlights(text, patterns);
      if (ranges.length) {
        const viewport = page.getViewport({scale:1, rotation:0});
        layer.style.setProperty('--total-scale-factor', viewport.userUnit);
        const textLayer = new TextLayer({container:layer, viewport, textContentSource:{...data, items}});
        await textLayer.render();
        const boxes = highlightBoxes(ranges, text.runs, textLayer.textDivs, layer, viewport);
        storePageHighlights(pdf.annotationStorage, number - 1, boxes);
        layer.replaceChildren();
      }
      page.cleanup();
    }
    signal.throwIfAborted();
    if (!pdf.annotationStorage.size) return null;
    return await pdf.saveDocument();
  } finally {
    layer.remove();
    signal.removeEventListener('abort', destroy);
    destroy();
    await destroyed;
  }
}
