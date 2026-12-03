// Browser smoke test: loads index.html in headless Chromium and plays through the
// milestone features. Run: node tools/smoke.js [--shots <dir>]
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'format', 'state', 'engine', 'save']) {
  require(path.join(ROOT, 'js', f + '.js'));
}
const EE = globalThis.EE;
const HOUR = 3600 * 1000;
const shotsAt = process.argv.indexOf('--shots');
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;

let failures = 0;
function check(ok, what) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + what);
  if (!ok) failures += 1;
}

async function open(browser, opts) {
  const o = opts || {};
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 1280, height: 800 } });
  if (o.init) await ctx.addInitScript(o.init, o.arg);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.EE && EE.game && EE.game.state && document.querySelector('#materials-big'));
  return { ctx, page, errors };
}

const materials = (page) => page.evaluate(() => EE.game.state.resources.materials);
const seedLocal = (json) => { localStorage.setItem('exodus-engine.save', json); };

(async () => {
  const browser = await chromium.launch();

  // 1. Loop, mining, keys, saving, reload, export, reset, import, backup, settings.
  {
    const { ctx, page, errors } = await open(browser);
    const a = await materials(page);
    await page.waitForTimeout(1500);
    const b = await materials(page);
    check(b - a > 1 && b - a < 2.5, 'materials tick at about 1/s (+' + (b - a).toFixed(2) + ' in 1.5 s)');
    const shown = (await page.textContent('#materials-big')).trim();
    check(/^\d/.test(shown), 'headline shows the materials count ("' + shown + '")');
    check(/Earth\. A lab team/.test(await page.textContent('#log')), 'a new game opens with the first log entry');

    const before = await materials(page);
    await page.click('#mine');
    check((await materials(page)) - before >= 1, 'the Mine button adds materials');
    const presses = await page.evaluate(() => EE.game.state.stats.minePresses);
    await page.keyboard.press('m');
    check((await page.evaluate(() => EE.game.state.stats.minePresses)) === presses + 1, 'the M key mines');
    await page.keyboard.press('s');
    check((await page.evaluate(() => EE.game.state.lastSave)) > 0, 'the S key saves');

    const beforeReload = await materials(page);
    await page.reload();
    await page.waitForFunction(() => window.EE && EE.game && EE.game.state);
    const afterReload = await materials(page);
    check(afterReload >= beforeReload && afterReload < beforeReload + 5,
      'progress survives a reload (' + beforeReload.toFixed(1) + ' → ' + afterReload.toFixed(1) + ')');
    check((await page.evaluate(() => EE.game.state.stats.minePresses)) === presses + 1, 'the mine count survives a reload');

    await page.keyboard.press('2');
    check(/Time played/.test(await page.textContent('#view')), 'key 2 opens Stats');
    await page.keyboard.press('3');
    check(await page.isVisible('#export-copy'), 'key 3 opens Settings');
    await page.click('#export-copy');
    const exported = await page.inputValue('#export-text');
    check(exported.startsWith('EXODUS:') && exported.length > 100, 'Copy save fills in a save string');

    check(await page.isDisabled('#reset-go'), 'Erase progress stays locked until RESET is typed');
    await page.fill('#reset-confirm', 'RESET');
    await page.click('#reset-go');
    check((await materials(page)) < 2, 'Erase progress starts a new game');
    check(await page.isVisible('#mine'), 'a new game opens on the Earth tab');

    await page.keyboard.press('3');
    await page.fill('#import-text', exported);
    await page.click('#import-load');
    const imported = await materials(page);
    check(imported >= afterReload, 'importing the string brings the game back (' + imported.toFixed(1) + ')');
    await page.fill('#import-text', 'not a save');
    await page.click('#import-load');
    check(/not an Exodus Engine save/.test(await page.textContent('#import-msg')), 'a bad string shows an error and changes nothing');
    check((await materials(page)) >= imported, 'the game is untouched after a bad import');
    await page.click('#restore-backup');
    check((await materials(page)) < 10, 'Restore backup brings back the game the import replaced');
    await page.click('#restore-backup');
    check((await materials(page)) >= imported, 'restoring again swaps back');

    await page.selectOption('#set-notation', 'scientific');
    check((await page.evaluate(() => EE.game.state.settings.notation)) === 'scientific', 'the notation setting is stored');
    await page.selectOption('#set-notation', 'named');
    await page.selectOption('#set-autosave', '30');
    check((await page.evaluate(() => EE.game.state.settings.autosave)) === 30, 'the autosave setting is stored');
    check(/Saved/.test(await page.textContent('#save-status')), 'the footer reports the last save');
    check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  }

  // 2. Offline progress, and the 12-hour cap.
  for (const [hours, expected] of [[2, 7200], [20, 43200]]) {
    const s = EE.state.create(Date.now() - hours * HOUR);
    s.lastSave = s.lastTick;
    const { ctx, page } = await open(browser, { init: seedLocal, arg: JSON.stringify(s) });
    const m = await materials(page);
    check(Math.abs(m - expected) < 30, hours + ' h away credits ' + expected + ' materials (got ' + Math.round(m) + ')');
    check(/Welcome back/.test(await page.textContent('#log')), hours + ' h away writes a welcome-back log entry');
    await ctx.close();
  }

  // 3. Damaged local save: the game starts fresh and keeps the damaged data as a backup.
  {
    const { ctx, page, errors } = await open(browser, { init: seedLocal, arg: '{broken' });
    check(/could not be loaded/.test(await page.textContent('#log')), 'a damaged save is reported in the log');
    check((await page.evaluate(() => localStorage.getItem('exodus-engine.backup'))) === '{broken', 'the damaged save is kept as a backup');
    check(errors.length === 0, 'no page errors with a damaged save');
    await ctx.close();
  }

  // 4. Cloud save (mocked claude.ai runtime): a newer cloud save is loaded, then written back.
  {
    const cloudState = EE.state.create(Date.now() - HOUR);
    cloudState.resources.materials = 5000;
    const body = { savedAt: cloudState.lastTick, version: 1, save: EE.save.encode(cloudState) };
    const mock = (b) => {
      const docs = { 'data/users/u1/save': b };
      window.__writes = [];
      window.claude = {
        use: async (name) => {
          await new Promise((r) => setTimeout(r, 50));
          if (name === 'user') return { id: async () => 'u1' };
          if (name === 'db') {
            return {
              doc: (p) => ({
                get: async () => ({ exists: !!docs[p], data: () => docs[p] }),
                set: async (d) => { docs[p] = d; window.__writes.push(d); },
              }),
            };
          }
          return null;
        },
      };
    };
    const { ctx, page, errors } = await open(browser, { init: mock, arg: body });
    await page.waitForFunction(() => EE.cloud.status === 'on', null, { timeout: 5000 });
    const m = await materials(page);
    check(m > 8500 && m < 8700, 'a newer cloud save loads with its hour of offline time (' + Math.round(m) + ')');
    check((await page.evaluate(() => window.__writes.length)) >= 1, 'the game writes back to the cloud');
    check(/Cloud save on/.test(await page.textContent('#save-status')), 'the footer reports cloud save');
    check(errors.length === 0, 'no page errors with cloud save');
    await ctx.close();
  }

  // 5. Republish on claude.ai: the hot snapshot keeps the running game.
  {
    const hotState = EE.state.create(Date.now());
    hotState.resources.materials = 777;
    const mock = (data) => {
      window.claude = { hot: { ready: (fn) => fn(data), snapshot: (fn) => { window.__snap = fn; } } };
    };
    const { ctx, page } = await open(browser, { init: mock, arg: hotState });
    const m = await materials(page);
    check(m >= 777 && m < 790, 'a hot reload boots from the snapshot (' + Math.round(m) + ')');
    check((await page.evaluate(() => typeof window.__snap === 'function' && window.__snap().resources.materials >= 777)), 'the game registers its snapshot');
    await ctx.close();
  }

  // 6. Blocked storage: the game still runs and says how to keep progress.
  {
    const block = () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); };
    const { ctx, page, errors } = await open(browser, { init: block });
    await page.waitForTimeout(300);
    check(/blocks saving/.test(await page.textContent('#save-status')), 'blocked storage is explained in the footer');
    check(errors.length === 0, 'no page errors with blocked storage');
    await ctx.close();
  }

  // 7. Layout: no sideways scrolling on a phone or beside a chat; optional screenshots.
  for (const [w, h, name] of [[1280, 800, 'laptop'], [720, 900, 'pane'], [390, 844, 'phone']]) {
    const { ctx, page } = await open(browser, { viewport: { width: w, height: h } });
    await page.click('#mine');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 0, name + ' (' + w + ' px): no sideways scrolling');
    if (SHOTS) {
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(SHOTS, name + '-earth.png') });
      await page.keyboard.press('3');
      await page.screenshot({ path: path.join(SHOTS, name + '-settings.png'), fullPage: true });
    }
    await ctx.close();
  }

  await browser.close();
  console.log(failures ? '\n' + failures + ' check(s) failed' : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
