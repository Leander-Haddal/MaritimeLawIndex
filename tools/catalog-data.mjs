import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

export async function readCatalog() {
  const catalog = await readFile(new URL('../site/js/source-catalog.js', import.meta.url), 'utf8');
  return runInNewContext(catalog + '\nsourceCatalog');
}
