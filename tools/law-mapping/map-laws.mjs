import {mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {readCatalog} from '../catalog-data.mjs';
import {draftCatalog, draftFile, summarize} from './drafts.mjs';
import {inputFiles, readLawFile} from './input.mjs';
import {renderReport} from './report.mjs';

const usage = `Optional offline helper for drafting and reviewing law and semantic maps.

Usage
  npm run map:laws -- [--out DIRECTORY] [--pages FIRST-LAST] FILE_OR_DIRECTORY ...
  npm run map:laws -- --catalog [--out DIRECTORY]

File mode accepts searchable PDFs and UTF-8 text. Directories are scanned for .pdf and .txt files, including subfolders.
Catalog mode uses the excerpts already in the Library. Both modes write law-maps.json and law-maps.html.
Default output directory is .work/law-maps.`;

function options(args) {
  const result = {paths:[],output:resolve('.work/law-maps'),catalog:false,range:null};
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--') {
      result.paths.push(...args.slice(index+1));
      break;
    }
    if (arg === '--catalog') {
      result.catalog = true;
    } else if (arg === '--out' || arg === '--pages') {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error(arg + ' requires a value.');
      if (arg === '--out') {
        result.output = resolve(value);
      } else {
        if (!/^\d+(?:-\d+)?$/.test(value)) throw new Error('Use --pages N or --pages FIRST-LAST.');
        const [first,last=first] = value.split('-').map(Number);
        result.range = [first,last];
      }
    } else if (arg.startsWith('-')) {
      throw new Error('Unknown option: ' + arg);
    } else {
      result.paths.push(arg);
    }
  }
  if (result.catalog && (result.paths.length || result.range)) throw new Error('--catalog uses only the existing Library excerpts.');
  if (!result.catalog && !result.paths.length) throw new Error('Supply at least one input file or directory. Use --help for usage.');
  return result;
}

async function main(args) {
  if (!args.length || args[0] === '--help' || args[0] === '-h') {
    console.log(usage);
    return;
  }
  const {paths,output,catalog,range} = options(args);
  const documents = catalog ? draftCatalog(await readCatalog()) : [];
  const errors = [];
  if (!catalog) {
    const files = await inputFiles(paths);
    if (range && files.length !== 1) throw new Error('--pages requires exactly one input file.');
    for (const path of files) {
      try {
        documents.push(draftFile(await readLawFile(path,range)));
      } catch (error) {
        errors.push({path,message:error.message});
      }
    }
  }
  const summary = summarize(documents.flatMap(doc=>doc.units));
  const report = {schemaVersion:1,profile:'nb',status:'draft',mode:catalog?'catalog':'files',summary,documents,errors};
  await mkdir(output,{recursive:true});
  await Promise.all([
    writeFile(join(output,'law-maps.json'),JSON.stringify(report,null,2)+'\n'),
    writeFile(join(output,'law-maps.html'),renderReport(report,output))
  ]);
  console.log(`${documents.length} sources, ${summary.units} text units, ${summary.ruleCandidates} rule candidates.`);
  console.log(`Review: ${join(output,'law-maps.html')}`);
  for (const {path,message} of errors) console.error(path + ': ' + message);
  if (errors.length) process.exitCode = 1;
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
