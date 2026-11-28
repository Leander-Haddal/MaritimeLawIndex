import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
import {readCatalog} from '../tools/catalog-data.mjs';

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:4173/MaritimeLawIndex/');
if (!base.pathname.endsWith('/')) base.pathname += '/';
const {sourceDocuments, sourcePassages, provisions} = await readCatalog();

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

const mapped = new Map(provisions.map(record => [record.id, record]));
const entries = Object.entries(sourceDocuments);
const resultLinks = page => page.locator('#index-tree .outline-link');
const resultCards = page => page.locator('#results .card');
const tagProof = (record, concept) => record.tags.find(tag => tag.concept === concept);

async function openTag(page, name, group='must') {
  await page.locator('#'+group+'-tags .add-tag').click();
  await page.locator('#query').fill(name);
  await page.getByRole('option', {name, exact:true}).click();
}

async function verifyProvisionInspector(page) {
  await page.goto(base.href);
  const card = resultCards(page).first();
  const record = mapped.get(await card.getAttribute('data-record'));
  const source = sourceDocuments[record.doc], proof = sourcePassages[record.passage];
  const panel = page.locator('#evidence');
  await card.locator('.section-id').click();
  assert.equal(await panel.locator('h2').textContent(),'Provision source');
  assert.equal(await panel.locator('h3').textContent(),record.title);
  assert.equal(await panel.locator('.proof-quote').textContent(),proof.text);
  assert.equal(await panel.locator('.mark').count(),proof.boxes.length);
  assert.equal(await panel.locator('img').evaluate(img => img.decode().then(() => img.naturalWidth > 0)),true);
  const chip = card.locator('.tag').first();
  const label = await chip.textContent();
  await chip.click();
  assert.equal(await panel.locator('h2').textContent(),'Tag evidence');
  assert.equal(await panel.locator('h3').textContent(),label);
  await card.locator('.title-button').click();
  const reader = page.locator('#reader');
  await reader.locator('[data-page="'+proof.page+'"] canvas').waitFor();
  assert.match(await reader.locator('#local-pdf').getAttribute('href'),/^assets\//);
  assert.ok((await reader.locator('#local-pdf').getAttribute('href')).startsWith(source.pdf+'#page='+proof.page+'&'));
  await reader.locator('#close-reader').click();
  await page.locator('#query').fill('zzzzzzzzzz');
  assert.equal(await panel.locator('.proof-frame,.proof-meta').count(),0);
}

async function verifyProvisionPages(page) {
  await page.goto(base.href);
  const outline = page.locator('#outline'), pages = outline.locator('.outline-page');
  const previous = page.getByRole('button',{name:'Previous page'}), next = page.getByRole('button',{name:'Next page'});
  const totalPages = Math.ceil(provisions.length/4);
  assert.equal(await pages.count(),totalPages);
  assert.equal(await previous.isDisabled(),true);
  const seen = new Set();
  for (let number=1; number<=totalPages; number++) {
    const titles = await pages.nth(number-1).locator('.outline-link > span:last-child').allTextContents();
    assert.deepEqual(await resultCards(page).locator('.title-button').allTextContents(),titles);
    for (const id of await resultCards(page).evaluateAll(cards => cards.map(card => card.dataset.record))) {
      assert.ok(!seen.has(id),id);
      seen.add(id);
    }
    assert.equal(await page.locator('#page-position').textContent(),'Page '+number+' of '+totalPages);
    if (number<totalPages) await next.click();
  }
  assert.equal(seen.size,provisions.length);
  assert.equal(await next.isDisabled(),true);
  const firstGroup = pages.first().locator('details').first();
  await firstGroup.locator('summary').press('Enter');
  await firstGroup.locator('.outline-link').first().click();
  assert.equal(await page.locator('#page-position').textContent(),'Page 1 of '+totalPages);
  assert.equal(await previous.isDisabled(),true);
  await page.locator('#query').fill('zzzzzzzzzz');
  assert.equal(await pages.count(),0);
}

async function verifySourceResults(page) {
  await page.goto(base.href);
  const level = page.getByRole('group',{name:'Result level'});
  const provisionMode = level.getByRole('radio',{name:'Provisions'});
  const sourceMode = level.getByRole('radio',{name:'Sources'});
  assert.equal(await provisionMode.isChecked(),true);
  await provisionMode.press('ArrowRight');
  assert.equal(await sourceMode.isChecked(),true);
  assert.equal(await resultLinks(page).count(),entries.length);
  assert.equal(await page.getByRole('heading',{name:'Source index'}).isVisible(),true);
  const source = resultCards(page).first();
  const key = (await source.getAttribute('data-record')).slice('source-'.length);
  const doc = sourceDocuments[key];
  assert.equal(await source.locator('.title-button').textContent(),doc.title);
  assert.equal(await page.locator('#evidence h2').textContent(),'Source details');
  await source.locator('.tag').first().click();
  assert.equal(await page.locator('#evidence h2').textContent(),'Tag evidence');
  const query = page.locator('#query');
  await query.fill(doc.id);
  assert.equal(await resultLinks(page).count(),1);
  await level.getByText('Provisions',{exact:true}).click();
  assert.equal(await query.inputValue(),doc.id);
  assert.equal(await resultLinks(page).count(),provisions.filter(record => record.doc===key).length);
  await level.getByText('Sources',{exact:true}).click();
  await page.setViewportSize({width:320,height:650});
  await resultCards(page).first().locator('.tag').first().click();
  await widthFits(page);
  await page.locator('#evidence').getByRole('button',{name:'Back to results'}).click();
  assert.equal(await resultCards(page).first().isVisible(),true);
  await query.fill('zzzzzzzzzz');
  assert.equal(await page.getByRole('heading',{name:'No matching sources'}).isVisible(),true);
  await page.getByRole('button',{name:'Clear search and filters'}).click();
  assert.equal(await sourceMode.isChecked(),true);
  assert.equal(await resultLinks(page).count(),entries.length);
}

async function verifySearchLayouts(page) {
  const sizes = [[320,568],[390,844],[767,432],[768,1024],[820,1180],[1024,768],[1199,800],
    [1200,800],[1280,720],[1920,1080],[2560,1440],[3840,2160]];
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.goto(base.href);
    const outline = page.locator('#outline'), results = page.locator('#provision-list'), evidence = page.locator('#evidence');
    await widthFits(page);
    assert.equal(await resultCards(page).count(),Math.min(4,provisions.length));
    assert.equal(await outline.getByRole('heading',{name:'Section index'}).isVisible(),true);
    assert.equal(await outline.locator('.outline-group[open]').count(),0);
    const indexBox = await outline.boundingBox(), resultBox = await results.boundingBox();
    if (width<768) {
      assert.equal(await evidence.isVisible(),false);
      assert.ok(resultBox.y>=indexBox.y+indexBox.height);
      const selected = resultCards(page).first().locator('.tag').first();
      await selected.click();
      assert.equal(await evidence.isVisible(),true);
      assert.equal(await results.isVisible(),false);
      await widthFits(page);
      await evidence.getByRole('button',{name:'Back to results'}).click();
      assert.equal(await selected.evaluate(el=>el===document.activeElement),true);
    } else {
      const proofBox = await evidence.boundingBox();
      assert.ok(proofBox.x>=resultBox.x+resultBox.width && Math.abs(proofBox.y-resultBox.y)<1);
      if (width<1200) assert.ok(resultBox.y>=indexBox.y+indexBox.height);
      else assert.ok(resultBox.x>=indexBox.x+indexBox.width && Math.abs(indexBox.y-resultBox.y)<1);
      if (width===3840) {
        const box = await page.locator('#workspace').boundingBox();
        assert.ok(box.width<width && Math.abs(box.x-(width-box.width)/2)<1);
        assert.ok(await page.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>16));
      }
    }
  }
}

