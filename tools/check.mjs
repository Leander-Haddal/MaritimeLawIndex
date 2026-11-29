import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, stat} from 'node:fs/promises';
import {readCatalog} from './catalog-data.mjs';

const site = new URL('../site/', import.meta.url);
const {documents} = await readCatalog();
const pdfPaths = new Set();

for (const [key, doc] of Object.entries(documents)) {
  const pdf = new URL(doc.pdf, site);
  assert(pdf.href.startsWith(new URL('assets/', site).href), 'PDF outside the Library assets: ' + key);
  assert(!pdfPaths.has(pdf.href), 'Duplicate PDF path: ' + key);
  pdfPaths.add(pdf.href);
  const bytes = await readFile(pdf);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', key);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), doc.sha256, doc.pdf);
}

const pages = (await readdir(site)).filter(name => name.endsWith('.html')).sort();
assert.deepEqual(pages, ['index.html', 'library.html']);
for (const name of pages) {
  const html = await readFile(new URL(name, site), 'utf8');
  if (name === 'index.html') assert(html.includes('src="js/source-catalog.js"'), 'Missing generated catalog');
  for (const [, path] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    const url = new URL(path, site);
    const target = url.pathname.endsWith('/') ? new URL('index.html', url) : url;
    if (target.protocol === 'file:') assert((await stat(target)).isFile(), name + ' ' + path);
  }
}
console.log(`${pdfPaths.size} original PDFs and Library page links verified.`);
