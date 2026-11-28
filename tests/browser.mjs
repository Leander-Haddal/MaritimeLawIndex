import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:4173/Vendanor/');
if (!base.pathname.endsWith('/')) base.pathname += '/';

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

async function verifyProvisionInspector(page) {
  await page.goto(base.href);
  const panel=page.locator('#evidence'),mode=panel.locator('h2'),reader=page.locator('#reader');
  const cargo=page.locator('#card-collision'),amendment=page.locator('#card-offshore');
  await page.locator('#outline summary').filter({hasText:'Construction'}).click();
  await page.locator('#index-tree .outline-link').filter({hasText:'Collision bulkheads and their position'}).click();
  await cargo.locator('.card-quote').click();
  assert.equal(await mode.textContent(),'Provision source');
  assert.equal(await panel.locator('h3').textContent(),'Collision bulkheads and their position');
  assert.equal(await panel.locator('.source-name').textContent(),'Forskrift om bygging, utrustning og tilsyn av mindre lasteskip');
  assert.equal(await panel.locator('.mark').count(),2);
  assert.match(await panel.locator('blockquote').textContent(),/forre perpendikulær/);
  assert.match(await panel.locator('.proof-meta').innerText(),/Sjøfartsdirektoratet/);
  assert.match(await panel.locator('.publisher-link').getAttribute('href'),/2025.*\.pdf#page=16$/);
  assert.equal(await reader.isVisible(),false);

  await cargo.locator('.more').click();
  assert.equal(await mode.textContent(),'Provision source');
  await cargo.getByRole('button',{name:'Norwegian flag',exact:true}).click();
  assert.equal(await mode.textContent(),'Tag evidence');
  assert.match(await panel.locator('.proof-meta').innerText(),/Inherited from § 1\(1\)/);
  assert.equal(await panel.locator('blockquote').textContent(),'norske lasteskip');
  await cargo.locator('.title-button').click();
  await reader.locator('[data-page="16"] canvas').waitFor();
  assert.match(await reader.locator('#local-pdf').getAttribute('href'),/2025-12-16-2652\.pdf#page=16&/);
  await reader.locator('#close-reader').click();
  assert.equal(await mode.textContent(),'Tag evidence');

  await page.locator('#outline summary').filter({hasText:'Amendments'}).click();
  await page.locator('#index-tree .outline-link').filter({hasText:'Offshore transfers'}).click();
  await amendment.getByRole('button',{name:'Offshore transfer',exact:true}).click();
  await panel.getByRole('button',{name:'Next',exact:true}).click();
  await panel.getByRole('button',{name:'Next',exact:true}).click();
  assert.match(await panel.locator('.proof-meta').innerText(),/FOR-2020-01-14-63/);
  await panel.getByRole('button',{name:'View original PDF'}).click();
  assert.match(await reader.locator('#local-pdf').getAttribute('href'),/2020-01-14-63\.pdf#page=1&/);
  await reader.locator('#close-reader').click();
  await amendment.locator('.section-id').press('Enter');
  assert.equal(await mode.textContent(),'Provision source');
  assert.match(await panel.locator('.proof-meta').innerText(),/FOR-2025-12-16-2652/);
  assert.equal(await panel.locator('.proof-nav').count(),0);

  await page.locator('#outline summary').filter({hasText:'Scope of application'}).click();
  await page.locator('#outline').getByRole('button',{name:/§ 1\(1\)\s*Passenger vessels in Norwegian waters/}).click();
  assert.match(await panel.locator('.source-name').textContent(),/fartøy under 24 meter/);
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Previous page'}).click();
  await cargo.locator('.card-meta').click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'evidence');
  await panel.getByRole('button',{name:'Back to provision'}).click();
  assert.equal(await cargo.locator('.section-id').evaluate(el=>el===document.activeElement),true);
  await widthFits(page);
  await page.locator('#query').fill('zzzzzz');
  assert.equal(await panel.locator('.proof-frame,.proof-meta').count(),0);
}

async function verifyProvisionPages(page) {
  await page.goto(base.href);
  const list=page.locator('#results'), index=page.locator('#outline'), pager=page.locator('#result-pagination');
  const next=pager.getByRole('button',{name:'Next page'}), prev=pager.getByRole('button',{name:'Previous page'});
  const ids=()=>list.locator('.card').evaluateAll(cards=>cards.map(card=>card.dataset.record));
  const records=['offshore','major-repairs','subdivision','collision','passenger-scope','cargo-scope','construction'];
  const indexPages=index.locator('.outline-page');
  const currentTitles=()=>list.locator('.title-button').allTextContents();
  const indexTitles=pageIndex=>indexPages.nth(pageIndex).locator('.outline-link span:last-child').allTextContents();
  assert.deepEqual(await index.getByRole('heading',{level:3}).allTextContents(),['Page 1','Page 2']);
  const construction=index.locator('summary').filter({hasText:'Construction'});
  await construction.press('Enter');
  assert.equal(await index.locator('.outline-group[open]').count(),1);
  assert.equal(await index.getByRole('button',{name:/Watertight subdivision/}).isVisible(),true);
  await construction.press('Space');
  assert.equal(await index.locator('.outline-group[open]').count(),0);
  assert.deepEqual(await indexTitles(0),await currentTitles());
  assert.deepEqual(await ids(),records.slice(0,4));
  assert.equal(await index.locator('.outline-link').count(),records.length);
  assert.equal(await prev.isDisabled(),true);
  await next.click();
  assert.deepEqual(await indexTitles(1),await currentTitles());
  assert.deepEqual(await ids(),records.slice(4));
  assert.equal(await next.isDisabled(),true);
  await prev.click();
  await construction.click();
  await index.getByRole('button',{name:/Watertight subdivision/}).click();
  await list.locator('.selected .tag').first().click();
  await list.locator('.selected .more').click();
  assert.deepEqual(await ids(),records.slice(0,4));
  const middle=page.locator('#provision-list');
  const naturalHeight=(await middle.boundingBox()).height;
  for (const selector of ['#outline','#evidence']) {
    const side=page.locator(selector);
    await side.evaluate(el=>{el.style.paddingBottom='2500px';});
    assert.ok((await side.boundingBox()).height>naturalHeight);
    assert.equal((await middle.boundingBox()).height,naturalHeight);
    assert.deepEqual(await ids(),records.slice(0,4));
    await side.evaluate(el=>el.style.removeProperty('padding-bottom'));
  }
  const cards=await list.boundingBox(), footer=await pager.boundingBox();
  assert.ok(footer.y>=cards.y+cards.height-1 && footer.y<cards.y+cards.height+20);
  await index.locator('summary').filter({hasText:'Transitional provisions'}).click();
  await index.getByRole('button',{name:/Construction dates and transitional rules/}).click();
  assert.deepEqual(await ids(),records.slice(4));
  assert.equal(await list.locator('.selected').getAttribute('data-record'),'construction');
  assert.equal(await page.locator('#evidence h3').textContent(),'Construction dates and transitional rules');
  const selectedCard=await list.locator('.selected').elementHandle();
  for (const width of [1920,820,390,3840]) {
    await page.setViewportSize({width,height:900});
    assert.equal(await index.locator('.outline-group[open]').count(),2);
    assert.deepEqual(await ids(),records.slice(4));
    assert.equal(await selectedCard.evaluate(card=>card.isConnected),true);
  }
  await prev.click();
  assert.deepEqual(await ids(),records.slice(0,4));
  await page.locator('#query').fill('Closed ship');
  await page.getByRole('option',{name:/Closed ship/}).click();
  assert.equal(await list.locator('.card').count(),2);
  assert.equal(await indexPages.count(),1);
  assert.equal(await index.locator('.outline-page-label').count(),0);
  assert.equal(await page.locator('#page-position').textContent(),'Page 1 of 1');
  assert.equal(await next.isDisabled(),true);
  assert.equal(await prev.isDisabled(),true);
  await page.getByRole('button',{name:'Remove Closed ship from Must include'}).click();
  assert.equal(await index.locator('.outline-link').count(),records.length);
  await page.locator('#any-tags .add-tag').click();
  await page.getByRole('option',{name:'Issuer',exact:true}).click();
  await page.locator('#any-tags select').selectOption('Sjøfartsdirektoratet');
  await indexPages.nth(1).locator('summary').click();
  assert.equal(await indexPages.nth(0).locator('.outline-group[open]').count(),0);
  await indexPages.nth(1).locator('.outline-source').first().click();
  assert.deepEqual(await indexTitles(1),await currentTitles());
  assert.equal(await indexPages.nth(0).locator('.outline-source').last().textContent(),
    await indexPages.nth(1).locator('.outline-source').first().textContent());
  await page.locator('#query').fill('zzzzzz');
  assert.equal(await pager.isVisible(),false);
  assert.equal(await indexPages.count(),0);
  assert.equal(await index.locator('.outline-link').count(),0);
}

async function verifySearchLayouts(page) {
  const sizes=[[320,568],[390,844],[767,432],[768,1024],[820,1180],[1024,768],[1199,800],[1200,800],
    [1280,720],[1920,1080],[2560,1440],[3840,2160]];
  const url=base.href;
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.goto(url);
    const outline=page.locator('#outline'), results=page.locator('#provision-list'), evidence=page.locator('#evidence');
    await widthFits(page);
    assert.equal(await page.locator('#results .card').count(),4);
    assert.equal(await page.locator('#page-position').innerText(),'Page 1 of 2');
    assert.equal(await outline.getByRole('heading',{name:'Section index'}).isVisible(),true);
    assert.equal(await outline.getByRole('heading',{name:'Page 2'}).isVisible(),true);
    assert.equal(await outline.locator('summary').filter({hasText:'Construction'}).isVisible(),true);
    assert.equal(await outline.locator('.outline-group[open]').count(),0);
    assert.equal(await outline.getByRole('button',{name:/Watertight subdivision/}).isVisible(),false);
    const indexBox=await outline.boundingBox(), resultBox=await results.boundingBox();
    if (width<768) {
      assert.equal(await evidence.isVisible(),false);
      assert.ok(resultBox.y>=indexBox.y+indexBox.height);
      const selected=page.locator('#results .selected .tag').first();
      await selected.click();
      assert.equal(await evidence.isVisible(),true);
      assert.equal(await results.isVisible(),false);
      await widthFits(page);
      await evidence.getByRole('button',{name:'Back to results'}).click();
      assert.equal(await results.isVisible(),true);
      assert.equal(await selected.evaluate(el=>el===document.activeElement),true);
    } else {
      const proofBox=await evidence.boundingBox();
      assert.ok(proofBox.x>=resultBox.x+resultBox.width && Math.abs(proofBox.y-resultBox.y)<1);
      if (width<1200) assert.ok(resultBox.y>=indexBox.y+indexBox.height);
      else assert.ok(resultBox.x>=indexBox.x+indexBox.width && Math.abs(indexBox.y-resultBox.y)<1);
      if (width===3840) {
        const box=await page.locator('#workspace').boundingBox();
        assert.ok(box.width<width && Math.abs(box.x-(width-box.width)/2)<1);
        assert.ok(await page.locator('html').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>16));
      }
    }
  }
}

