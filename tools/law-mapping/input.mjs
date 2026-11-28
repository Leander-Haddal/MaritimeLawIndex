import {createHash} from 'node:crypto';
import {readFile, readdir, realpath, stat} from 'node:fs/promises';
import {basename, extname, join, resolve} from 'node:path';

const site = new URL('../../site/', import.meta.url);
const assetTables = new Map();

class PdfResources {
  async fetch({kind, filename}) {
    const tableName = {cMapUrl:'cmaps.json', standardFontDataUrl:'fonts.json'}[kind];
    if (!tableName) throw new Error('Unsupported PDF resource: ' + kind);
    if (!assetTables.has(tableName)) {
      assetTables.set(tableName, readFile(new URL('vendor/' + tableName, site), 'utf8').then(JSON.parse));
    }
    const table = await assetTables.get(tableName);
    if (!Object.hasOwn(table, filename)) throw new Error('Missing PDF resource: ' + filename);
    return Uint8Array.from(Buffer.from(table[filename], 'base64'));
  }
}

function supported(path) {
  return ['.pdf', '.txt'].includes(extname(path).toLowerCase());
}

export async function inputFiles(paths) {
  const files = new Set();
  for (const path of paths) {
    const absolute = resolve(path);
    if ((await stat(absolute)).isDirectory()) {
      const entries = await readdir(absolute, {withFileTypes:true,recursive:true});
      for (const entry of entries.filter(entry => entry.isFile() && supported(entry.name))) {
        files.add(await realpath(join(entry.parentPath, entry.name)));
      }
    } else {
      if (!supported(absolute)) throw new Error('Expected a .pdf or .txt file: ' + absolute);
      files.add(await realpath(absolute));
    }
  }
  if (!files.size) throw new Error('No PDF or text files found.');
  return [...files].sort();
}

function pageRange(range, pageCount) {
  if (!range) return [1, pageCount];
  const [first, last] = range;
  if (first < 1 || last < first || last > pageCount) {
    throw new Error('Page range must be within 1–' + pageCount + '.');
  }
  return range;
}

export async function openLawPdf(bytes) {
  const pdfjs = await import('../../site/vendor/pdfjs.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.mjs', site).href;
  const task = pdfjs.getDocument({
    data:Uint8Array.from(bytes), BinaryDataFactory:PdfResources, useWorkerFetch:false,
    disableFontFace:true, useSystemFonts:false, useWasm:false, disableWorkerRendering:true,
    enableXfa:false, isEvalSupported:false, verbosity:0
  });
  return {task,pdfjs};
}

async function extractPdf(bytes, range) {
  const {task} = await openLawPdf(bytes);
  try {
    const pdf = await task.promise;
    const [first, last] = pageRange(range, pdf.numPages);
    const pages = [];
    for (let number = first; number <= last; number++) {
      const page = await pdf.getPage(number);
      const {items} = await page.getTextContent({disableNormalization:true});
      const text = items.map(item => item.str + (item.hasEOL ? '\n' : '')).join('');
      pages.push({number, text});
      page.cleanup();
    }
    return {pageCount:pdf.numPages, pages};
  } finally {
    await task.destroy();
  }
}

function extractText(bytes, range) {
  const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes).replace(/\r\n?/g, '\n');
  const pages = text.split('\f');
  if (pages.length > 1 && !pages.at(-1).trim()) pages.pop();
  const [first, last] = pageRange(range, pages.length);
  return {pageCount:pages.length, pages:pages.slice(first-1,last).map((text, i) => ({number:first+i, text}))};
}

export async function readLawFile(path, range) {
  const bytes = await readFile(path);
  const kind = extname(path).toLowerCase() === '.pdf' ? 'pdf' : 'text';
  const {pageCount,pages} = await (kind === 'pdf' ? extractPdf(bytes,range) : extractText(bytes,range));
  return {path, name:basename(path), kind, pageCount, pages, sha256:createHash('sha256').update(bytes).digest('hex')};
}
