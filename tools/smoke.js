// Browser smoke test: loads index.html in headless Chromium and plays through the milestone features
// (saving, offline time, cloud and hot reload, the Sol phase, colony ships, the expansion, the jumps).
// Run: node tools/smoke.js [--shots <dir>]
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'data/tiers', 'data/research', 'data/stars', 'data/fleet', 'data/galaxy', 'data/infrastructure', 'data/intergalactic', 'data/ark',
  'format', 'state', 'engine', 'save']) {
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
  if (o.seed) {
    // A save to start from, written by another local page first: the game reads it like any save, and a reload
    // reads what the game saved since. (Storage written by an init script sometimes comes up empty after a
    // reload in headless Chromium, which made the reload checks flaky.)
    const p = await ctx.newPage();
    await p.goto('file://' + path.join(ROOT, 'README.md'));
    await p.evaluate((json) => localStorage.setItem('exodus-engine.save', json), o.seed);
    await p.close();
  }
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
    const { ctx, page, errors } = await open(browser, { seed: JSON.stringify(s) });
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
    for (const t of EE.data.research.slice(0, EE.data.research.findIndex((x) => x.id === 'ftl1'))) s.techs[t.id] = true;
    Object.assign(s.unlocks, { energy: true, research: true });
    Object.assign(s.resources, { materials: 1e7, energy: 2e6, research: 5e5 });
    s.buildings.institute = 3;
    s.time.cycle = 1300;
    s.ui.tab = 'research';
    const { ctx, page, errors } = await open(browser, { init: seedLocal, arg: JSON.stringify(s) });
    await page.click('#research-ftl1');
    check((await page.evaluate(() => EE.game.state.flags.ftl1)) === true, 'FTL I sets its flag');
    check(/FTL I is complete/.test(await page.textContent('#log')), 'FTL I writes its log entry');
    check(await page.isVisible('#tab-fleet'), 'FTL I opens the Fleet tab');
    check(await page.isVisible('#research-modular_hulls'), 'the colony-ship technologies come next');
    check(/FTL II: Compact Bubbles opens with the hundredth colony/.test(await page.textContent('#view')), 'Research says when FTL II opens');
    await page.keyboard.press('1');
    check(/Fleet tab/.test(await page.textContent('#ftl-done')), 'the Sol tab points to the Fleet tab');
    check(/^0$/.test((await page.textContent('#res-colonies')).trim()), 'the header counts colonies');
    await page.keyboard.press('4');
    check(/Time to FTL I\s*21m/.test(await page.textContent('#view')), 'Stats shows the time to FTL I');
    check(errors.length === 0, 'no page errors at FTL I' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  }

  // 1d. Colony ships: build, launch, automation, and the 100th colony.
  {
    const s = EE.state.create(Date.now());
    for (const t of EE.data.research) if (EE.data.research.indexOf(t) <= EE.data.research.findIndex((x) => x.id === 'ftl1')) s.techs[t.id] = true;
    s.flags.ftl1 = true;
    s.stats.ftl1At = 1300;
    Object.assign(s.unlocks, { energy: true, research: true });
    Object.assign(s.resources, { materials: 1e8, energy: 1e8, research: 0 });
    s.buildings.institute = 3;
    s.time.cycle = 1400;
    s.ui.tab = 'fleet';
    const { ctx, page, errors } = await open(browser, { seed: JSON.stringify(s) });
    const st = (fn) => page.evaluate(fn);
    check(await page.isVisible('#build-ship'), 'the Fleet tab shows the shipyard');
    check(await page.isVisible('#tab-fleet .dot'), 'the Fleet tab shows a dot when a ship can be built');
    check((await page.textContent('#next-name')).trim() === 'Proxima Centauri b', 'the first destination is Proxima Centauri b');
    await page.click('#build-ship');
    check((await st(() => EE.game.state.fleet.queue)) === 1, 'Build orders a ship');
    check(/Building: \d+s left/.test(await page.textContent('#yard-status')), 'the yard shows the time left');
    check(await page.isDisabled('#build-ship'), 'one ship at a time before research');
    check(await page.isDisabled('#launch'), 'nothing to launch while it is being built');
    await st(() => { EE.game.state.fleet.progress = EE.engine.buildTime(EE.game.state) - 0.1; });
    await page.waitForFunction(() => EE.game.state.fleet.ready === 1);
    await page.waitForFunction(() => !document.querySelector('#launch').disabled);
    check(/1 ship ready/.test(await page.textContent('#dock-status')), 'a finished ship waits to launch');
    await page.keyboard.press('l');
    check((await st(() => EE.game.state.fleet.founded)) === 1, 'the L key launches and founds a colony');
    check(/Colony established: Proxima Centauri b, a twilight world 4\.25 ly from Sol/.test(await page.textContent('#log')), 'the colony is logged by name');
    check(/First colony: Proxima Centauri b/.test(await page.textContent('#toast')), 'the first colony gets a toast');
    check((await page.textContent('#next-name')).trim() === 'Proxima Centauri d', 'the next destination moves on');
    check(/Colonies founded \(1\)/.test(await page.textContent('#founded')), 'the founded list counts the colony');
    check(/^1$/.test((await page.textContent('#res-colonies')).trim()), 'the header shows 1 colony');
    await page.keyboard.press('c');
    check((await st(() => EE.game.state.fleet.queue)) === 1, 'the C key orders a ship');
    await page.keyboard.press('c');
    check(/queue is full/.test(await page.textContent('#toast')), 'the C key explains a full queue');

    await st(() => {
      const g = EE.game.state;
      for (const id of ['drydocks', 'fleet_logistics', 'autonav', 'standing_orders']) g.techs[id] = true;
      g.fleet.progress = 0;
    });
    await page.waitForSelector('#auto-launch');
    check(await page.isVisible('#auto-build'), 'automation research adds its switches');
    await page.waitForFunction(() => EE.game.state.fleet.queue === 5);
    check(true, 'Standing Orders fill the queue');
    await page.uncheck('#auto-build');
    check((await st(() => EE.game.state.fleet.autoBuild)) === false, 'the switch turns Standing Orders off');
    await page.keyboard.press('4');
    check(/Colony ships built/.test(await page.textContent('#view')), 'Stats lists the colony ships');

    await st(() => {
      const g = EE.game.state;
      g.fleet.founded = EE.data.fleet.goal - 1;
      g.fleet.ready = 1;
      g.fleet.queue = 0;
      EE.ui.show('fleet');
    });
    await page.waitForFunction(() => EE.game.state.flags.selfSustaining);
    check(true, 'the 100th colony is founded (auto-launch)');
    await page.waitForSelector('#sustained');
    check(!(await page.isVisible('#tab-fleet')), 'the Fleet tab is removed for good');
    check((await st(() => EE.game.state.ui.tab)) === 'expansion', 'the Expansion tab takes its place');
    check(/One hundred colonies/.test(await page.textContent('#sustained')), 'the interlude is shown');
    check(/Self-Sustaining Expansion/.test(await page.textContent('#log')), 'the milestone is logged');
    check(/Self-Sustaining Expansion/.test(await page.textContent('#toast')), 'the milestone gets a toast');
    check(/^10\d$/.test((await page.textContent('#res-colonies')).trim()), 'the header shows about 100 colonies');
    await page.keyboard.press('c');
    check((await st(() => EE.game.state.fleet.queue)) === 0, 'the C key does nothing once the fleet stands down');
    await page.keyboard.press('s');
    await page.reload();
    await page.waitForFunction(() => window.EE && EE.game && document.querySelector('#sustained'));
    check(!(await page.isVisible('#tab-fleet')) && (await st(() => EE.game.state.fleet.founded)) === 100, 'it stays that way after a reload');
    await page.keyboard.press('4');
    check(/Time to 100 colonies\s*\d/.test(await page.textContent('#view')), 'Stats shows the time to 100 colonies');
    check(errors.length === 0, 'no page errors in the colony-ship phase' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  }

  // 1e. The expansion: the colonies spread, FTL drives move the frontier.
  {
    const base = EE.state.create(Date.now());
    for (const t of EE.data.research) if (EE.data.research.indexOf(t) <= EE.data.research.findIndex((x) => x.id === 'ftl1')) base.techs[t.id] = true;
    Object.assign(base.unlocks, { energy: true, research: true });
    base.buildings.institute = 3;
    base.fleet.founded = EE.data.fleet.goal;
    Object.assign(base.stats, { ftl1At: 1300, colony100At: 3600 });
    base.time.cycle = 3600;
    base.ui.tab = 'expansion';
    const s = EE.state.normalize(JSON.parse(JSON.stringify(base)), Date.now());
    const { ctx, page, errors } = await open(browser, { seed: JSON.stringify(s) });
    const st = (fn, arg) => page.evaluate(fn, arg);
    const text = (sel) => page.textContent(sel);
    check(await page.isVisible('#tab-expansion') && !(await page.isVisible('#tab-fleet')), 'the Expansion tab replaces the Fleet tab');
    check(/^10\d$/.test((await text('#colonies-total')).trim()), 'the headline counts the colonies');
    check(/\+0\.\d+\/s/.test(await page.textContent('#res')), 'the header shows colonies per second');
    check(/20 ly from Sol/.test(await text('#frontier')) && /Star systems in reach\s*79/.test(await text('#frontier')), 'the frontier is the 79 systems within 20 ly');
    check(/Next drive\s*FTL II, to 50 ly/.test(await text('#frontier')), 'the frontier table names the next drive');
    check(/Orbital Habitats.*Stage I: Hollowed Asteroids · 10% yield\s*55\s*of 790/.test(await text('#world-habitat')), 'the worlds table lists habitats by stage');
    const rows = await page.$$eval('#regions tbody tr', (trs) => trs.map((tr) => tr.className + ':' + tr.textContent));
    check(rows.length === EE.data.galaxy.regions.length && /^here:the Solar Neighborhood · frontier/.test(rows[0]) && /^ahead:.*· FTL IX/.test(rows[rows.length - 1]),
      'the regions table marks the frontier and the drive that reaches each region');
    check(await page.isVisible('#sustained'), 'the interlude stays until the first new drive');

    await page.keyboard.press('3');
    check(/Reaches Vega, Arcturus and Capella: 50 ly, 1,200 star systems/.test(await text('#t-ftl2')), 'FTL II says where it reaches');
    check(/affordable in/.test(await text('#t-ftl2')), 'FTL II says when it is affordable');
    await st(() => { Object.assign(EE.game.state.resources, { materials: 1e9, energy: 1e9, research: 1e9 }); });
    await page.waitForFunction(() => !document.querySelector('#research-ftl2').disabled);
    await page.click('#research-ftl2');
    check((await st(() => EE.engine.frontier(EE.game.state))) === 50, 'FTL II moves the frontier to 50 ly');
    check(/The frontier reaches Vega, Arcturus and Capella\./.test(await text('#toast')), 'the new frontier gets a toast');
    check(/The frontier reaches Vega, Arcturus and Capella, 50 ly from Sol: 1,200 star systems in reach\./.test(await text('#log')), 'and a log entry');
    await page.keyboard.press('2');
    check(!(await page.isVisible('#sustained')), 'the interlude goes once the frontier moves');
    check(/50 ly from Sol/.test(await text('#frontier')) && /Next drive\s*FTL III, to 153 ly/.test(await text('#frontier')), 'the frontier table moves on');
    check(await page.isHidden('#frontier-full'), 'no full-frontier note while there is room');

    await st(() => {
      const g = EE.game.state;
      const room = EE.engine.room(g);
      for (const id of Object.keys(room)) g.expansion.waves[0].colonies[id] = room[id];
    });
    await page.waitForSelector('#frontier-full', { state: 'visible' });
    check(/The frontier is full\. FTL III, in Research, carries it to the Hyades\./.test(await text('#frontier-full')), 'a full frontier points to the next drive');
    check(/Nearly full in\s*Full/.test(await text('#frontier')), 'the table says it is full');

    await page.keyboard.press('4');
    check(/Share of the Milky Way settled\s*under 0\.001%/.test(await text('#view')) && /Frontier\s*50 ly/.test(await text('#view')), 'Stats shows the share settled and the frontier');

    // Milestone 5: branches, repeatable research, the locked tree, terraforming and infrastructure.
    await st(() => { Object.assign(EE.game.state.resources, { materials: 1e30, energy: 1e30, research: 1e30 }); });
    await page.keyboard.press('3');
    check(/FTL III: Positive-Energy Solitons · Propulsion/.test(await text('#t-ftl3')), 'technologies show their branch');
    check(/Drive Efficiency · Propulsion/.test(await text('#t-drive_efficiency')) && /up to 10 levels/.test(await text('#t-drive_efficiency')),
      'FTL II opens repeatable research');
    await page.click('#mode-10');
    check(/^Research 10$/.test((await text('#research-drive_efficiency')).trim()), 'the buy mode applies to research levels');
    await page.click('#research-drive_efficiency');
    await page.waitForFunction(() => /Maxed/.test(document.querySelector('#research-drive_efficiency').textContent));
    check((await st(() => EE.engine.levelOf(EE.game.state, 'drive_efficiency'))) === 10 && /\+30% in total/.test(await text('#t-drive_efficiency')),
      '×10 researches up to the maximum, and the row adds the levels up');
    await page.click('#mode-1');
    await page.click('#research-automated_laboratories');
    check((await text('#t-automated_laboratories .n')).trim() === '1', 'one level at ×1');
    check(/Climate Engineering\s*Needs FTL IV: Horizon Steering/.test(await st(() => document.querySelector('#locked').textContent)),
      'the locked list says what each technology needs');
    for (const id of ['planetary_engineering', 'habitat_2', 'shipbuilding']) await page.click('#research-' + id);
    check(/^Researched \(\d+\)Propulsion.*FTL II.*Planetology.*Planetary Engineering.*Industry.*Distributed Shipbuilding/
      .test(await st(() => document.querySelector('#done').textContent)), 'the researched list is grouped by branch');
    await st(() => {
      const g = EE.game.state;
      const ftl2 = EE.data.research.findIndex((x) => x.id === 'ftl2');
      for (const t of EE.data.research.slice(0, ftl2)) g.techs[t.id] = true;  // the colony-ship technologies
      Object.assign(g.resources, EE.engine.techCost(g, EE.engine.tech('automated_laboratories')));
    });
    const dotOff = await page.waitForSelector('#tab-research .dot', { state: 'hidden', timeout: 3000 }).then(() => true, () => false);
    const ready = await st(() => EE.data.research.filter((t) => !t.repeat && EE.engine.canResearch(EE.game.state, t.id)).map((t) => t.id));
    check(dotOff && ready.length === 0 && !(await page.isDisabled('#research-automated_laboratories')),
      'an affordable research level does not light the tab' + (ready.length ? ' (affordable: ' + ready.join(', ') + ')' : ''));
    await page.keyboard.press('2');
    check(/Stage II: Rotating Cylinders · 35% yield/.test(await text('#world-habitat')), 'the worlds table shows the stage reached');
    check(/Frontier\s*65 ly from Sol/.test(await text('#frontier')) && /Drive Efficiency\s*\+30% range/.test(await text('#frontier')),
      'Drive Efficiency stretches the frontier');
    check(/Top growth\s*6\.6% a minute \(×1\.10\)/.test(await text('#frontier')), 'growth research shows in the frontier table');
    check(await page.isVisible('#b-shipyards') && /Colonies spread 1% faster each/.test(await text('#b-shipyards')),
      'Distributed Shipbuilding opens the infrastructure ledger');
    await st(() => { EE.game.state.resources.materials = 1e12; });
    await page.keyboard.press('b');
    check(/Built \d+ Orbital Shipyards\./.test(await text('#toast')) && (await st(() => EE.game.state.buildings.shipyards)) > 1,
      'the B key buys infrastructure on the Expansion tab');
    check((await st(() => EE.game.state.buildings.drones || 0)) === 0, 'and no structures there');
    check(/growth in total/.test(await text('#b-shipyards')), 'the ledger adds the shipyards up');
    await st(() => {
      const g = EE.game.state;
      for (const t of EE.data.research) g.techs[t.id] = true;
      EE.ui.show('expansion');
    });
    await page.waitForSelector('#galaxy-reach');
    check(/Seed arks can now cross to Andromeda: the first intergalactic jump is on the Intergalactic tab\./.test(await text('#galaxy-reach')),
      'the last drive puts the whole galaxy in reach, and points to the jumps');
    check(!(await page.isVisible('#frontier-full')), 'with no drive left, no full-frontier note');
    check(errors.length === 0, 'no page errors in the expansion' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await ctx.close();
  }

  // 1f. Intergalactic jumps: the Intergalactic tab from FTL IX, the J key, the Ark tab and its automation.
  {
    const base = EE.state.create(Date.now());
    for (const t of EE.data.research) if (!t.repeat && t.needsFlag !== 'intergalactic') base.techs[t.id] = true;
    Object.assign(base.unlocks, { energy: true, research: true });
    base.buildings.institute = 3;
    base.fleet.founded = EE.data.fleet.goal;
    Object.assign(base.stats, { ftl1At: 1300, colony100At: 3600 });
    base.time.cycle = 30000;
    base.ui.tab = 'expansion';
    const s = EE.state.normalize(JSON.parse(JSON.stringify(base)), Date.now());
    const room = EE.engine.room(s);
    for (const id of Object.keys(room)) s.expansion.waves[0].colonies[id] = room[id] * 0.99;
    Object.assign(s.resources, { materials: 1e30, energy: 1e30, research: 1e30 });
    const { ctx, page, errors } = await open(browser, { seed: JSON.stringify(s) });
    const st = (fn, arg) => page.evaluate(fn, arg);
    const text = (sel) => page.textContent(sel);
    const waves = () => st(() => EE.game.state.expansion.waves.length);
    check(await page.isVisible('#tab-intergalactic') && !(await page.isVisible('#tab-ark')) && !(await page.$('#res-galaxies')),
      'FTL IX opens the Intergalactic tab, with no Ark tab or galaxy count before the first jump');
    check(await page.isVisible('#tab-intergalactic .dot'), 'the tab lights up when a jump is ready');
    await page.keyboard.press('3');
    check(await page.isVisible('#jump-intro') && (await text('#galaxies-big')).trim() === '1' && /^The Milky Way/.test((await text('#structure')).trim()),
      'the Intergalactic tab introduces the jumps and counts one galaxy');
    check(/Seed Ark Wave 1/.test(await text('#next-wave')) && /^1 galaxy, 100 colonies founded in each$/.test((await text('#wave-size')).trim()) &&
      /\+1 Ark Core/.test(await text('#next-wave')), 'the next wave: Andromeda, its seed colonies and its Ark Cores');
    check(/The Milky Way · reached/.test(await text('#structures')) && /The observable universe/.test(await text('#structures')), 'the structures ladder');
    await page.keyboard.press('j');
    check(/Press J again to launch Seed Ark Wave 1\./.test(await text('#toast')) && (await waves()) === 1, 'J asks for a second press');
    await page.keyboard.press('j');
    check((await waves()) === 2, 'J twice makes the jump');
    check(/Seed Ark Wave 1: 1 galaxy seeded\. \+1 Ark Core\./.test(await text('#toast')), 'the jump gets a toast');
    check(/Seed Ark Wave 1 reaches Andromeda, 2\.5 Mly away: 100 colonies founded\. \+1 Ark Core\./.test(await text('#log')) &&
      /Two galaxies: the Milky Way and Andromeda\./.test(await text('#log')), 'and log entries');
    await page.waitForSelector('#res-galaxies');
    check(/^2/.test((await text('#res-galaxies')).trim()) && /Galaxies\s*2\s*Andromeda/.test(await text('#res')), 'the header counts the galaxies');
    check(!(await page.isVisible('#jump-intro')) && (await text('#galaxies-big')).trim() === '2' && /Seed Ark Wave 2/.test(await text('#next-wave')),
      'the tab moves on to the next wave');
    await st(() => { EE.game.state.resources.research = 0; });
    await page.waitForFunction(() => document.querySelector('#jump').disabled);
    await page.keyboard.press('j');
    check(/Not enough research for the next jump yet: affordable in/.test(await text('#toast')), 'J says when the next jump is affordable');

    check(await page.isVisible('#tab-ark') && await page.isVisible('#tab-ark .dot'), 'the first jump opens the Ark tab, lit with a Core to spend');
    await page.keyboard.press('5');
    check((await text('#cores-big')).trim() === '1', 'the Ark tab counts the Ark Cores');
    await page.click('#ark-cargo');
    check((await st(() => EE.engine.arkLevel(EE.game.state, 'cargo'))) === 1 && (await text('#a-cargo .n')).trim() === '1', 'Buy raises an upgrade a level');
    check(await page.isDisabled('#ark-cargo') && /2 Ark Cores/.test(await text('#a-cargo')), 'and the next level costs more');
    check(/Needs Intergalactic Logistics/.test(await text('#a-supply_lines')) && await page.isDisabled('#ark-supply_lines'), 'Supply Lines waits for its research');
    await st(() => { EE.game.state.ark.cores = 8; });
    await page.waitForFunction(() => !document.querySelector('#ark-builders').disabled);
    await page.click('#ark-builders');
    await page.waitForSelector('#auto-infra');
    check(/Owned/.test(await text('#ark-builders')) && await page.isChecked('#auto-infra'), 'Autonomous Builders: owned, with a switch');
    await page.uncheck('#auto-infra');
    check((await st(() => EE.game.state.ark.autoBuy)) === false, 'the switch turns it off');
    await page.click('#ark-standing_arks');
    await page.waitForSelector('#auto-jump');
    await st(() => { const g = EE.game.state; g.resources.research = EE.engine.jumpCost(g).research * 1.01; });
    const launched = await page.waitForFunction(() => EE.game.state.expansion.waves.length === 3, null, { timeout: 3000 }).then(() => true, () => false);
    check(launched && (await st(() => EE.game.state.ark.cores)) === 2, 'Standing Ark Orders launch the next wave by themselves');
    await page.keyboard.press('3');
    check(await page.isVisible('#auto-jump-note') && !(await page.isVisible('#tab-intergalactic .dot')), 'the Intergalactic tab says so, and stays unlit');

    await page.keyboard.press('2');
    const rows = await page.$$eval('#waves tbody tr', (trs) => trs.map((tr) => tr.textContent));
    check(rows.length === 3 && /^Home · 1 galaxyThe Milky Way/.test(rows[0]) && /^Wave 1 · 1 galaxyAndromeda/.test(rows[1]) &&
      /^Wave 2 · 3 galaxiesTriangulum, M32 and M110/.test(rows[2]), 'the Expansion tab lists the waves');
    await page.keyboard.press('6');
    const stats = await text('#view');
    check(/Galaxies held\s*5/.test(stats) && /Intergalactic jumps\s*2/.test(stats) && /Ark Cores earned\s*3/.test(stats), 'Stats counts galaxies, jumps and Ark Cores');
    await page.keyboard.press('4');
    check(await page.isVisible('#t-intergalactic_logistics'), 'the first jump opens Intergalactic Logistics');
    await page.keyboard.press('7');
    check(/J twice to make the next intergalactic jump · 1 to 7 switch tabs/.test(await text('#view')), 'Settings lists the J key');
    await page.keyboard.press('s');
    await page.reload();
    await page.waitForFunction(() => window.EE && EE.game && EE.game.state);
    check((await waves()) === 3 && (await st(() => EE.engine.arkLevel(EE.game.state, 'builders'))) === 1 && (await st(() => EE.game.state.ark.autoBuy)) === false,
      'the waves, the Ark and its switches survive a reload');
    check(errors.length === 0, 'no page errors in the jumps' + (errors.length ? ': ' + errors.join(' | ') : ''));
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
  const sim = require('./sim.js');
  const mid = sim.run({ cps: 4, every: 1, hours: 12 / 60 }).state;
  mid.lastTick = Date.now();
  const fleet = sim.run({ cps: 4, every: 1, hours: 40 / 60 }).state;  // about 40 colonies, automation on
  fleet.lastTick = Date.now();
  fleet.ui.tab = 'fleet';
  const galaxy = sim.run({ cps: 4, every: 1, hours: 4 }).state;     // a million colonies, FTL IV
  galaxy.lastTick = Date.now();
  galaxy.ui.tab = 'expansion';
  const cosmos = sim.run({ cps: 4, every: 1, hours: 100, jumps: 6 }).state;  // six jumps, Ark upgrades bought
  cosmos.lastTick = Date.now();
  cosmos.ui.tab = 'intergalactic';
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

    const f = await open(browser, { viewport: { width: w, height: h }, init: seedLocal, arg: JSON.stringify(fleet) });
    await f.page.evaluate(() => { document.querySelector('#founded').open = true; });
    const fw = await f.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(fw <= 0 && await f.page.isVisible('#auto-launch'), name + ' (' + w + ' px): the Fleet tab fits, with its switches');
    if (SHOTS) await f.page.screenshot({ path: path.join(SHOTS, name + '-fleet.png'), fullPage: true });
    check(f.errors.length === 0, name + ': no page errors on the Fleet tab' + (f.errors.length ? ': ' + f.errors.join(' | ') : ''));
    await f.ctx.close();

    const x = await open(browser, { viewport: { width: w, height: h }, init: seedLocal, arg: JSON.stringify(galaxy) });
    const xw = await x.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await x.page.keyboard.press('3');
    const rw = await x.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(xw <= 0 && rw <= 0, name + ' (' + w + ' px): the Expansion and Research tabs fit');
    const tables = await x.page.evaluate(() => [...document.querySelectorAll('.scroll')].map((d) => d.scrollWidth - d.clientWidth));
    if (SHOTS) {
      await x.page.screenshot({ path: path.join(SHOTS, name + '-galaxy-research.png'), fullPage: true });
      await x.page.keyboard.press('2');
      await x.page.screenshot({ path: path.join(SHOTS, name + '-expansion.png'), fullPage: true });
    }
    await x.page.keyboard.press('2');
    const inner = await x.page.evaluate(() => [...document.querySelectorAll('.scroll')].map((d) => d.scrollWidth - d.clientWidth));
    check(inner.concat(tables).every((d) => d <= 0), name + ': no table scrolls sideways (' + inner.join(',') + ')');
    check(x.errors.length === 0, name + ': no page errors in the expansion' + (x.errors.length ? ': ' + x.errors.join(' | ') : ''));
    await x.ctx.close();

    const c = await open(browser, { viewport: { width: w, height: h }, init: seedLocal, arg: JSON.stringify(cosmos) });
    const over = [];
    for (const tab of ['intergalactic', 'ark', 'expansion', 'stats']) {
      await c.page.evaluate((id) => EE.ui.show(id), tab);
      await c.page.waitForTimeout(100);
      over.push(await c.page.evaluate(() => Math.max(document.documentElement.scrollWidth - window.innerWidth,
        ...[...document.querySelectorAll('.scroll')].map((d) => d.scrollWidth - d.clientWidth))));
      if (SHOTS) await c.page.screenshot({ path: path.join(SHOTS, name + '-' + tab + '-jumps.png'), fullPage: true });
    }
    check(over.every((d) => d <= 0), name + ' (' + w + ' px): the Intergalactic, Ark, Expansion and Stats tabs fit, tables too (' + over.join(',') + ')');
    const bar = await c.page.evaluate(() => {
      const tabs = [...document.querySelectorAll('.tabs .tab')].map((t) => t.getBoundingClientRect());
      return { n: tabs.length, scroll: document.querySelector('.tabs').scrollWidth - document.querySelector('.tabs').clientWidth,
        overlap: tabs.some((a, i) => i > 0 && Math.abs(tabs[i - 1].top - a.top) < 1 && tabs[i - 1].right > a.left + 0.5) };
    });
    check(bar.n === 7 && bar.scroll <= 0 && !bar.overlap, name + ': all ' + bar.n + ' tabs show, none overlapping');
    check(c.errors.length === 0, name + ': no page errors after the jumps' + (c.errors.length ? ': ' + c.errors.join(' | ') : ''));
    await c.ctx.close();
  }

  await browser.close();
  console.log(failures ? '\n' + failures + ' check(s) failed' : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