async function verifySearchTouch(page) {
  await page.goto(base.href);
  const card=page.locator('#card-construction'), outline=page.locator('#outline'), evidence=page.locator('#evidence');
  await outline.locator('summary').filter({hasText:'Transitional provisions'}).tap();
  await outline.getByRole('button',{name:/Construction dates and transitional rules/}).tap();
  assert.equal(await outline.locator('.outline-group[open]').count(),1);
  await card.locator('.tag').first().tap();
  assert.equal(await evidence.isVisible(),true);
  const title=await evidence.locator('h3').innerText();
  await page.setViewportSize({width:844,height:390});
  assert.equal(await card.isVisible(),true);
  assert.equal(await evidence.locator('h3').innerText(),title);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await evidence.isVisible(),true);
  assert.equal(await card.isVisible(),false);
  await evidence.getByRole('button',{name:'Back to results'}).tap();
  assert.equal(await page.locator('#page-position').innerText(),'Page 2 of 2');
  await card.locator('.title-button').tap();
  await page.locator('#reader[open]').waitFor();
  await page.locator('#close-reader').tap();
  await page.locator('#query').tap();
  await page.locator('#query').fill('effective from between');
  await page.getByRole('option',{name:'Effective from between'}).tap();
  await page.setViewportSize({width:320,height:568});
  assert.equal(await page.locator('#must-tags input[type=date]').count(),2);
  await widthFits(page);
}

