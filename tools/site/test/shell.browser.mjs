// The shared menu and the hero, in a real browser. node tools/site/test/shell.browser.mjs [menu|hero]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {serve} from '../serve.mjs';

const {chromium} = createRequire(import.meta.url)('playwright'), {url, close} = await serve(), browser = await chromium.launch(), only = process.argv[2], ok = t => console.log('✓ ' + t);
const PAGES = ['', 'spaces/', 'products/', 'products/truly/', 'products/sections/seating/', 'manufacturers/simii/', 'catalogue/', 'resources/', 'showroom/', 'about/', 'corporate/', 'spaces/spec.html?space=healthcare'];
const open = async (w, h, path, opts = {}) => { const c = await browser.newContext({viewport: {width: w, height: h}, ...opts.context}); if (opts.route) await c.route(...opts.route); const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); await p.goto(url + path, {waitUntil: 'domcontentloaded'}); await p.waitForFunction(() => document.body.classList.contains('lib-page')); await p.waitForTimeout(250); return p; };
const fits = p => p.evaluate(() => {
  const H = document.querySelector('.site-head'), q = [...H.querySelectorAll('a,button')].filter(e => e.offsetWidth).map(e => ({t: e.textContent.trim().slice(0, 20), r: e.getBoundingClientRect()})), bad = [];
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page scrolls sideways by ' + (document.documentElement.scrollWidth - innerWidth)); if (H.offsetHeight > 84) bad.push('header is ' + H.offsetHeight + ' high');
  q.forEach((a, i) => { if (a.r.right > innerWidth + 1 || a.r.left < 0 || a.r.bottom > innerHeight) bad.push(a.t + ' is off screen'); q.forEach((b, j) => { if (j > i && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) bad.push(a.t + ' overlaps ' + b.t); }); });
  if ([...document.querySelectorAll('.board-fab')].some(e => getComputedStyle(e).display !== 'none')) bad.push('floating board button');
  return bad;
});

async function menu() {
  await Promise.all([[1440, 850], [1280, 800], [1200, 800], [1024, 768], [390, 844], [320, 640]].map(async ([w, h]) => { for (const path of PAGES) {
    const p = await open(w, h, path), at = `${w} ${path || 'home'}`; assert.deepEqual(await fits(p), [], at); assert.equal(await p.locator('.site-head nav [aria-current]').count(), path ? 1 : 0, at);
    if (w < 1200) {
      const button = p.locator('.sh-menu'); await button.focus(); await p.keyboard.press('Enter'); assert.equal(await button.getAttribute('aria-expanded'), 'true'); assert.deepEqual(await fits(p), [], at + ' menu');
      assert.ok(await p.evaluate(() => [...document.querySelectorAll('.site-head nav a')].every(a => a.offsetHeight >= 44 && a.offsetWidth >= 44)), at + ' sizes');
      await p.keyboard.press('Tab'); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Product Library', at + ': the first stop in the menu'); await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(() => document.activeElement.className.includes('sh-menu') && !document.querySelector('.site-head nav').hasAttribute('data-open')), true, at + ': Escape closes and returns');
      await button.click(); await p.mouse.click(w / 2, h - 5); assert.equal(await button.getAttribute('aria-expanded'), 'false', at + ': a tap outside closes');
    } else assert.equal(await p.locator('.sh-menu').isVisible(), false);
    assert.deepEqual(p.errors, [], at); await p.context().close();
  } })); ok(`${PAGES.length} pages, six widths: one row, nothing cut or overlapping, menu by keyboard and tap, 44 px targets`);
  const p = await open(390, 844, 'products/'); await p.evaluate(() => window.calBoard.add('truly', '', '')); assert.equal(await p.locator('.sh-board b').textContent(), '1'); await p.click('.sh-board'); assert.ok(await p.locator('dialog.board').evaluate(d => d.open)); await p.keyboard.press('Escape');
  await p.goto(url + 'catalogue/'); await p.waitForFunction(() => document.querySelector('.sh-board b').textContent === '1'); await p.click('.sh-board'); await p.waitForURL('**/products/index.html#project-board'); await p.waitForFunction(() => document.querySelector('dialog.board')?.open); ok('the board count follows the person, and the 3D Studio’s board button opens the board');
}