async function verifySearchTouch(page) {
  await page.goto(base.href);
  const group = page.locator('#outline .outline-page').last().locator('details').first();
  const evidence = page.locator('#evidence');
  await group.locator('summary').tap();
  await group.locator('.outline-link').first().tap();
  const card = page.locator('#results .selected');
  await card.locator('.tag').first().tap();
  assert.equal(await evidence.isVisible(),true);
  const title = await evidence.locator('h3').innerText();
  await page.setViewportSize({width:844,height:390});
  assert.equal(await card.isVisible(),true);
  assert.equal(await evidence.locator('h3').innerText(),title);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await card.isVisible(),false);
  await evidence.getByRole('button',{name:'Back to results'}).tap();
  await card.locator('.title-button').tap();
  await page.locator('#reader[open]').waitFor();
  await page.locator('#close-reader').tap();
  await widthFits(page);
}

async function verifyProvisionMetadata(page) {
  await page.goto(base.href);
  await openTag(page,'Issuer');
  const issuer = page.locator('#must-tags select');
  assert.equal(await issuer.inputValue(),'');
  const values = await issuer.locator('option').evaluateAll(options=>options.map(option => option.value).slice(1));
  const expected = [...new Set(provisions.map(record=>tagProof(record,'issuer')?.criterion.value).filter(Boolean))].sort();
  assert.deepEqual(values,expected);
  if (expected.length) {
    await issuer.selectOption(expected[0]);
    assert.equal(await resultLinks(page).count(),provisions.filter(record=>tagProof(record,'issuer')?.criterion.value===expected[0]).length);
    await resultCards(page).first().getByRole('button',{name:'Issuer · '+expected[0],exact:true}).click();
    assert.match(await page.locator('#evidence blockquote').textContent(),/Sjøfartsdirektoratet/i);
  }
  await page.locator('#must-tags .remove-chip').click();
  await openTag(page,'Published from');
  const date = provisions.map(record=>tagProof(record,'published')?.criterion.value).filter(Boolean).sort().at(-1) || '2026-01-01';
  await page.locator('#must-tags input[type=date]').fill(date);
  assert.equal(await resultLinks(page).count(),provisions.filter(record=>(tagProof(record,'published')?.criterion.value || '') >= date).length);
}

