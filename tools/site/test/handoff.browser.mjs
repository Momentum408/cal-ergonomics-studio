// The Truly handoff in a real browser, on plain static hosting under the GitHub Pages subpath.
//   NODE_PATH=$(npm root -g) node tools/site/test/handoff.browser.mjs [--shots=dir]
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {serve} from '../serve.mjs';
const {chromium} = createRequire(import.meta.url)('playwright');
const shots = process.argv.find(a => a.startsWith('--shots='))?.slice(8);
const {url, close} = await serve(), browser = await chromium.launch();
const wide = {viewport: {width: 1280, height: 900}}, phone = {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true};
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
let failed = 0, n = 0;
async function step(name, size, fn) {
  if (only && !name.includes(only)) return;
  const context = await browser.newContext(size), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(15000);
  try { await fn(page, context); assert.deepEqual(errors, []); n++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').slice(0, 6).join('\n     ')); }
  await context.close();
}
const shot = (page, name) => shots && page.screenshot({path: `${shots}/${name}.png`});
const product = q => `${url}products/truly/index.html${q}`;
const builder = page => page.waitForSelector('[data-bld-add]');
const studio = async page => { await page.waitForURL(/catalogue\/index\.html/); await page.waitForSelector('#inspector[open]'); await page.waitForFunction(() => document.querySelector('#spec-code').textContent); };
const title = page => page.textContent('#detail-title');
const pick = (page, group, value) => page.evaluate(([g, v]) => { const el = [...document.querySelectorAll('[data-builder] input[type=radio]')].find(i => i.dataset.group === g && i.value === v); if (!el) throw Error('no ' + g + ' ' + v); el.click(); }, [group, value]);
const MODELS = ['TY608', 'TY618', 'TY628', 'TY64a8', 'TY64b8', 'TY668', 'TY67b8 (formerly TY678)', 'TY68b8 (formerly TY688)'];

for (const [label, size] of [['1280', wide], ['390', phone]]) {
  await step(`${label}: both buttons open every Truly model as itself`, size, async page => {
    for (const model of MODELS) {
      const code = model.split(' ')[0];
      await page.goto(product('')); await page.evaluate(m => { const s = document.querySelector('[data-model-select]'); s.value = m; s.dispatchEvent(new Event('change', {bubbles: true})); }, model);
      await page.waitForFunction(c => document.querySelector('.truly-cta [data-studio=inspect]').href.includes('m=' + c), code);
      const tour = await page.getAttribute('.truly-cta [data-studio=tour]', 'href');
      await page.click('.truly-cta [data-studio=inspect]'); await studio(page);
      assert.ok((await title(page)).endsWith(code), `${code} opened ${await title(page)}`);
      assert.ok(!page.url().includes('?'), page.url());
      await page.evaluate(() => sessionStorage.clear()); await page.goto('about:blank');
      await page.goto(new URL(tour, product('')).href); await page.waitForSelector('#catalogue-tour[open]');
      assert.equal(await page.isVisible('#tour-note'), code !== 'TY64a8');
      await page.click('#tour-customize'); await page.waitForSelector('#inspector[open]');
      assert.ok((await title(page)).endsWith(code), `tour: ${code} opened ${await title(page)}`);
    }
  });
  await step(`${label}: options, quantity, room and project go there and come back`, size, async page => {
    await page.goto(product('?m=TY608#builder')); await builder(page);
    await page.evaluate(() => localStorage.setItem('cal-project-board-v1-name', 'Synthetic Clinic'));
    for (const [g, v] of [['Seat Sizes', 'TYF'], ['Arms', 'KR200 | AVERAGE Height'], ['PolyBack and Nameplate Color', 'BL03'], ['Base Package', 'STDP'], ['Headrest', 'THR'], ['Memory Foam', 'CFT']]) await pick(page, g, v);
    await page.fill('#bld-qty', '14'); await page.dispatchEvent('#bld-qty', 'change'); await page.selectOption('#bld-room', 'healthcare');
    const href = await page.getAttribute('.truly-cta [data-studio=inspect]', 'href'); assert.ok(!/Synthetic|Clinic/.test(href));
    await shot(page, `product-${label}`);
    await page.click('.truly-cta [data-studio=inspect]'); await studio(page);
    const code = await page.textContent('#spec-code');
    for (const c of ['TY608', 'TYF', 'KR200', 'BL03', 'STDP', 'THR', 'CFT']) assert.ok(code.includes(c), `${c} in ${code}`);
    assert.equal(await page.inputValue('#quantity'), '14'); assert.equal(await page.inputValue('#board-space'), 'healthcare'); assert.equal(await page.inputValue('#spec-project'), 'Synthetic Clinic');
    assert.equal(await page.isVisible('#handoff'), false);
    await page.waitForTimeout(1500); await shot(page, `studio-${label}`);
    // change one part only the studio has, then go back
    await page.evaluate(() => { const i = inspected.parts.findIndex(p => p.key === 'seatFabric'); choosePart(i); chooseOption(inspected.parts[i].options.findIndex(o => o.code === '3800')); });
    await page.fill('#quantity', '15'); await page.reload(); await studio(page); assert.equal(await page.inputValue('#quantity'), '15');
    await page.click('#back-to-product'); await builder(page);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cal-spec-truly')));
    assert.equal(saved.model, 'TY608'); assert.equal(saved.qty, 15); assert.equal(saved.room, 'healthcare'); assert.deepEqual(saved.studio, {seatFabric: '3800'});
    assert.deepEqual(['Seat Sizes', 'Arms', 'PolyBack and Nameplate Color', 'Base Package', 'Headrest', 'Memory Foam'].map(g => saved.opts[g]), ['TYF', 'KR200 | AVERAGE Height', 'BL03', 'STDP', 'THR', 'CFT']);
    await page.waitForFunction(() => /chosen in 3D Studio/.test(document.querySelector('.bld-out').textContent)); await shot(page, `return-${label}`);
    await page.click('[data-bld-add]');
    const board = await page.evaluate(() => calBoard.items); assert.equal(board.length, 1); assert.equal(board[0].qty, 15); assert.equal(board[0].space, 'healthcare');
  });
  await step(`${label}: what the studio doesn't have is said, kept and never swapped`, size, async page => {
    await page.goto(product('?m=TY6-TS#builder')); await builder(page);
    assert.equal(await page.isVisible('.truly-cta [data-studio=inspect]'), false); assert.equal(await page.isVisible('.stage-3d'), false); assert.match(await page.textContent('[data-studio-gone]'), /TY6-TS isn’t in 3D Studio/);
    await page.waitForTimeout(800); assert.equal(await page.locator('[data-bld-3d]').count(), 0);
    await shot(page, `unsupported-product-${label}`);
    await page.goto(`${url}catalogue/index.html?m=TY6-TS#truly/inspect`); await studio(page);
    assert.match(await page.textContent('#handoff'), /TY6-TS isn’t in 3D Studio.*for reference only/); assert.equal(await page.isVisible('#board-add'), false); assert.equal(await page.isVisible('#request-quote'), false);
    await page.goto(product('?m=TY628&o=Arms:AR11#builder')); await builder(page);
    await page.waitForFunction(() => /Not shown in the 3D view: Arms AR11/.test(document.querySelector('[data-builder]').textContent));
    await page.click('.truly-cta [data-studio=inspect]'); await studio(page);
    assert.match(await page.textContent('#handoff'), /Arms AR11 isn’t in 3D Studio/); assert.equal(await page.isVisible('#board-add'), false); await shot(page, `unsupported-studio-${label}`);
    await page.click('#handoff a'); await builder(page);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cal-spec-truly')).opts.Arms), 'AR11');
    await page.click('.truly-cta [data-studio=inspect]'); await studio(page); await page.click('#handoff button');
    assert.equal(await page.isVisible('#board-add'), true); assert.ok((await title(page)).endsWith('TY628'));
  });
}
await step('a board line opens with its room and quantity and is updated, not duplicated', wide, async page => {
  await page.goto(product('')); await page.evaluate(() => { calBoard.addConfigured('truly', 'labs', 'Bench', 6, {spec: 'TY618', title: 'Truly. TY618', opts: [['Model', 'TY618']], unit: null, pv: 'Model selected on the product page', at: '2026-12-22', link: location.href + '?m=TY618'}); calBoard.items[0].note = 'Window side'; localStorage.setItem('cal-project-board-v1', JSON.stringify(calBoard.items)); });
  await page.reload(); await page.evaluate(() => calBoard.open()); await page.click('.board-kind a'); await builder(page);
  assert.equal(await page.inputValue('#bld-qty'), '6'); assert.equal(await page.inputValue('#bld-room'), 'labs'); assert.match(await page.textContent('[data-bld-add]'), /Update/);
  await page.click('.truly-cta [data-studio=inspect]'); await studio(page);
  assert.equal(await page.inputValue('#quantity'), '6'); assert.equal(await page.inputValue('#board-space'), 'labs'); await page.click('#board-add-btn'); await page.waitForFunction(() => /updated/.test(document.querySelector('#board-status').textContent));
  const items = await page.evaluate(() => JSON.parse(localStorage.getItem('cal-project-board-v1')));
  assert.equal(items.length, 1); assert.equal(items[0].qty, 6); assert.equal(items[0].note, 'Window side'); assert.equal(items[0].zone, 'Bench'); assert.match(items[0].cfg.spec, /^TY618-/);
});
await step('a link never overwrites someone\'s own work without a way back', wide, async page => {
  await page.goto(product('?m=TY668#builder')); await builder(page); await pick(page, 'Seat Sizes', 'TYP');
  await page.goto(product('?m=TY608&o=Seat%2520Sizes:TYF#builder')); await builder(page); await page.click('[data-bld-before]');
  assert.deepEqual(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('cal-spec-truly')); return [s.model, s.opts['Seat Sizes']]; }), ['TY668', 'TYP']);
  await page.goto(`${url}catalogue/index.html?m=TY628#truly/inspect`); await studio(page); await page.goto('about:blank');
  await page.goto(`${url}catalogue/index.html?m=TY608#truly/inspect`); await studio(page); assert.ok((await title(page)).endsWith('TY608'));
  await page.click('#handoff button'); assert.ok((await title(page)).endsWith('TY628'));
});
await step('unknown models and options that no longer apply are named', wide, async page => {
  await page.goto(product('?m=TY999#builder')); await builder(page); assert.match(await page.textContent('.bld-notice'), /TY999 isn’t in OM’s current list/);
  await page.goto(product('?m=' + encodeURIComponent('TY628 · TYS · ZZ9') + '#builder')); await builder(page);
  assert.match(await page.textContent('.bld-notice'), /Not offered for TY628.*ZZ9/); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('cal-spec-truly')).model), 'TY628');
});
await browser.close(); close();
console.log(`${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
