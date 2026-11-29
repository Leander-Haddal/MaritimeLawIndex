import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {readCatalog} from '../tools/catalog-data.mjs';

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:4173/MaritimeLawIndex/');
if (!base.pathname.endsWith('/')) base.pathname += '/';
const {documents:sourceDocuments} = await readCatalog();

function browserPath() {
  if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
  const candidates = [chromium.executablePath(),
    `${process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)'}/Microsoft/Edge/Application/msedge.exe`,
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/chromium', '/usr/bin/google-chrome'];
  const found = candidates.find(existsSync);
  assert.ok(found, 'Install Chromium for playwright-core or set BROWSER_PATH to Chrome or Edge.');
  return found;
}

async function widthFits(page) {
  const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(Math.max(...dimensions) <= page.viewportSize().width + 1,
    `Page overflow at ${page.url()}: ${dimensions.join(' / ')} on ${page.viewportSize().width}px`);
}

const entries = Object.entries(sourceDocuments);

async function verifyLibraryReader(page) {
  const url = base.href;
  await page.goto(url);
  const panel = page.getByRole('tabpanel'), index = page.getByRole('navigation',{name:'Document index'});
  const empty = page.getByText('Select a source edition from the index.');
  const tab = name => page.getByRole('tab',{name,exact:true});
  const file = doc => index.getByTitle(doc.filename,{exact:true});
  const openFile = async doc => {
    const ancestors = index.locator('.index-branch').filter({has:page.getByTitle(doc.filename,{exact:true})});
    for (const folder of await ancestors.all()) {
      if (await folder.getAttribute('open') === null) await folder.locator(':scope > summary').click();
    }
    await file(doc).click();
  };
  assert.equal(await index.locator('.library-entry').count(),entries.length);
  assert.equal(await index.locator('.index-branch[open]').count(),0);
  assert.equal(await index.locator('.library-entry[aria-current]').count(),0);
  assert.ok(await empty.isVisible());
  assert.ok(await panel.isHidden());
  assert.equal(await index.locator('.index-region > summary .index-folder-name').first().textContent(),'EU');
  assert.ok((await index.locator('.index-country > summary .index-folder-name').allTextContents()).includes('Norway'));
  assert.ok((await index.locator('.index-authority > summary .index-folder-name').allTextContents()).includes('Sjøfartsdirektoratet'));
  const folderCounts = await index.locator('.index-branch').evaluateAll(folders => folders.map(folder => [
    folder.querySelector(':scope > summary .index-folder-count').textContent,
    String(folder.querySelectorAll('.library-entry').length)
  ]));
  assert.ok(folderCounts.every(([shown, expected]) => shown === expected));

  const first = sourceDocuments.hviletid;
  await openFile(first);
  await tab('Info').focus();
  await page.keyboard.press('ArrowRight');
  const viewer = panel.locator('iframe');
  assert.equal(await viewer.getAttribute('src'),first.pdf+'#view=FitH&navpanes=0');
  assert.equal(await panel.locator('.library-heading').count(),0);
  assert.equal(await panel.locator(':scope > *').count(),1);
  assert.equal(await panel.locator(':scope > iframe.pdf-frame').count(),1);
  assert.equal(await panel.evaluate(el => getComputedStyle(el).padding),'0px');
  for (const [width, height] of [[1920,1080],[1440,900],[1024,768],[820,900],[720,900],[390,844],[320,640]]) {
    await page.setViewportSize({width,height});
    await widthFits(page);
    const frame = await viewer.boundingBox();
    assert.equal(frame.height,height * 2);
    const [search, must, any, sidebar, reader] = await page.locator('.library-layout').evaluate(layout =>
      ['.word-search','.filter-group.must','.filter-group.any','.library-index','.library-reader']
        .map(selector => layout.querySelector(selector).getBoundingClientRect().toJSON()));
    assert.equal(search.left,sidebar.left);
    assert.equal(search.right,reader.right);
    assert.ok(frame.x >= reader.left && frame.x+frame.width <= reader.right);
    if (width > 720) {
      assert.equal(sidebar.top,reader.top);
      assert.ok(sidebar.right < reader.left && reader.width > sidebar.width);
      assert.equal(must.top,any.top);
    } else {
      assert.equal(sidebar.width,reader.width);
      assert.ok(sidebar.bottom < reader.top && must.bottom < any.top);
    }
  }
  await page.setViewportSize({width:1440,height:960});
  await page.reload();
  assert.equal(await file(first).getAttribute('aria-current'),'true');
  assert.equal(await viewer.getAttribute('src'),first.pdf+'#view=FitH&navpanes=0');
  await file(first).click();
  assert.equal(page.url(),url);
  assert.equal(await index.locator('.library-entry[aria-current]').count(),0);
  assert.ok(await empty.isVisible());
  assert.ok(await panel.isHidden());
  assert.equal(await page.locator('#library-panel iframe').count(),0);
  const eu = entries.find(([,doc]) => doc.jurisdiction === 'EU')?.[1];
  for (const doc of [first, eu || sourceDocuments.slepetest]) {
    const label = doc.edition || doc.id;
    assert.ok((await file(doc).textContent()).startsWith(label));
    assert.ok((await file(doc).getAttribute('aria-label')).startsWith(doc.title + ', ' + label));
    await openFile(doc);
    await tab('Info').click();
    assert.equal(await panel.locator('.library-location').innerText(),doc.filename);
    assert.equal(await panel.getByRole('heading',{level:1}).innerText(),doc.title);
    assert.equal(await panel.getByRole('link',{name:'Publisher\u2019s PDF'}).getAttribute('href'),doc.publisher);
  }
  const last = entries.at(-1)[1];
  const legacy = new URL('library.html?from=bookmark',base);
  legacy.hash = new URLSearchParams({file:last.filename,view:'pdf'});
  await page.goto(legacy.href);
  await page.waitForURL(url+legacy.search+legacy.hash);
  assert.equal(await viewer.getAttribute('src'),last.pdf+'#view=FitH&navpanes=0');
  assert.equal(await tab('Original PDF').getAttribute('aria-selected'),'true');
  assert.ok(await file(last).isVisible());
  await page.setViewportSize({width:390,height:844});
  await index.locator('#library-index > summary').click();
  await widthFits(page);
  await openFile(first);
  assert.equal(await index.locator('#library-index').evaluate(el=>el.open),false);
  await widthFits(page);
  await index.locator('#library-index > summary').press('Enter');
  assert.equal(await index.locator('#library-index').evaluate(el=>el.open),true);
  await openFile(first);
  assert.ok(await empty.isVisible());
}

async function verifyLongPdf(page) {
  const doc = sourceDocuments['eu-32020r0411'];
  const url = new URL(base);
  url.hash = new URLSearchParams({file:doc.filename,view:'pdf'});
  await page.goto(url.href);
  const viewer = page.locator('iframe.pdf-frame');
  assert.equal(await viewer.getAttribute('src'),doc.pdf+'#view=FitH&navpanes=0');
  assert.equal(await viewer.getAttribute('scrolling'),'no');
  assert.equal((await viewer.boundingBox()).height,page.viewportSize().height * 2);

  const longTitle = sourceDocuments.kjonn;
  await page.setViewportSize({width:320,height:640});
  url.hash = new URLSearchParams({file:longTitle.filename,view:'info'});
  await page.goto(url.href);
  assert.equal(await page.locator('.library-location').innerText(),longTitle.filename);
  await widthFits(page);
}

async function verifyLibraryTags(page) {
  const first = sourceDocuments.hviletid;
  const second = sourceDocuments.slepetest;
  const url = new URL(base);
  url.hash = new URLSearchParams({file:first.filename,view:'info'});
  await page.goto(url.href);
  const field = page.getByRole('searchbox',{name:'Custom tag text'});
  const status = page.locator('#library-search-status');
  const index = page.getByRole('navigation',{name:'Document index'});
  const shown = () => index.locator('.library-entry:not([hidden])').evaluateAll(links => links.map(link => link.title).sort());
  const regionCount = index.locator('.index-region:not([hidden]) > summary .index-folder-count');
  const remove = term => page.getByRole('button',{name:'Remove tag '+term,exact:true}).click();
  const add = async (term, group) => {
    await field.fill(term);
    if (group) await page.getByRole('button',{name:`Add ${group} tag`,exact:true}).click();
    else await field.press('Enter');
    await status.filter({hasNotText:'Searching source PDFs'}).waitFor({state:'attached'});
  };
  assert.equal((await shown()).length,entries.length);

  await page.getByRole('button',{name:'Add OR tag',exact:true}).click();
  await add('AVSPASERING');
  assert.deepEqual(await shown(),[first.filename]);
  assert.equal(await status.textContent(),'');
  assert.equal(await regionCount.textContent(),'1');
  assert.equal(await index.locator('.index-title:not([hidden])').count(),1);
  assert.ok(await page.locator('#library-any-tags .library-tag').getByText('AVSPASERING').isVisible());

  await add('strømhastighet','OR');
  assert.deepEqual(await shown(),[first.filename,second.filename].sort());
  assert.equal(await regionCount.textContent(),'2');

  await add('strømhastighet');
  assert.deepEqual(await shown(),[second.filename]);
  assert.equal(await page.locator('.library-location').innerText(),first.filename);

  await add('avspasering','AND');
  assert.deepEqual(await shown(),[]);
  assert.equal(await index.locator('.index-branch:not([hidden])').count(),0);
  assert.equal(await status.innerText(),'No sources match these tags.');

  await page.locator('#library-must-tags').getByRole('button',{name:'Remove tag strømhastighet',exact:true}).click();
  assert.deepEqual(await shown(),[first.filename]);
  await remove('avspasering');
  await remove('strømhastighet');
  await remove('AVSPASERING');
  assert.equal((await shown()).length,entries.length);
  assert.equal(await regionCount.textContent(),String(entries.length));
  assert.ok(await index.getByTitle(first.filename,{exact:true}).isVisible());
  assert.equal(await index.getByTitle(first.filename,{exact:true}).getAttribute('aria-current'),'true');
}

async function verifyLibraryTagDragging(page) {
  const first = sourceDocuments.hviletid;
  const second = sourceDocuments.slepetest;
  const url = new URL(base);
  url.hash = new URLSearchParams({file:first.filename,view:'info'});
  await page.goto(url.href);
  const field = page.getByRole('searchbox',{name:'Custom tag text'});
  const must = page.locator('#library-must-tags');
  const any = page.locator('#library-any-tags');
  const labels = list => list.locator('.library-tag-label').allTextContents();
  const chip = (list, term) => list.locator('.library-tag').filter({hasText:term});
  const label = (list, term) => chip(list, term).locator('.library-tag-label');
  const dragButton = (list, term) => chip(list, term).getByRole('button',{name:`Move ${term}`,exact:false});
  const shown = () => page.locator('.library-entry:not([hidden])').evaluateAll(links => links.map(link => link.title).sort());
  const add = async term => {
    await field.fill(term);
    await field.press('Enter');
  };
  const drag = async (from, to, place = .5) => {
    const start = await from.boundingBox();
    const end = await to.boundingBox();
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(end.x + end.width * place, end.y + end.height / 2, {steps:12});
    await page.mouse.up();
  };
  await add('avspasering');
  await add('strømhastighet');
  await page.getByText('No sources match these tags.',{exact:true}).waitFor();
  assert.deepEqual(await labels(must),['avspasering','strømhastighet']);

  await drag(label(must,'strømhastighet'), chip(must,'avspasering'), .15);
  assert.deepEqual(await labels(must),['strømhastighet','avspasering']);
  await drag(label(must,'strømhastighet'), field);
  assert.deepEqual(await labels(must),['strømhastighet','avspasering']);

  await drag(label(must,'avspasering'), any.locator('.add-tag'));
  assert.deepEqual(await labels(any),['avspasering']);
  await drag(label(must,'strømhastighet'), chip(any,'avspasering'), .15);
  assert.deepEqual(await labels(must),[]);
  assert.deepEqual(await labels(any),['strømhastighet','avspasering']);
  assert.deepEqual(await shown(),[first.filename,second.filename].sort());
  await dragButton(any,'avspasering').press('ArrowLeft');
  assert.deepEqual(await labels(any),['avspasering','strømhastighet']);
  await dragButton(any,'avspasering').press('ArrowRight');
  assert.deepEqual(await labels(any),['strømhastighet','avspasering']);
  await dragButton(any,'avspasering').press('Enter');
  assert.deepEqual(await labels(must),['avspasering']);
  assert.deepEqual(await shown(),[]);

  await add('STRØMHASTIGHET');
  await drag(label(must,'STRØMHASTIGHET'), any.locator('.add-tag'));
  assert.deepEqual(await labels(must),['avspasering']);
  assert.deepEqual(await labels(any),['strømhastighet']);
  await any.getByRole('button',{name:'Remove tag strømhastighet'}).click();
  assert.deepEqual(await shown(),[first.filename]);
  assert.equal(await any.locator('.add-tag').evaluate(button => button === document.activeElement),true);
}

async function verifyLibraryTagTouch(page) {
  await page.goto(base.href);
  const field = page.getByRole('searchbox');
  await field.fill('avspasering');
  await field.press('Enter');
  const label = page.locator('#library-must-tags .library-tag-label');
  const source = await label.boundingBox();
  const target = await page.locator('#library-any-tags .add-tag').boundingBox();
  const from = {x:source.x + source.width / 2,y:source.y + source.height / 2};
  const to = {x:target.x + target.width / 2,y:target.y + target.height / 2};
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
  for (let step = 1; step <= 10; step++) {
    const x = from.x + (to.x - from.x) * step / 10;
    const y = from.y + (to.y - from.y) * step / 10;
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
  }
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.locator('#library-any-tags').getByText('avspasering',{exact:true}).waitFor();
  assert.equal(await label.count(),0);
  await widthFits(page);
}

async function verifyPdfTagMatches(page) {
  const doc = sourceDocuments.hviletid;
  const url = new URL(base);
  url.hash = new URLSearchParams({file:doc.filename,view:'info'});
  await page.goto(url.href);
  const query = page.getByRole('searchbox');
  const viewer = page.locator('iframe.pdf-frame');
  const label = term => page.getByText(term,{exact:true}).and(page.locator('.library-tag-label'));
  const remove = term => page.getByRole('button',{name:`Remove tag ${term}`,exact:true}).click();
  async function highlightedPdf() {
    await page.locator('iframe.pdf-frame[src^="blob:"][src$="#view=FitH&navpanes=0"]').waitFor();
    return (await viewer.getAttribute('src')).split('#')[0];
  }
  for (const term of ['hviletid','avspasering','lengre friperioder']) {
    await query.fill(term);
    if (term === 'lengre friperioder') await page.getByRole('button',{name:'Add OR tag',exact:true}).click();
    else await query.press('Enter');
  }
  await page.locator('.library-entry[aria-current]:not([hidden])').waitFor({state:'attached'});
  await label('avspasering').click();
  assert.equal(page.url(),url.href);
  assert.equal(await viewer.count(),0);
  await page.getByRole('tab',{name:'Original PDF'}).click();
  const copy = await highlightedPdf();
  const summary = await page.evaluate(async ({copy, source}) => {
    const {loadPdfSource} = await import(new URL('js/pdf-loader.js',document.baseURI).href);
    const original = await loadPdfSource({url:new URL(source,document.baseURI).href});
    const annotated = await loadPdfSource({url:copy});
    try {
      const [originalPdf, annotatedPdf] = await Promise.all([original.promise,annotated.promise]);
      const result = {pageCount:annotatedPdf.numPages, missingPages:[], markedPages:0, colors:[], sameText:true};
      for (let number = 1; number <= originalPdf.numPages; number++) {
        const [before, after] = await Promise.all([originalPdf.getPage(number), annotatedPdf.getPage(number)]);
        const {items} = await before.getTextContent();
        const text = items.map(item => item.str ?? '').join('').toLowerCase();
        const annotations = (await after.getAnnotations()).filter(item => item.subtype === 'Highlight');
        const required = annotations.find(item => Array.from(item.color).join(',') === '45,203,176');
        const matches = [...text.matchAll(/hviletid|avspasering/g)].length;
        if (matches && (!required || required.quadPoints.length / 8 < matches)) result.missingPages.push(number);
        if (required) result.markedPages++;
        if (number === 34) {
          result.colors = annotations.map(item => Array.from(item.color).join(',')).sort();
          result.sameText = (await after.getTextContent()).items.map(item => item.str ?? '').join('').toLowerCase() === text;
        }
      }
      return result;
    } finally {
      await Promise.all([original.destroy(),annotated.destroy()]);
    }
  }, {copy, source:doc.pdf});
  assert.equal(summary.pageCount,doc.pages);
  assert.ok(summary.markedPages > 5);
  assert.deepEqual(summary.missingPages,[]);
  assert.deepEqual(summary.colors,['255,180,52','45,203,176']);
  assert.equal(summary.sameText,true);
  await label('avspasering').click();
  assert.equal(await viewer.getAttribute('src'),copy+'#view=FitH&navpanes=0');
  await remove('hviletid');
  await remove('avspasering');
  assert.notEqual(await highlightedPdf(),copy);
  await remove('lengre friperioder');
  assert.equal(await viewer.getAttribute('src'),doc.pdf+'#view=FitH&navpanes=0');

  await query.fill('strømhastighet');
  await query.press('Enter');
  await page.locator('.library-entry[aria-current][hidden]').waitFor({state:'attached'});
  url.hash = new URLSearchParams({file:sourceDocuments.slepetest.filename,view:'pdf'});
  await page.goto(url.href);
  await highlightedPdf();
}

async function verifyTagExcerpts(page) {
  const doc = sourceDocuments.hviletid;
  const url = new URL(base);
  url.hash = new URLSearchParams({file:doc.filename,view:'info'});
  await page.goto(url.href);
  const panel = page.getByRole('tabpanel');
  const tabs = page.getByRole('tab');
  assert.deepEqual(await tabs.allTextContents(),['Info','Original PDF','Tags']);
  await tabs.first().press('End');
  url.hash = new URLSearchParams({file:doc.filename,view:'tags'});
  assert.equal(page.url(),url.href);
  await panel.getByText('Add a search tag to see matching excerpts.').waitFor();

  const field = page.getByRole('searchbox');
  for (const term of ['AVSPASERING','lengre friperioder']) {
    await field.fill(term);
    await field.press('Enter');
  }
  const section = panel.locator('.tag-excerpt').filter({has:page.getByRole('heading',{name:'Fravik ved tariffavtaler',exact:true})});
  await section.locator('mark').filter({hasText:'avspasering'}).waitFor();
  assert.deepEqual(await section.locator('mark').allTextContents(),['lengre friperioder','avspasering']);
  await page.setViewportSize({width:390,height:844});
  await widthFits(page);
  await section.getByRole('button',{name:'Open PDF at page 34'}).click();
  await panel.locator('iframe.pdf-frame[src^="blob:"][src$="#page=34&view=FitH&navpanes=0"]').waitFor();

  await page.getByRole('tab',{name:'Tags',exact:true}).click();
  await page.getByRole('button',{name:'Remove tag AVSPASERING',exact:true}).click();
  await section.locator('mark').filter({hasText:'lengre friperioder'}).waitFor();
  assert.deepEqual(await section.locator('mark').allTextContents(),['lengre friperioder']);
  await page.getByRole('button',{name:'Remove tag lengre friperioder',exact:true}).click();
  await field.fill('strømhastighet');
  await field.press('Enter');
  await panel.getByText('No active tags match this PDF.').waitFor();
}

const browser = await chromium.launch({executablePath:browserPath(),headless:true});
try {
  const faults = [];
  const requested = process.argv.slice(2);
  const checks = [verifyLibraryReader,verifyLongPdf,verifyLibraryTags,verifyLibraryTagDragging,
    verifyLibraryTagTouch,verifyPdfTagMatches,verifyTagExcerpts];
  assert.ok(requested.every(name => checks.some(check => check.name===name)), 'Unknown browser check name');
  for (const check of checks.filter(item => !requested.length || requested.includes(item.name))) {
    const options = check === verifyLibraryTagTouch
      ? {viewport:{width:390,height:844},hasTouch:true,isMobile:true}
      : {viewport:{width:1440,height:960}};
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', error => faults.push(error.message));
    page.on('response', response => {
      if (response.url().startsWith(base.href) && response.status() >= 400) faults.push(`${response.status()} ${response.url()}`);
    });
    try { await check(page); }
    catch (error) {
      const state = await page.locator('#library-search-status').allTextContents();
      console.error(`${check.name} at ${page.url()}`, state, faults);
      throw error;
    } finally { await context.close(); }
    console.log(`${check.name} passed`);
  }
  assert.deepEqual(faults, []);
  console.log('Browser checks passed.');
} finally { await browser.close(); }