async function verifyEffectiveDateFilters(page) {
  await page.goto(base.href);
  const date = provisions.map(record=>tagProof(record,'effectiveFrom')?.criterion.value).find(Boolean) || '2026-01-01';
  for (const [mode,matches] of [['before',value=>value<date], ['after',value=>value>date]]) {
    await openTag(page,'Effective from '+mode);
    const chip = page.locator('#must-tags .filter-chip');
    await chip.locator('input').fill(date);
    const count = provisions.filter(record=>{
      const value=tagProof(record,'effectiveFrom')?.criterion.value;
      return value && matches(value);
    }).length;
    assert.equal(await resultLinks(page).count(),count);
    await chip.locator('.remove-chip').click();
  }
  await openTag(page,'Effective from between');
  const chip = page.locator('#must-tags .filter-chip');
  const start = chip.getByLabel('Start date (inclusive)'), end = chip.getByLabel('End date (inclusive)');
  await end.fill(date);
  await start.fill('2099-01-01');
  assert.equal(await chip.getByRole('status').isVisible(),true);
  assert.equal(await resultLinks(page).count(),0);
  await start.fill(date);
  assert.equal(await chip.getByRole('status').isVisible(),false);
  assert.equal(await resultLinks(page).count(),provisions.filter(record=>tagProof(record,'effectiveFrom')?.criterion.value===date).length);
  await chip.locator('.move-chip').dragTo(page.locator('#any-tags .add-tag'));
  assert.equal(await page.locator('#any-tags').getByLabel('End date (inclusive)').inputValue(),date);
}

async function verifyRepeatableChips(page) {
  await page.goto(base.href);
  const must = page.locator('#must-tags .filter-chip'), any = page.locator('#any-tags .filter-chip');
  await openTag(page,'Length');
  await openTag(page,'Length');
  assert.equal(await must.count(),2);
  await must.nth(0).getByLabel('Length definition').selectOption('LOA');
  await must.nth(0).locator('input').fill('15');
  await must.nth(1).getByLabel('Length definition').selectOption('L');
  await must.nth(1).locator('input').fill('23');
  await openTag(page,'Length','any');
  await any.getByLabel('Length definition').selectOption('L');
  await any.locator('input').fill('23');
  await must.nth(1).locator('.move-chip').dragTo(page.locator('#any-tags .add-tag'));
  assert.equal(await must.count(),1);
  assert.equal(await any.count(),2);
  await any.nth(0).locator('input').fill('24');
  assert.equal(await any.nth(1).locator('input').inputValue(),'23');
  await any.nth(1).locator('.remove-chip').click();
  assert.equal(await any.count(),1);
  await page.setViewportSize({width:390,height:844});
  await widthFits(page);
}