async function verifyProvisionMetadata(page) {
  await page.goto(base.href);
  const query = page.locator('#query');
  await query.fill('Sjøfartsdirektoratet');
  await page.getByRole('option', {name:'Issuer', exact:true}).click();
  const issuer = page.locator('#must-tags select');
  assert.equal(await issuer.inputValue(), '');
  await issuer.selectOption('Sjøfartsdirektoratet');
  assert.equal(await page.locator('#index-tree .outline-link').count(), 7);
  await query.fill('published');
  assert.equal(await page.locator('#tag-suggestions').getByRole('option').count(), 1);
  await page.getByRole('option', {name:'Published from', exact:true}).click();
  const publication = page.locator('#must-tags input[type=date]');
  assert.equal(await publication.inputValue(), '');
  await publication.fill('2021-11-02');
  assert.equal(await page.locator('#index-tree .outline-link').count(), 6);
  await page.locator('#outline summary').filter({hasText:'Construction'}).click();
  await page.locator('#index-tree .outline-link').filter({hasText:'Major repairs'}).click();
  const card = page.locator('#card-major-repairs');
  await card.getByRole('button', {name:'Effective from · 2021-09-19', exact:true}).click();
  const evidence = page.locator('#evidence');
  assert.match(await evidence.locator('blockquote').innerText(), /19\. september 2021/);
  assert.match(await evidence.locator('.crop img').getAttribute('src'), /repairs-254\.webp$/);
  await evidence.getByRole('button', {name:'Add to at least one of'}).click();
  const exactRange = page.locator('#any-tags').getByRole('group', {name:/Effective from between/});
  assert.equal(await exactRange.getByLabel('Start date (inclusive)').inputValue(), '2021-09-19');
  assert.equal(await exactRange.getByLabel('End date (inclusive)').inputValue(), '2021-09-19');
  assert.equal(await page.locator('#results .card').count(), 1);
  await page.goto(new URL('library.html#file=2020-01-14-63.pdf&view=semantic', base).href);
  const passage = page.locator('#passage-passenger-scope');
  assert.equal(await passage.locator('.provision-metadata .tag').count(), 3);
  await passage.getByRole('link', {name:'Effective from · 2020-02-01', exact:true}).click();
  assert.equal(await passage.locator('.analysis-evidence a').getAttribute('href'), 'pdf/2020-01-14-63.pdf#page=6');
  assert.equal(await passage.locator('.analysis-evidence img').evaluate(img => img.decode().then(() => img.naturalWidth > 0)), true);
}

