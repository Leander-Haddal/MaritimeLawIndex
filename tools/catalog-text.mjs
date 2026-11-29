import {createHash} from 'node:crypto';
import {mkdir, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {readCatalog} from './catalog-data.mjs';
import {readPdfText} from './catalog-pdf.mjs';

const site = new URL('../site/', import.meta.url);
const output = new URL('text-index/', site);
const cache = new URL('../.work/catalog/pdf-text/', import.meta.url);
const {documents} = await readCatalog();
const files = Object.entries(documents);
await Promise.all([mkdir(output, {recursive:true}), mkdir(cache, {recursive:true})]);

async function replaceFile(path, data) {
  const temporary = new URL(path.href + `.tmp-${process.pid}`);
  try {
    await writeFile(temporary, data);
    await rename(temporary, path);
  } finally {
    await rm(temporary, {force:true});
  }
}

async function textRecord([key, doc]) {
  const cached = new URL(doc.sha256 + '.txt', cache);
  let text;
  try {
    text = await readFile(cached, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    text = await readPdfText(new URL(doc.pdf, site));
    await replaceFile(cached, text);
  }
  if (!text) throw new Error('Empty PDF text: ' + key);
  return [key, doc.sha256, text];
}

const shards = [];
for (let offset = 0; offset < files.length; offset += 40) {
  const batch = files.slice(offset, offset + 40);
  const rows = [];
  for (let start = 0; start < batch.length; start += 4) {
    rows.push(...await Promise.all(batch.slice(start, start + 4).map(textRecord)));
  }
  const content = JSON.stringify(rows);
  const name = 'text-' + createHash('sha256').update(content).digest('hex').slice(0, 24) + '.json';
  await replaceFile(new URL(name, output), content);
  shards.push(name);
  if ((offset + 40) % 200 === 0) console.log(`Indexed ${Math.min(offset + 40, files.length)}/${files.length} PDFs`);
}

const manifest = new URL('index.json', output);
await replaceFile(manifest, JSON.stringify({shards}) + '\n');
const live = new Set(shards);
for (const name of await readdir(output)) {
  if (/^text-[a-f0-9]{24}\.json$/.test(name) && !live.has(name)) await rm(new URL(name, output));
}
console.log(`Indexed ${files.length} PDFs in ${shards.length} text files.`);
