import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, stat} from 'node:fs/promises';
import {editionMapPaths, readCatalog} from './catalog-data.mjs';

const site = new URL('../site/', import.meta.url);
const {sourceDocuments, sourcePassages, sourceImagePath, provisions, concepts, libraryRules, passageSteps} = await readCatalog();
const sourceIds = new Set();
const sourceHashes = new Set();
const mappedSources = new Set(provisions.map(record => record.doc));

for (const [key, doc] of Object.entries(sourceDocuments)) {
  assert(!sourceIds.has(doc.id), 'Duplicate source edition ID: ' + doc.id);
  assert(!sourceHashes.has(doc.sha256), 'Duplicate source PDF: ' + doc.id);
  assert(mappedSources.has(key), 'Source has no mapped provisions: ' + doc.id);
  sourceIds.add(doc.id);
  sourceHashes.add(doc.sha256);
  const bytes = await readFile(new URL(doc.pdf, site));
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', key);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), doc.sha256, doc.pdf);
  for (const path of editionMapPaths(doc)) assert((await stat(new URL(path, site))).isFile(), path);
  for (const maps of [libraryRules, passageSteps]) {
    for (const id of Object.keys(maps[key])) {
      assert.equal(sourcePassages[id]?.doc, key, 'Map passage belongs to a different edition: ' + id);
    }
  }
}

for (const [id, proof] of Object.entries(sourcePassages)) {
  const doc = sourceDocuments[proof.doc];
  assert(doc && proof.text && proof.citation && proof.boxes.length, id);
  assert(Number.isInteger(proof.page) && proof.page >= 1 && proof.page <= doc.pages, id);
  const [width, height] = proof.size || [612, 792];
  for (const [left, top, right, bottom] of proof.boxes) {
    assert(left >= 0 && left < right && right <= width && top >= 0 && top < bottom && bottom <= height, id);
  }
  const image = sourceImagePath(proof);
  assert((await stat(new URL(image, site))).isFile(), image);
}

assert.equal(new Set(provisions.map(record => record.id)).size, provisions.length, 'Duplicate provision ID');
for (const record of provisions) {
  assert.equal(sourcePassages[record.passage]?.doc, record.doc, record.id);
  const map = libraryRules[record.doc][record.passage];
  assert(map?.rules?.length || map?.classifications?.length, 'Missing Logic map: ' + record.id);
  assert(passageSteps[record.doc][record.passage]?.length, 'Missing Semantic map: ' + record.id);
  assert(record.tags.length, 'Untagged provision: ' + record.id);
  for (const tag of record.tags) {
    assert(concepts[tag.concept] && tag.proofs.length, record.id + ' ' + tag.label);
    for (const id of tag.proofs) assert(sourcePassages[id], record.id + ' ' + id);
  }
}

for (const name of (await readdir(site)).filter(name => name.endsWith('.html'))) {
  const html = await readFile(new URL(name, site), 'utf8');
  if (name === 'library.html' || name === 'index.html') {
    assert(html.includes('src="js/source-catalog.js"'), 'Missing generated catalog: ' + name);
    assert(!/<script\b[^>]*src="assets\//.test(html), 'Per-edition script registration in ' + name);
  }
  for (const [, path] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    const url = new URL(path, site);
    if (url.protocol === 'file:') assert((await stat(url)).isFile(), name + ' ' + path);
  }
}
console.log(Object.keys(sourceDocuments).length + ' original PDFs, ' + Object.keys(sourcePassages).length +
  ' evidence passages and ' + provisions.length + ' mapped provisions verified.');
