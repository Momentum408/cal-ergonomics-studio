// The designer's workspace in real browsers, with a rep answering: node portal/test/designer.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/designer.
import assert from 'node:assert/strict';
import {mkdirSync, statSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, must, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/designer/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [];
let step = 0; const ok = m => console.log(`✓ ${String(++step).padStart(2)} ${m}`);
// every tool of the workspace is on screen at each width, says where you are, and opens by tap and by keyboard
async function everyTool(page, home, labels) {
  for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 800}); await page.goto(at(home));
    for (const [i, label] of labels.entries()) { const tab = page.locator('.tabs a').nth(i), more = page.locator('[data-tabs-more]'); assert.equal((await tab.textContent()).trim(), label);
      if (!await tab.isVisible()) { const m = await more.boundingBox(); assert.ok(width < 760 && m.x + m.width <= width && m.height >= 44, `the button for the rest is in view at ${width}`); if (width === 390) await more.click(); else { await more.focus(); await page.keyboard.press('Enter'); assert.ok(await page.evaluate(() => document.activeElement.matches('.tabs li.extra a')), 'the keyboard goes on from the first link it shows'); } }
      const b = await tab.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= width, `${label} is in view at ${width}`); if (width < 760) assert.ok(b.height >= 44, `${label} is big enough to tap`);
      if (width === 390) await tab.click(); else { if (!await page.locator('.tabs.open').count()) await page.locator('.who summary').focus(); for (let n = 0; n < 24 && !await tab.evaluate(e => e === document.activeElement); n++) await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); }
      await page.waitForFunction(l => document.readyState !== 'loading' && document.querySelector('.tabs [aria-current]')?.textContent === l, label); await fits(page, `${label} at ${width}`); } }
}
const make = async (who, name, company) => { const p = await createPerson({email: `${who}.${run}@${who}.test`, password: randomBytes(12).toString('hex'), name}); if (company) p.company = await must(rpc(p.token, 'create_company', {p_name: company})); return p; };
async function device(size = {width: 1280, height: 900}) {
  const page = await (await browser.newContext({viewport: size, deviceScaleFactor: 2, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(`${page.url()}: ${e.message}`)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); return page;
}
async function login(page, p) {
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn');
  if (p.secret) { await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); } await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
}
const shot = (page, name) => page.screenshot({path: `${shots}${name}.png`, fullPage: true});
// nothing may be cut off sideways, and everything pressable is big enough on a phone
async function fits(page, name) { const r = await page.evaluate(() => ({over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('main button:not(.vh), main .btn, main select, main input:not([type=hidden]):not([type=checkbox]):not([type=radio])')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height < 40).map(e => e.outerHTML.slice(0, 80))})); assert.ok(r.over <= 0, `${name} is ${r.over}px too wide`); assert.deepEqual(r.small, [], name); }
const noPrice = async (page, name) => assert.doesNotMatch(await page.locator('main').innerText(), /\$\s?\d|995|1,?250|estimate/i, name + ' shows no price');

const [dee, cal, rae0] = await Promise.all([make('dee', 'Dee Designer', 'Alder Studio'), make('cal', 'Cleo Client', 'Cleo Clinic'), make('rae', 'Rae Rep')]);
const rae = await enrolMfa(rae0); sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'); update portal.companies set kind = 'design' where id = '${dee.company}'`);
const truly = (code, back, color) => ({spec: `${code}|${color}`, title: 'Truly ' + code, head: back, opts: [['Back', back], ['Fabric', color], ['Casters', 'Carpet']], unit: 995.5, pv: 'OM 2026 list', at: '2026-12-21'});
const items = [{id: 'truly', space: 'healthcare', zone: 'Reception', qty: 4, note: 'Match the oak', cfg: truly('TR-MB', 'Mesh back', 'Myth Charcoal')}, {id: 'truly', space: 'healthcare', zone: 'Nurse station', qty: 6, note: '', cfg: truly('TR-UB', 'Upholstered back', 'Comfortknit Teal')},
  {id: 'truly', space: 'healthcare', zone: 'Nurse station', qty: 2, note: '', cfg: truly('TR-MB', 'Mesh back', 'Myth Charcoal')}, {id: 'glass-boards', space: 'healthcare', zone: 'Nurse station', qty: 1, note: ''}];
