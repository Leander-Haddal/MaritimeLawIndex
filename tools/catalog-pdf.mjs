import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const site = new URL('../site/', import.meta.url);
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

async function openPdf(bytes) {
  const pdfjs = await import('../site/vendor/pdfjs.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.mjs', site).href;
  return pdfjs.getDocument({
    data:Uint8Array.from(bytes), BinaryDataFactory:PdfResources, useWorkerFetch:false,
    disableFontFace:true, useSystemFonts:false, useWasm:false, disableWorkerRendering:true,
    enableXfa:false, isEvalSupported:false, verbosity:0
  });
}

async function readPdf(file, fullText) {
  const task = await openPdf(await readFile(file));
  try {
    const pdf = await task.promise;
    const texts = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const {items} = await page.getTextContent();
      page.cleanup();
      if (fullText) texts.push(items.map(({str = '', hasEOL}) => str + (hasEOL ? '\n' : '')).join(''));
      else if (items.some(item => item.str?.trim())) return pdf.numPages;
    }
    if (fullText) return texts.join('\n').normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim();
    throw new Error('PDF has no selectable text. Provide a text-bearing original.');
  } finally {
    await task.destroy();
  }
}

export function readPdfText(file) {
  return readPdf(file, true);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.stdout.write(JSON.stringify(await readPdf(process.argv[2], false)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
