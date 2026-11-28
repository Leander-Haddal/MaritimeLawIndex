import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, stat} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const site = new URL('../site/', import.meta.url);
const files = ['source-data.js', 'collection.js'];
const scripts = await Promise.all(files.map(name => readFile(new URL('js/' + name, site), 'utf8')));
const {sourceDocuments, sourcePassages, provisions, concepts} = runInNewContext(
  scripts.join('\n') + '\n({sourceDocuments, sourcePassages, provisions, concepts})');

for (const [key, doc] of Object.entries(sourceDocuments)) {
  const bytes = await readFile(new URL(doc.pdf, site));
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', key);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), doc.sha256, doc.pdf);
}

for (const [id, proof] of Object.entries(sourcePassages)) {
  const doc = sourceDocuments[proof.doc];
  assert(doc && proof.text && proof.citation && proof.boxes.length, id);
  assert(Number.isInteger(proof.page) && proof.page >= 1 && proof.page <= doc.pages, id);
  const [width, height] = proof.size || [612, 792];
  for (const [left, top, right, bottom] of proof.boxes) {
    assert(left >= 0 && left < right && right <= width && top >= 0 && top < bottom && bottom <= height, id);
  }
  const image = proof.image || proof.doc + '-' + proof.page + '.webp';
  assert((await stat(new URL('assets/' + image, site))).isFile(), image);
}

assert.equal(new Set(provisions.map(record => record.id)).size, provisions.length, 'Duplicate provision ID');
for (const record of provisions) {
  assert.equal(sourcePassages[record.passage]?.doc, record.doc, record.id);
  assert(record.tags.length, 'Untagged provision: ' + record.id);
  for (const tag of record.tags) {
    assert(concepts[tag.concept] && tag.proofs.length, record.id + ' ' + tag.label);
    for (const id of tag.proofs) assert(sourcePassages[id], record.id + ' ' + id);
  }
}

for (const name of (await readdir(site)).filter(name => name.endsWith('.html'))) {
  const html = await readFile(new URL(name, site), 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    const url = new URL(path, site);
    if (url.protocol === 'file:') assert((await stat(url)).isFile(), name + ' ' + path);
  }
}
console.log(Object.keys(sourceDocuments).length + ' original PDFs, ' + Object.keys(sourcePassages).length +
  ' evidence passages and ' + provisions.length + ' mapped provisions verified.');