await must(rpc(dee.token, 'save_board', {p_company: dee.company, p_project: null, p_name: 'Bayview clinic', p_items: items, p_expected_version: null, p_save_key: randomUUID()}));

// room and notes are folded away on every line
const notes = page => page.locator('details.line-more').evaluateAll(all => all.forEach(d => { d.open = true; }));
try {
  const desk = await device(), phone = await device({width: 390, height: 844}), c = `/portal/c/${dee.company}`;
  await login(desk, dee); assert.deepEqual(await desk.locator('.tabs a').allInnerTexts(), ['Home', 'Projects', 'Orders', 'Spec boards', 'Library', 'Compare', 'CAD and files', 'Samples and requests', 'Loans and service']); await shot(desk, '01-projects');
  await desk.click('.tabs >> text=Spec boards'); await desk.waitForSelector('.empty'); await shot(desk, '02-boards-empty');
  await desk.fill('[name=name]', 'Bayview, level 2'); await desk.fill('[name=client]', 'Bayview Health'); await desk.selectOption('[name=project]', {label: 'Bayview clinic (4 lines)'}); await desk.click('text=Create board'); await desk.waitForSelector('.room-edit');
  const boardURL = desk.url(); assert.equal(await desk.locator('.room-edit').count(), 2); assert.deepEqual(await desk.locator('.room-head input').evaluateAll(i => i.map(x => x.value)), ['Healthcare · Reception', 'Healthcare · Nurse station']); await noPrice(desk, 'board');
  ok('a spec board starts from a project, room by room, with its variants and quantities and without prices');

  await desk.locator('.room-head input').first().fill('Reception'); await desk.locator('.room-head input').nth(1).fill('Nurse station');
  const refs = desk.locator('[name^=ref_]'); for (const [i, v] of ['CH-1', 'CH-2', 'CH-1', 'GB-1'].entries()) await refs.nth(i).fill(v);
  await notes(desk); await desk.locator('[name^=memo_]').first().fill('Client dislikes teal'); await desk.locator('[name^=choice_]').nth(1).selectOption('alternate');
  await desk.selectOption('[name=add]', 'product:om5-active'); await desk.selectOption('[name=add_in]', {label: 'Healthcare · Reception'}); await desk.fill('[name=add_qty]', '12'); await desk.click('text=Add product'); await desk.waitForURL('**saved=1*');
  assert.equal(await desk.locator('.room-edit').first().locator('.spec-lines li').count(), 2, 'adding keeps what was typed'); assert.equal(await refs.first().inputValue(), 'CH-1'); assert.equal(await desk.locator('.alternate').count(), 1);
  await desk.fill('[name=new_room]', 'Break room'); await desk.click('text=Add room'); await desk.waitForFunction(() => document.querySelectorAll('.room-edit').length === 3);
  await desk.locator('[name^=in_]').nth(1).selectOption({label: 'Break room'}); await notes(desk); await desk.locator('[name^=note_]').first().fill('Arms fold back'); await desk.keyboard.press('Enter'); await desk.waitForFunction(() => document.querySelectorAll('.room-edit')[2]?.querySelectorAll('.spec-lines li').length === 1);
  ok('rooms, references, quantities, alternates, moves and private notes all save together, Enter included'); await shot(desk, '03-board');

  // two people edit at once
  const other = await device(); await login(other, dee); await other.goto(boardURL); await desk.locator('[name^=qty_]').first().fill('5'); await desk.locator('.savebar button').click(); await desk.waitForFunction(() => document.querySelector('[name^=qty_]')?.value === '5' && location.search);
  await other.locator('[name^=qty_]').first().fill('9'); await other.locator('.savebar button').click(); await other.waitForSelector('.error'); assert.match(await other.innerText('.error'), /colleague changed this board/); assert.equal(await other.locator('[name^=qty_]').first().inputValue(), '5');
  await other.locator('[name^=qty_]').first().evaluate(i => { i.type = 'text'; i.value = '2.5'; }); await notes(other); await other.locator('[name^=note_]').first().fill('typed and kept'); await other.locator('.savebar button').click(); await other.waitForSelector('.error'); assert.match(await other.innerText('.error'), /whole numbers/); assert.equal(await other.locator('[name^=note_]').first().inputValue(), 'typed and kept');
  ok('a stale copy cannot overwrite a colleague, and a wrong quantity keeps everything else that was typed');

  await desk.locator('.spec-lines li').first().getByText('Save to library').click(); await desk.waitForURL('**saved=library*'); await desk.goto(at(c + '/library')); await desk.check('text=Truly TR-UB'); await desk.click('text=Add selected'); await desk.waitForURL('**done=added');
  assert.match(await desk.locator('section.card', {has: desk.locator('.variants')}).innerText(), /2 variants/); await noPrice(desk, 'library');
  // an unfinished configuration from a product page
  await desk.goto(at('/products/om5-active/index.html#builder')); await desk.waitForSelector('#bld-model', {state: 'attached'}); await desk.click('.bld-change summary'); await desk.selectOption('#bld-model', 'OM5-AS'); await desk.locator('.bld-group .opt').first().click(); await desk.waitForTimeout(150);
  await desk.goto(at(c + '/library')); await desk.waitForSelector('[data-drafts]:not([hidden])'); assert.match(await desk.innerText('[data-drafts]'), /OM5 Active® OM5-AS 1 option chosen/); await desk.click('[data-drafts] button'); await desk.waitForURL('**done=added'); assert.match(await desk.innerText('main'), /OM5 Active® OM5-AS/); assert.equal(await desk.locator('[data-drafts]:not([hidden])').count(), 0); await shot(desk, '04-library');
  ok('exact configurations go to the library from a board, a project and an unfinished product page, as separate variants');

  await desk.goto(at(c + '/compare')); const spec = await desk.locator('[name=a] optgroup').first().locator('option').evaluateAll(o => o.map(x => [x.value, x.textContent])); const om5 = spec.find(([, t]) => /OM5-AS/.test(t))[0], tr = spec.find(([, t]) => /TR-MB/.test(t))[0];
  await desk.selectOption('[name=a]', om5); await desk.selectOption('[name=b]', tr); await desk.selectOption('[name=c]', 'product:werksy'); await desk.click('form[method=get] .btn'); await desk.waitForSelector('table.compare'); const table = await desk.innerText('table.compare'); assert.match(table, /Overall Width/); assert.match(table, /Not published/); assert.match(table, /Differs/); assert.match(table, /No Arms/, 'options are named, not coded'); assert.match(table, /Choose a model first/); assert.match(table, /No published data for this model/, 'a chosen model the maker has not published says so'); await noPrice(desk, 'compare');
  await desk.fill('[name=note]', 'OM5 for the break room.'); await desk.click('text=Save comparison'); await desk.waitForURL(/compare\/[0-9a-f-]{36}$/); await shot(desk, '05-compare'); await desk.goto(at(c + '/compare')); assert.equal(await desk.locator('.plain a').count(), 1);
  // every Truly the real 3D configurator can make, as it writes them, finds its own published figures
  const studioPage = await device(); await studioPage.goto(at('/catalogue/index.html')); const built = await studioPage.evaluate(() => { const c = chairCatalogue.find(x => x.slug === 'truly'), at = c.parts.findIndex(p => p.key === 'mechanism'); return c.parts[at].options.map((o, i) => { configuration(c).indices[at] = i; return boardCfg(c); }); });
  assert.equal(built.length, 8); await must(rpc(dee.token, 'save_specs', {p_company: dee.company, p_items: built.map(cfg => ({id: 'truly', cfg}))}));
  await desk.goto(at(c + '/compare')); const all = await desk.locator('[name=a] optgroup').first().locator('option').evaluateAll(o => o.map(x => [x.value, x.textContent])), pickOf = code => all.find(([, t]) => t.startsWith('Truly. ' + code + ' '))[0];
  for (const codes of [['TY67b8', 'TY68b8', 'TY608', 'TY618'], ['TY628', 'TY64a8', 'TY64b8', 'TY668']]) { await desk.goto(at(`${c}/compare?` + codes.map((x, i) => `${'abcd'[i]}=${encodeURIComponent(pickOf(x))}`).join('&'))); const t = await desk.innerText('table.compare'); assert.match(t, /Overall Width[\s\S]*27″/); assert.doesNotMatch(t, /Choose a model first|No published data/); if (codes[0] === 'TY67b8') await shot(desk, '05-compare-truly'); }
  await studioPage.close(); ok('all eight Truly models from the real configurator, TY67b8 and TY68b8 included, find their published figures'); await desk.goto(at(c + '/compare'));
  ok('three products compare side by side from published facts, gaps say so, and the comparison is kept');

  await desk.goto(at(c + '/files')); const rows = await desk.innerText('table'); assert.match(rows, /Published/); assert.match(rows, /Ask Cal/); assert.match(rows, /Glass/); await shot(desk, '06-files');
  await desk.goto(at(c + '/files/om5-active')); const links = await desk.locator('main a[target=_blank]').evaluateAll(a => a.map(x => x.href)); assert.ok(links.some(l => /OM5Active\.zip/.test(l)) && links.some(l => /REVIT\.zip/.test(l))); assert.ok(!links.some(l => /price/i.test(l)), 'no price list here'); await shot(desk, '07-files-product');
  await desk.goto(at(c + '/files/glass-boards')); assert.match(await desk.innerText('main'), /Not published:/); await desk.click('text=Send request'); await desk.waitForURL(/requests\/[0-9a-f-]{36}$/); const fileURL = desk.url(); assert.match(await desk.innerText('main'), /Requested/);
  ok('published CAD, Revit and documents open per product, price lists are left out, and a missing file becomes a request');

  await desk.goto(boardURL); await desk.click('text=Request samples'); await desk.waitForSelector('[name=what_0]'); await desk.fill('[name=what_0]', 'Myth Charcoal memo sample'); await desk.selectOption('[name=extra]', 'product:lorien'); await desk.fill('[name=what_extra]', 'Finish chips'); await desk.fill('[name=needed_by]', '2020-01-01'); await desk.fill('[name=ship_to]', 'Alder Studio\n12 Test St, San Jose'); await desk.click('text=Send to Cal'); await desk.waitForSelector('.error'); assert.equal(await desk.inputValue('[name=what_0]'), 'Myth Charcoal memo sample', 'a mistake keeps the form');
  await desk.fill('[name=needed_by]', '2031-01-15'); await shot(desk, '08-samples-new'); await desk.click('text=Send to Cal'); await desk.waitForURL(/requests\/[0-9a-f-]{36}$/); const sampleURL = desk.url(), sid = sampleURL.split('/').pop();
  const rep = await device(); await login(rep, rae); await rep.click('.tabs >> text=Samples and files'); await rep.click(`a[href$="${sid}"]`); assert.match(await rep.innerText('main'), /Myth Charcoal memo sample/); assert.match(await rep.innerText('main'), /12 Test St/);
  await rep.selectOption('[name=status]', 'sent'); await rep.click('aside .btn'); await rep.waitForSelector('.error'); assert.match(await rep.innerText('.error'), /what was sent/); await rep.selectOption('[name=status]', 'sent'); await rep.fill('[name=body]', 'Two memos by ground, arriving Thursday. Lorien chips are not made.'); await shot(rep, '09-rep-samples'); await rep.click('aside .btn'); await rep.waitForSelector('.track [aria-current]'); assert.match(await rep.innerText('.track [aria-current]'), /On its way/);
  await desk.reload(); assert.match(await desk.innerText('main'), /On its way[\s\S]*arriving Thursday/); await desk.fill('[name=body]', 'Thank you'); await desk.click('text=Send message'); await desk.waitForSelector('.thread .mine >> text=Thank you'); await shot(desk, '10-sample-status');
  await rep.goto(at('/portal/team/samples/' + fileURL.split('/').pop())); await rep.selectOption('[name=status]', 'declined'); await rep.fill('[name=body]', 'The maker has no CAD for glass boards. Use the size table.'); await rep.click('aside .btn'); await rep.waitForSelector('text=This request is closed'); await desk.goto(fileURL); assert.match(await desk.innerText('main'), /Not available[\s\S]*no CAD for glass boards/);
  ok('samples and a missing file go to a rep, who answers with status and details the studio sees');

  await desk.goto(at(c + '/brand')); await desk.setInputFiles('[data-logo-file]', {name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not an image')}); await desk.waitForFunction(() => document.querySelector('[data-logo]').value); await desk.click('main form[data-brand] .btn'); await desk.waitForSelector('.error'); assert.match(await desk.innerText('.error'), /not a PNG/);
  const png = await desk.locator('.brand').screenshot(); await desk.fill('[name=tagline]', 'Interiors for care'); await desk.fill('[name=contact]', 'studio@alder.test\n12 Test St, San Jose'); await desk.check('[name=accent][value=navy]', {force: true}); if (png.length < 200 * 1024) await desk.setInputFiles('[data-logo-file]', {name: 'x.png', mimeType: 'image/png', buffer: png}); await desk.waitForTimeout(100); await desk.click('main form[data-brand] .btn'); await desk.waitForURL('**saved=1');
  await desk.goto(boardURL.split('?')[0] + '/present'); const sheet = await desk.innerText('.sheet'); assert.match(sheet, /Bayview Health/); assert.match(sheet, /Alternate/); assert.match(sheet, /CH-1/); assert.doesNotMatch(await desk.content(), /dislikes teal/, 'private notes are not even in the page'); await noPrice(desk, 'presentation'); assert.doesNotMatch(await desk.locator('.sheet').innerText(), /Cal Ergonomics/);
  assert.match(sheet.replace(/\s+/g, ' '), /Truly TR-MB.*Reception \(5\).*Nurse station \(2\).*7/, 'one variant in two rooms adds up'); await shot(desk, '11-presentation');
  await desk.pdf({path: shots + 'presentation.pdf', preferCSSPageSize: true, printBackground: true}); assert.ok(statSync(shots + 'presentation.pdf').size > 20000);
  await desk.click('text=Leave alternates out'); assert.doesNotMatch(await desk.innerText('.sheet'), /TR-UB/); ok('the client presentation is branded, price-free, adds variants across rooms and prints to PDF');

  await login(phone, dee); await everyTool(phone, c, ['Home', 'Projects', 'Orders', 'Spec boards', 'Library', 'Compare', 'CAD and files', 'Samples and requests', 'Loans and service']); ok('all nine designer tools are in view and open by tap and keyboard at 320, 390 and 1280');
  for (const width of [320, 390]) { await phone.setViewportSize({width, height: 844}); for (const [name, path] of [['boards', '/boards'], ['library', '/library'], ['compare', '/compare'], ['files', '/files'], ['file', '/files/om5-active'], ['requests', '/requests'], ['new', '/requests/new'], ['brand', '/brand']]) { await phone.goto(at(c + path)); await fits(phone, name + width); }
  await phone.goto(boardURL); await fits(phone, 'board' + width); await shot(phone, `12-phone-board-${width}`); await phone.goto(boardURL.split('?')[0] + '/present'); await fits(phone, 'present' + width); await shot(phone, `13-phone-presentation-${width}`); } ok('every designer page fits a phone with full-size controls');

  // the other company and a plain client get nothing, and ending access closes an open page
  const out = await device(); await login(out, cal); for (const p of [boardURL, sampleURL, at(c + '/library'), at(`/portal/c/${cal.company}/boards`), at(`/portal/c/${cal.company}/files`)]) assert.equal((await out.goto(p)).status(), 404, p);
  await desk.goto(boardURL); await desk.waitForFunction(() => localStorage.getItem('cal-portal-for')); sql(`update portal.companies set kind = 'client' where id = '${dee.company}'`); await desk.evaluate(() => dispatchEvent(new Event('online'))); await desk.waitForSelector('text=You no longer have access'); assert.doesNotMatch(await desk.content(), /Bayview/); assert.equal((await desk.goto(boardURL)).status(), 404);
  ok('other companies and plain clients find nothing, and ending trade access clears an open board'); assert.deepEqual(problems, []); ok('no page errors and no content policy violations');
} catch (e) { for (const [i, x] of browser.contexts().entries()) for (const p of x.pages()) await p.screenshot({path: `${shots}failed-${i}.png`}).catch(() => {}); console.error(e.message, '\n', e.stack.split('\n').filter(l => l.includes('designer.browser')).slice(0, 2).join('\n')); console.error('page problems:', problems); process.exitCode = 1; }
await browser.close();