async function verifyEffectiveDateFilters(page) {
  await page.goto(base.href);
  const query = page.locator('#query');
  const results = page.locator('#index-tree .outline-link');
  await query.fill('effective from');
  assert.deepEqual(await page.locator('#tag-suggestions strong').allTextContents(), [
    'Effective from before', 'Effective from after', 'Effective from between'
  ]);
  for (const [mode, count] of [['before', 1], ['after', 5]]) {
    await query.fill('effective from');
    await page.getByRole('option', {name:'Effective from ' + mode, exact:true}).click();
    const chip = page.locator('#must-tags .filter-chip');
    await chip.locator('input').fill('2021-09-19');
    assert.equal(await results.count(), count);
    await chip.locator('.remove-chip').click();
  }
  await query.fill('effective from between');
  await query.press('ArrowDown');
  await query.press('Enter');
  const chip = page.locator('#must-tags .filter-chip');
  const start = chip.getByLabel('Start date (inclusive)'), end = chip.getByLabel('End date (inclusive)');
  await end.fill('2021-09-19');
  assert.equal(await results.count(), 2);
  await start.fill('2026-01-01');
  assert.equal(await chip.getByRole('status').isVisible(), true);
  assert.equal(await results.count(), 0);
  await start.fill('2021-09-19');
  assert.equal(await chip.getByRole('status').isVisible(), false);
  assert.equal(await results.count(), 1);
  await chip.locator('.move-chip').dragTo(page.locator('#any-tags .add-tag'));
  assert.equal(await page.locator('#any-tags').getByLabel('End date (inclusive)').inputValue(), '2021-09-19');
  assert.match(await page.locator('#index-tree').innerText(), /2021-09-19 to 2021-09-19/);
  await page.setViewportSize({width:390, height:844});
  await widthFits(page);
}

