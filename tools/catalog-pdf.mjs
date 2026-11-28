import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {openLawPdf} from './law-mapping/input.mjs';

const site = new URL('../site/',import.meta.url);

function lineLayout(items, view, pdfjs) {
  const lines = [];
  let value = '', boxes = [];
  function flush() {
    const text = value.replace(/\s+/gu,' ').trim();
    if (text && boxes.length) lines.push({text,box:[
      Math.min(...boxes.map(box=>box[0])), Math.min(...boxes.map(box=>box[1])),
      Math.max(...boxes.map(box=>box[2])), Math.max(...boxes.map(box=>box[3]))
    ]});
    value = '';
    boxes = [];
  }
  for (const item of items) {
    if (item.str.trim() && item.width>0) {
      const transform = pdfjs.Util.transform(view.transform,item.transform);
      const height = Math.hypot(transform[2],transform[3]);
      const box = [Math.max(0,transform[4]), Math.max(0,transform[5]-.95*height),
        Math.min(view.width,transform[4]+item.width), Math.min(view.height,transform[5]+.21*height)];
      if (box[2]>box[0]&&box[3]>box[1]) boxes.push(box);
    }
    value += item.str;
    if (item.hasEOL) flush();
  }
  flush();
  return lines;
}

async function inspect(bytes) {
  const {task,pdfjs} = await openLawPdf(bytes);
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let number=1;number<=pdf.numPages;number++) {
      const page = await pdf.getPage(number);
      const view = page.getViewport({scale:1});
      const {items} = await page.getTextContent({disableNormalization:true});
      pages.push({number,size:[view.width,view.height],lines:lineLayout(items,view,pdfjs)});
      page.cleanup();
    }
    return pages;
  } finally {await task.destroy();}
}

function browserPath() {
  return [process.env.BROWSER_PATH,chromium.executablePath(),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','/usr/bin/chromium','/usr/bin/google-chrome']
    .find(path=>path&&existsSync(path));
}

async function render(bytes, directory, pages) {
  const executablePath = browserPath();
  if (!executablePath) throw new Error('Install Edge or Chromium or set BROWSER_PATH to render PDF evidence.');
  const assets = new Set(['/js/pdf-loader.js','/vendor/pdfjs.mjs','/vendor/pdf.worker.mjs','/vendor/cmaps.json','/vendor/fonts.json']);
  const server = createServer(async (request,response)=>{
    if (request.url === '/') {response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>PDF evidence</title>');return;}
    if (!assets.has(request.url)) {response.writeHead(404).end();return;}
    try {
      const data = await readFile(new URL('.'+request.url,site));
      response.setHeader('Content-Type',request.url.endsWith('.json')?'application/json':'text/javascript');
      response.end(data);
    } catch {response.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  let browser;
  try {
    browser = await chromium.launch({executablePath,headless:true});
    const tab = await browser.newPage();
    await tab.goto('http://127.0.0.1:'+server.address().port+'/');
    await tab.evaluate(async bytes=>{
      const {loadPdfSource} = await import('/js/pdf-loader.js');
      const task = await loadPdfSource({data:Uint8Array.from(atob(bytes),value=>value.charCodeAt(0))});
      window.evidenceDocument = await task.promise;
    },bytes.toString('base64'));
    for (const number of pages) {
      const base64 = await tab.evaluate(async number=>{
        const page = await window.evidenceDocument.getPage(number);
        const viewport = page.getViewport({scale:1.65});
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
        const data = canvas.toDataURL('image/webp',.86);
        if (!data.startsWith('data:image/webp;base64,')) throw new Error('WebP encoding unavailable');
        page.cleanup();
        return data.split(',')[1];
      },number);
      await writeFile(join(directory,number+'.webp'),Buffer.from(base64,'base64'));
    }
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

const [action,file,directory,...pages] = process.argv.slice(2);
try {
  const bytes = await readFile(file);
  if (action==='inspect') process.stdout.write(JSON.stringify(await inspect(bytes)));
  else if (action==='render') await render(bytes,directory,pages.map(Number));
  else throw new Error('Use inspect or render.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
