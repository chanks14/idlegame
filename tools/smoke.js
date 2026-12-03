// Browser smoke test: loads index.html in headless Chromium and plays through the
// milestone features (saving, offline time, cloud and hot reload, the Sol phase). Run: node tools/smoke.js [--shots <dir>]
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'data/research', 'format', 'state', 'engine', 'save']) {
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
  await page.waitForFunction(() => window.EE && EE.game && EE.game.state && document.querySelector('#view').childElementCount > 0);
  return { ctx, page, errors };
}

const materials = (page) => page.evaluate(() => EE.game.state.resources.materials);
const seedLocal = (json) => { localStorage.setItem('exodus-engine.save', json); };
// Seeds only the first page load, so a reload reads what the game saved.
const seedOnce = (json) => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('exodus-engine.save', json);
};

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
    check(await page.isVisible('#mine'), 'a new game opens on the Sol tab');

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

  // 1b. Sol phase: structures, buy modes, Max all, research.
  {
    const s = EE.state.create(Date.now());
    s.resources.materials = 40;
    const { ctx, page, errors } = await open(browser, { init: seedOnce, arg: JSON.stringify(s) });
    const st = (fn) => page.evaluate(fn);
    check(await page.isVisible('#buy-drones'), 'Mining Drones are listed once nearly affordable');
    check(!(await page.isVisible('#tab-research')), 'the Research tab stays hidden before the first institute');
    await page.click('#buy-drones');
    check((await st(() => EE.game.state.buildings.drones)) === 1, 'Buy builds one drone');
    check(/first drone swarm/.test(await page.textContent('#log')), 'the first drone writes a log entry');

    await page.focus('#buy-drones');
    await st(() => { EE.game.state.resources.materials = 20; });  // the institute shows from 15
    await page.waitForSelector('#buy-institute');
    check((await st(() => document.activeElement && document.activeElement.id)) === 'buy-drones', 'keyboard focus stays on Buy when the list grows');

    await page.click('#mode-10');
    check((await st(() => EE.game.state.settings.buy)) === '10', 'the ×10 mode is stored');
    check((await page.textContent('#buy-drones')).trim() === 'Buy 10' && await page.isDisabled('#buy-drones'), 'Buy 10 waits until ten are affordable');
    await page.click('#mode-max');
    await st(() => { EE.game.state.resources.materials = 100; });
    await page.waitForFunction(() => /^Buy \d+$/.test(document.querySelector('#buy-drones').textContent.trim()));
    const label = (await page.textContent('#buy-drones')).trim();
    const n = Number(label.replace(/\D/g, ''));
    await page.click('#buy-drones');
    check(n >= 5 && (await st(() => EE.game.state.buildings.drones)) === 1 + n, 'Max buys as many as are affordable (' + label + ')');

    await st(() => { EE.game.state.resources.materials = 1000; });
    const built = await st(() => EE.game.state.stats.built);
    await page.keyboard.press('b');
    check((await st(() => EE.game.state.stats.built)) > built + 5, 'the B key buys the most of every structure');
    check(/Built \d+ structures/.test(await page.textContent('#toast')), 'Max all reports what it built');
    check((await st(() => EE.game.state.resources.materials)) >= 0, 'Max all never overspends');
    await page.waitForSelector('#tab-research');
    check(await page.isVisible('#tab-research'), 'the first institute opens the Research tab');

    await st(() => { EE.game.state.resources.research = 10; });
    await page.waitForSelector('#tab-research .dot', { state: 'visible' });
    check(true, 'the Research tab shows a dot when a technology is affordable');
    await page.keyboard.press('2');
    await page.click('#research-drill_heads');
    check((await st(() => EE.game.state.techs.drill_heads)) === true, 'Research completes a technology');
    check(/Composite Drill Heads/.test(await page.textContent('#done')), 'it moves to the researched list');
    check(await page.isHidden('#tab-research .dot'), 'the dot goes once nothing is affordable');
    await st(() => { EE.game.state.resources.research = 30; });
    await page.click('#research-orbital_solar');
    await page.keyboard.press('1');
    check(/\+3 per press/.test(await page.textContent('#press')), 'Composite Drill Heads triple each press');
    check(await page.isVisible('#buy-solar'), 'Orbital Solar Power adds Solar Collectors to the list');

    await page.keyboard.press('s');
    await page.reload();
    await page.waitForFunction(() => window.EE && EE.game && document.querySelector('#mode-max'));
    check((await page.getAttribute('#mode-max', 'aria-pressed')) === 'true', 'the buy mode survives a reload');
    check(errors.length === 0, 'no page errors in the Sol phase' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  }

  // 1c. FTL I: the last technology ends the Sol phase.
  {
    const s = EE.state.create(Date.now());
    for (const t of EE.data.research) if (t.id !== 'ftl1') s.techs[t.id] = true;
    Object.assign(s.unlocks, { energy: true, research: true });
    Object.assign(s.resources, { materials: 1e7, energy: 2e6, research: 5e5 });
    s.buildings.institute = 3;
    s.time.cycle = 1300;
    s.ui.tab = 'research';
    const { ctx, page, errors } = await open(browser, { init: seedLocal, arg: JSON.stringify(s) });
    await page.click('#research-ftl1');
    check(await page.isVisible('#ftl-done'), 'researching FTL I shows the completion panel');
    check((await page.evaluate(() => EE.game.state.flags.ftl1)) === true, 'FTL I sets its flag');
    check(/FTL I is complete/.test(await page.textContent('#log')), 'FTL I writes its log entry');
    await page.keyboard.press('3');
    check(/Time to FTL I\s*21m/.test(await page.textContent('#view')), 'Stats shows the time to FTL I');
    check(errors.length === 0, 'no page errors at FTL I' + (errors.length ? ': ' + errors.join(' | ') : ''));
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

  // 7. Layout: no sideways scrolling on a phone or beside a chat, with a mid-game save from
  // the pacing bot so every row is filled; optional screenshots.
  const mid = require('./sim.js').run({ cps: 4, every: 1, hours: 12 / 60 }).state;
  mid.lastTick = Date.now();
  for (const [w, h, name] of [[1280, 800, 'laptop'], [720, 900, 'pane'], [390, 844, 'phone']]) {
    const { ctx, page } = await open(browser, { viewport: { width: w, height: h }, init: seedLocal, arg: JSON.stringify(mid) });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const sol = await wide();
    await page.keyboard.press('2');
    const research = await wide();
    check(sol <= 0 && research <= 0, name + ' (' + w + ' px): no sideways scrolling');
    if (SHOTS) {
      await page.screenshot({ path: path.join(SHOTS, name + '-research.png'), fullPage: true });
      await page.keyboard.press('1');
      await page.screenshot({ path: path.join(SHOTS, name + '-sol.png'), fullPage: true });
      await page.keyboard.press('4');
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