async function verifyRepeatableChips(page) {
  await page.goto(base.href);
  const query = page.locator('#query');
  const must = page.locator('#must-tags .filter-chip');
  const any = page.locator('#any-tags .filter-chip');
  async function addLength(group) {
    await page.locator('#' + group + '-tags .add-tag').click();
    await query.fill('length');
    assert.equal(await page.locator('#tag-suggestions').getByRole('option').count(), 1);
    await page.getByRole('option', {name:'Length', exact:true}).click();
  }
  await addLength('must');
  await addLength('must');
  assert.equal(await must.count(), 2);
  assert.equal(await must.nth(1).locator('input').inputValue(), '');
  await must.nth(0).getByLabel('Length definition').selectOption('LOA');
  await must.nth(0).locator('input').fill('15');
  await must.nth(1).getByLabel('Length definition').selectOption('L');
  await must.nth(1).locator('input').fill('23');
  assert.equal(await page.locator('#index-tree .outline-link').count(), 1);
  assert.match(await page.locator('#results .card .title-button').innerText(), /Collision bulkheads/);
  await addLength('any');
  await any.getByLabel('Length definition').selectOption('L');
  await any.locator('input').fill('23');
  await must.nth(1).locator('.move-chip').dragTo(page.locator('#any-tags .add-tag'));
  assert.equal(await must.count(), 1);
  assert.equal(await any.count(), 2);
  await any.nth(0).locator('input').fill('24');
  assert.equal(await any.nth(1).locator('input').inputValue(), '23');
  await any.nth(1).locator('.remove-chip').click();
  assert.equal(await any.count(), 1);
  assert.equal(await page.locator('#index-tree .outline-link').count(), 0);
  await page.setViewportSize({width:390, height:844});
  await widthFits(page);
}