// Every word and control over the picture must have its own solid ground, so the frame behind it does not matter.
const read = p => p.evaluate(() => {
  const rgb = c => { const m = c.match(/[\d.]+/g).map(Number); return {v: m.slice(0, 3), a: m[3] ?? 1}; }, lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const hero = document.querySelector('.hero'), H = hero.getBoundingClientRect(), bad = [], seen = [];
  for (const e of hero.querySelectorAll('a,button,p,h3')) {
    const r = e.getBoundingClientRect(), text = e.textContent.trim() || e.getAttribute('aria-label'); if (!e.checkVisibility({visibilityProperty: true}) || r.width < 3 || !text) continue;
    let o = 1; for (let x = e; x && x !== hero.parentElement; x = x.parentElement) o *= +getComputedStyle(x).opacity; if (o === 0) continue;
    const fg = rgb(getComputedStyle(e).color).v; let ground; for (let x = e; x && x !== hero; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c.a > .8) { ground = c; break; } }
    if (!ground) { bad.push(text + ': no ground of its own'); continue; }
    const mix = under => ground.v.map(x => x * ground.a + under * (1 - ground.a)), ratio = Math.min(...[0, 255].map(u => { const [a, b] = [lum(fg), lum(mix(u))].sort((x, y) => y - x); return (a + .05) / (b + .05); }));
    if (ratio < 4.5) bad.push(`${text}: contrast ${ratio.toFixed(1)}`); if (o < .99) bad.push(`${text}: ${o.toFixed(2)} visible`); if (e.matches('a,button') && (r.height < 44 || r.right > innerWidth || r.left < 0 || r.bottom > H.bottom + 1)) bad.push(`${text}: ${Math.round(r.height)} high or cut`);
    seen.push({text, r});
  }
  const c = seen.filter(s => s.r.height); c.forEach((a, i) => c.forEach((b, j) => { if (j > i && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1 && !a.text.includes(b.text)) bad.push(`${a.text} overlaps ${b.text}`); }));
  return {bad, seen: seen.map(s => s.text)};
});
async function hero() {
  const states = [['moving', {}], ['reduced motion', {context: {reducedMotion: 'reduce'}}], ['film never arrives', {route: [/\.(mp4|bin)(\?|$)/, r => r.abort()]}], ['pictures still loading', {route: [/(entrance|room|-film)[^/]*\.(webp|mp4)(\?|$)|\.bin/, () => {}]}]], jobs = [];
  for (const [w, h] of [[1280, 800], [390, 844], [320, 640]]) for (const space of ['corporate', 'healthcare']) for (const s of states) jobs.push([w, h, space, ...s]);
  let frames = 0; await Promise.all(Array.from({length: 4}, async () => { for (let j; (j = jobs.shift());) {
    const [w, h, space, name, opts] = j, p = await open(w, h, space === 'corporate' ? '' : '?space=' + space, opts); if (space !== 'corporate' && name !== 'pictures still loading') await p.waitForFunction(s => document.querySelector('#office-chapter').dataset.activeSpace === s, space);
    for (const f of [0, .03, .07, .12, .3, .5, .75, .97]) {
      await p.evaluate(f => { const c = document.querySelector('#office-chapter'); scrollTo({top: c.offsetTop + f * (c.offsetHeight - innerHeight), behavior: 'instant'}); }, f); await p.waitForTimeout(450); const r = await read(p); assert.deepEqual(r.bad, [], `${w} ${space}, ${name}, ${f}`); frames++;
      if (f === 0) { assert.ok(r.seen.some(t => /^(Scroll into|Explore)/.test(t)), `${w} ${space}, ${name}: an entry point`); assert.deepEqual(await fits(p), []); }
    }
    if (name === 'moving' && space === 'corporate') { await p.evaluate(() => scrollTo({top: 0, behavior: 'instant'})); await p.waitForTimeout(600); const play = p.locator('.film-toggle'); if (await play.isVisible()) { await play.click(); await p.waitForTimeout(500); assert.deepEqual((await read(p)).bad, [], 'playing'); await play.click(); await p.waitForTimeout(200); assert.deepEqual((await read(p)).bad, [], 'paused'); frames += 2; } }
    assert.deepEqual(p.errors, []); await p.context().close();
  } })); ok(`${frames} moments of two films at three widths: every word at 4.5:1 or better on its own ground, moving, paused, reduced, without film and while loading`);
}
try { await Promise.all([only !== 'hero' && menu(), only !== 'menu' && hero()]); } catch (e) { console.error('✗', e.message.slice(0, 1500), e.stack.split('\n').find(l => l.includes('shell.browser'))); process.exitCode = 1; }
await browser.close(); close();