async function verifyLibraryReader(page) {
  const url = new URL('library.html',base).href;
  await page.goto(url);
  const panel = page.getByRole('tabpanel'), index = page.getByRole('navigation',{name:'Document index'});
  const tab = name => page.getByRole('tab',{name,exact:true});
  const file = doc => index.getByTitle(doc.filename,{exact:true});
  assert.equal(await index.locator('.library-entry').count(),entries.length);
  assert.equal(await index.locator('.index-region > summary').first().textContent(),'EU');
  assert.equal(await index.locator('.index-country > summary').first().textContent(),'Norway');
  assert.equal(await index.locator('.index-authority > summary').first().textContent(),'Sjøfartsdirektoratet');

  const first = entries[0][1];
  await file(first).click();
  await tab('Info').focus();
  await page.keyboard.press('ArrowRight');
  const viewer = panel.locator('iframe');
  assert.equal(await viewer.getAttribute('src'),first.pdf);
  assert.equal(await panel.getByRole('link',{name:'Open PDF in a new tab'}).getAttribute('href'),first.pdf);
  for (const width of [1440,820,390]) {
    await page.setViewportSize({width,height:900});
    await widthFits(page);
    const frame = await viewer.boundingBox();
    assert.ok(frame.height > 900*.74 && frame.x >= 0 && frame.x+frame.width <= width);
  }
  await page.setViewportSize({width:1440,height:960});
  for (const [key,doc] of entries) {
    const records = provisions.filter(record=>record.doc===key);
    await file(doc).click();
    await tab('Info').click();
    assert.equal(await panel.locator('.coverage-list li').count(),records.length);
    await tab('Logic map').click();
    assert.equal(await panel.locator('article').count(),records.length);
    const logic = panel.locator('.logic-phrase').first();
    await logic.click();
    assert.equal(await panel.locator('.analysis-evidence[open] img').evaluate(img=>img.decode().then(()=>img.naturalWidth>0)),true);
    await tab('Semantic').click();
    assert.equal(await panel.locator('.semantic-text').count(),records.length);
    const semantic = panel.locator('.semantic-phrase').first();
    await semantic.click();
    const excerpt = panel.locator('.analysis-evidence[open]');
    assert.equal(await excerpt.locator('a').getAttribute('href'),await semantic.getAttribute('href'));
    assert.equal(await excerpt.locator('img').evaluate(img=>img.decode().then(()=>img.naturalWidth>0)),true);
  }
  const last = entries.at(-1)[1];
  await page.goto(url+'#file='+encodeURIComponent(last.filename)+'&view=logic');
  assert.equal(await panel.locator('.library-location').innerText(),last.filename);
  assert.equal(await tab('Logic map').getAttribute('aria-selected'),'true');
  await page.setViewportSize({width:390,height:844});
  await index.locator('#library-index > summary').click();
  await file(first).click();
  assert.equal(await index.locator('#library-index').evaluate(el=>el.open),false);
  await widthFits(page);
}

const browser = await chromium.launch({executablePath:browserPath(),headless:true});
try {
  const faults = [];
  const requested = process.argv.slice(2);
  const checks = [verifyProvisionInspector,verifyProvisionPages,verifySourceResults,verifySearchLayouts,verifySearchTouch,verifyProvisionMetadata,verifyEffectiveDateFilters,verifyRepeatableChips,verifyLibraryReader];
  assert.ok(requested.every(name => checks.some(check => check.name===name)), 'Unknown browser check name');
  for (const check of checks.filter(item => !requested.length || requested.includes(item.name))) {
    const context = await browser.newContext(check === verifySearchTouch
      ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true}
      : {viewport:{width:1440,height:960}});
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', error => faults.push(error.message));
    page.on('response', response => {
      if (response.url().startsWith(base.href) && response.status() >= 400) faults.push(`${response.status()} ${response.url()}`);
    });
    try { await check(page); }
    catch (error) {
      const state = await page.locator('#search-status').allTextContents();
      console.error(`${check.name} at ${page.url()}`, state, faults);
      throw error;
    } finally { await context.close(); }
    console.log(`${check.name} passed`);
  }
  assert.deepEqual(faults, []);
  console.log('Browser checks passed.');
} finally { await browser.close(); }