async function verifyLibraryReader(page) {
  const url = new URL('library.html', base).href;
  await page.goto(url);
  const panel = page.getByRole('tabpanel');
  const index = page.getByRole('navigation', {name:'Document index'});
  const tab = name => page.getByRole('tab', {name, exact:true});
  const file = name => index.getByTitle(name, {exact:true});
  const repairs = '2021-09-15-3116.pdf', cargo = '2025-12-16-2652.pdf', passenger = '2020-01-14-63.pdf';
  const issuer = index.locator('.index-authority');
  assert.deepEqual(await issuer.locator(':scope > summary').allTextContents(), ['Sjøfartsdirektoratet']);
  const norwegian = issuer.filter({hasText:'Sjøfartsdirektoratet'});
  assert.deepEqual(await norwegian.locator('.index-category > summary').allTextContents(), ['Amendments', 'Regulations']);
  const regulations = norwegian.locator('.index-category').filter({has:page.getByText('Regulations', {exact:true})});
  assert.deepEqual(await regulations.locator('.index-title > summary').allTextContents(), [
    'Construction and supervision of small cargo ships', 'Vessels of less than 24 metres carrying 12 passengers or fewer'
  ]);
  assert.deepEqual(await regulations.getByRole('button').allTextContents(), ['2025', '2020']);
  assert.equal(await file(repairs).textContent(), '2021');
  assert.equal(await index.getByRole('button').count(), 3);
  assert.ok((await panel.boundingBox()).width > 2 * (await index.boundingBox()).width);
  await file(cargo).click();
  assert.match(await panel.innerText(), /Sjøfartsdirektoratet/);
  assert.equal(await panel.locator('.coverage-list li').count(), 5);
  await tab('Info').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await panel.locator('iframe').getAttribute('src'), 'pdf/' + cargo);
  await file(repairs).click();
  const pdf = 'pdf/' + repairs;
  assert.equal(await panel.locator('iframe').getAttribute('src'), pdf);
  assert.equal(await panel.getByRole('link').getAttribute('href'), pdf);
  const response = await page.request.get(new URL(pdf, page.url()).href);
  assert.equal(response.status(), 200);
  assert.match(response.headers()['content-type'], /application\/pdf/);
  await tab('Logic map').click();
  const main = panel.locator('.rule-block').first();
  assert.deepEqual(await main.locator('.rule-operator').allTextContents(), ['IF','AND','OR','OR','OR','THEN','REF','ELSE']);
  assert.match(await main.innerText(), /Provision not triggered/);
  const classification = panel.locator('.rule-block').nth(1);
  assert.deepEqual(await classification.locator('.rule-operator').allTextContents(), ['IF','THEN NOT']);
  await classification.getByRole('link', {name:'Større endring', exact:true}).click();
  assert.match(await panel.locator('.analysis-evidence[open] img').getAttribute('alt'), /ikke anses som større endringer/);
  await panel.getByRole('link', {name:/Unntak · § 1 fjerde/}).click();
  assert.match(await panel.locator('.analysis-evidence[open] a').getAttribute('href'), /#page=2$/);
  await file(cargo).click();
  assert.equal(await panel.locator('article').count(), 5);
  const offshore = panel.locator('#passage-offshore');
  await offshore.getByRole('link', {name:'Passasjerforskriften · § 1 andre ledd'}).click();
  assert.equal(await offshore.locator('.analysis-evidence a').getAttribute('href'), 'pdf/' + passenger + '#page=1');
  await tab('Semantic').click();
  assert.equal(await panel.locator('.semantic-text').count(), 5);
  const small = panel.locator('#passage-subdivision');
  assert.equal(await small.locator('.semantic-text').innerText(),
    '(1) Lukket skip med største lengde under 15 meter skal ha minst to vanntette skott.');
  await small.locator('.semantic-phrase.role-criterion').click();
  assert.equal(await small.locator('.analysis-evidence img').getAttribute('alt'), 'største lengde under 15 meter');
  assert.match(await panel.locator('.word-total').innerText(), /words in 5 mapped provisions/);
  await page.setViewportSize({width:390, height:844});
  const drawer = page.locator('#library-index');
  await drawer.locator(':scope > summary').click();
  await file(passenger).click();
  assert.equal(await drawer.evaluate(el => el.open), false);
  assert.equal(await tab('Semantic').getAttribute('aria-selected'), 'true');
  assert.match(await panel.locator('.semantic-text').innerText(), /Svalbard/);
  await widthFits(page);
  await page.goto(url + '#file=' + repairs + '&view=logic');
  assert.equal(await panel.locator('.library-location').innerText(), repairs);
  assert.equal(await tab('Logic map').getAttribute('aria-selected'), 'true');
  await widthFits(page);
  const editionsByIssuer = await page.evaluate(() => {
    const tree = document.createElement('div');
    const editions = [
      ['first', 'Authority A', 2021], ['other', 'Authority B', 2020],
      ['revised', 'Authority A', 2023], ['reissued', 'Authority A', 2023]
    ].map(([key, authority, year]) => [key, {
      authority, category:'Regulations', title:'Navigation', year, published:String(year), pdf:key + '.pdf'
    }]);
    appendIndexGroups(tree, editions, ['authority', 'category', 'title']);
    return [...tree.querySelectorAll('.index-authority')].map(branch => ({
      issuer:branch.firstElementChild.textContent, titles:branch.querySelectorAll('.index-title').length,
      editions:[...branch.querySelectorAll('button')].map(button => [button.firstChild.textContent, button.title])
    }));
  });
  assert.deepEqual(editionsByIssuer, [
    {issuer:'Authority A', titles:1, editions:[['2023','reissued.pdf'],['2023','revised.pdf'],['2021','first.pdf']]},
    {issuer:'Authority B', titles:1, editions:[['2020','other.pdf']]}
  ]);
}

const browser = await chromium.launch({executablePath:browserPath(),headless:true});
try {
  const faults = [];
  const requested = process.argv.slice(2);
  const checks = [verifyProvisionInspector,verifyProvisionPages,verifySearchLayouts,verifySearchTouch,verifyProvisionMetadata,verifyEffectiveDateFilters,verifyRepeatableChips,verifyLibraryReader];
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
