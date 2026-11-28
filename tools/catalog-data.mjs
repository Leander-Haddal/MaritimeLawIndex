import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const site = new URL('../site/', import.meta.url);
const catalogScripts = ['js/source-catalog.js','js/source-data.js','js/collection.js','js/library-annotations.js','js/library-logic.js'];

export function editionMapPaths(doc) {
  return ['logic','semantic'].map(map => doc.assetFolder + '/' + map + '/map.js');
}

export async function readCatalog() {
  const scripts = await Promise.all(catalogScripts.map(path => readFile(new URL(path,site),'utf8')));
  return runInNewContext(scripts.join('\n')+
    '\n({sourceDocuments,sourcePassages,sourceImagePath,provisions,concepts,libraryRules,passageSteps,analyzePassage,semanticRoles})');
}
