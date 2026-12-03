// Unit tests for the DOM-free modules (data, format, state, engine, save) and the pacing bot.
// Run: node tools/test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const JS = path.join(__dirname, '..', 'js');
for (const f of ['namespace', 'config', 'data/resources', 'data/sol', 'data/research', 'data/tiers', 'data/stars', 'data/fleet',
  'format', 'state', 'engine', 'save']) {
  require(path.join(JS, f + '.js'));
}
const EE = globalThis.EE;
const F = EE.format;

function memoryStore() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

test('format: numbers below a million', () => {
  F.setNotation('named');
  assert.equal(F.num(0), '0');
  assert.equal(F.num(5), '5');
  assert.equal(F.num(1.5), '1.50');
  assert.equal(F.num(9.999), '9.99');   // floored: never shows more than you have
  assert.equal(F.num(0.3), '0.30');     // ...but 0.3 does not drift to 0.29
  assert.equal(F.num(12.345), '12.3');
  assert.equal(F.num(999.99), '999');
  assert.equal(F.num(0.05), '0.05');
  assert.equal(F.num(0.0004), '4.00e-4');
  assert.equal(F.num(-2.5), '-2.50');
  assert.equal(F.num(1000), '1,000');
  assert.equal(F.num(12345.9), '12,345');
  assert.equal(F.num(999999.9), '999,999');
  assert.equal(F.num(NaN), '?');
  assert.equal(F.num(Infinity), '∞');
});

test('format: named words, then scientific', () => {
  F.setNotation('named');
  assert.equal(F.num(1e6), '1.00 million');
  assert.equal(F.num(12345678), '12.35 million');
  assert.equal(F.num(3e8), '300.0 million');        // Earth-like planets around Sun-like stars
  assert.equal(F.num(999999999), '1.00 billion');   // rounding carries into the next word
  assert.equal(F.num(312.44e9), '312.4 billion');
  assert.equal(F.num(1.5e11), '150.0 billion');     // Milky Way star systems
  assert.equal(F.num(2e12), '2.00 trillion');       // galaxies in the observable universe
  assert.equal(F.num(4.5e15), '4.50 quadrillion');
  assert.equal(F.num(999.99e15), '1.00e18');        // past quadrillion it turns scientific
  assert.equal(F.num(2e23), '2.00e23');
  assert.equal(F.num(-3e9), '-3.00 billion');
});

test('format: scientific and engineering settings', () => {
  assert.equal(F.num(1.234e21, { notation: 'scientific' }), '1.23e21');
  assert.equal(F.num(9.999e20, { notation: 'scientific' }), '1.00e21');
  assert.equal(F.num(5e6, { notation: 'scientific' }), '5.00e6');
  assert.equal(F.num(4.21e22, { notation: 'engineering' }), '42.10e21');
  assert.equal(F.num(999.999e21, { notation: 'engineering' }), '1.00e24');
  assert.equal(F.num(12345, { notation: 'scientific' }), '12,345');  // grouping below a million in every notation
  F.setNotation('scientific');
  assert.equal(F.num(3e8), '3.00e8');
  F.setNotation('bogus');                                            // ignored
  assert.equal(F.getNotation(), 'scientific');
  F.setNotation('named');
  assert.equal(F.num(1.5e300), '1.50e300');
});

test('format: counts, rates, percentages, times, distances', () => {
  assert.equal(F.int(99.9), '99');
  assert.equal(F.int(0.6), '0');
  assert.equal(F.int(-0.5), '0');
  assert.equal(F.int(1234567), '1.23 million');
  assert.equal(F.rate(1), '+1/s');
  assert.equal(F.rate(0), '0/s');
  assert.equal(F.rate(0.05), '+0.05/s');
  assert.equal(F.percent(0), '0%');
  assert.equal(F.percent(0.5), '50.0%');
  assert.equal(F.percent(0.99999), '99.9%');        // never rounds up to 100%
  assert.equal(F.percent(0.012), '1.20%');
  assert.equal(F.percent(100 / 1.5e11), '6.67e-8%'); // 100 colonies in the Milky Way
  assert.equal(F.time(0), '0s');
  assert.equal(F.time(59.9), '59s');
  assert.equal(F.time(605), '10m 5s');
  assert.equal(F.time(3725), '1h 2m');
  assert.equal(F.time(90061), '1d 1h');
  assert.equal(F.time(400 * 86400), '1y 35d');
  assert.equal(F.ago(1000, 1500), 'just now');
  assert.equal(F.ago(0, 65000), '1m 5s ago');
  assert.equal(F.distance(4.37), '4.37 ly');         // Alpha Centauri
  assert.equal(F.distance(26000), '26 kly');         // Sun to the galactic center
  assert.equal(F.distance(2.537e6), '2.54 Mly');     // Andromeda
  assert.equal(F.distance(999.9e3), '1 Mly');
  assert.equal(F.distance(9.3e10), '93 Gly');        // observable universe, diameter
});

test('state: defaults, round trip, repair, versions', () => {
  const s = EE.state.create(1000);
  assert.equal(s.version, EE.state.VERSION);
  assert.equal(s.lastTick, 1000);
  assert.deepEqual(EE.state.normalize(JSON.parse(JSON.stringify(s))), s);

  const n = EE.state.normalize({ version: 1, resources: { materials: 50, energy: 'x' }, settings: { notation: 'nope', autosave: 7 }, bogus: 1 }, 5);
  assert.equal(n.resources.materials, 50);
  assert.equal(n.resources.energy, 0);
  assert.equal(n.settings.notation, 'named');
  assert.equal(n.settings.autosave, 10);
  assert.equal('bogus' in n, false);
  assert.equal(n.created, 5);
  assert.equal(EE.state.normalize({ version: 1, resources: { materials: -5 } }).resources.materials, 0);
  assert.equal(EE.state.normalize({ version: 1, log: [{ id: 1, t: 2, msg: 'ok' }, { msg: 3 }, 'x'] }).log.length, 1);

  assert.throws(() => EE.state.normalize(null), /not readable/);
  assert.throws(() => EE.state.normalize({}), /version/);
  assert.throws(() => EE.state.normalize({ version: 99 }), /newer version/);
});

test('state: the log keeps the newest entries', () => {
  const s = EE.state.create(0);
  for (let i = 0; i < 150; i++) EE.state.log(s, 'entry ' + i, i);
  assert.equal(s.log.length, EE.config.LOG_LIMIT);
  assert.equal(s.log[s.log.length - 1].msg, 'entry 149');
  assert.equal(s.logSeq, 150);
});

test('engine: ticks, bulk simulation, offline cap, mining', () => {
  const s = EE.state.create(0);
  EE.engine.tick(s, 1);
  assert.equal(s.resources.materials, 1);
  assert.equal(s.time.cycle, 1);

  const a = EE.state.create(0);
  const b = EE.state.create(0);
  for (let i = 0; i < 72000; i++) EE.engine.tick(a, 0.05);  // one hour in fixed steps
  EE.engine.advance(b, 3600);                                 // one hour in bulk
  assert.ok(Math.abs(a.resources.materials - b.resources.materials) < 1e-6);
  assert.ok(Math.abs(b.resources.materials - 3600) < 1e-6);
  assert.equal(EE.engine.advance(b, -5), 0);
  assert.equal(EE.engine.advance(b, NaN), 0);

  const c = EE.state.create(0);
  const r = EE.engine.catchUp(c, 20 * 3600 * 1000, EE.config.OFFLINE_CAP_SECONDS);
  assert.equal(r.capped, true);
  assert.equal(r.seconds, 12 * 3600);
  assert.equal(c.lastTick, 20 * 3600 * 1000);
  assert.ok(Math.abs(c.resources.materials - 12 * 3600) < 1e-6);
  assert.equal(c.stats.offlineSeconds, 12 * 3600);

  const d = EE.state.create(5000);
  assert.equal(EE.engine.catchUp(d, 1000, 100).seconds, 0);  // the clock moved backwards
  assert.equal(d.lastTick, 1000);
  assert.equal(EE.engine.mine(d), 1);
  assert.equal(d.stats.minePresses, 1);
  assert.equal(d.lifetime.materials, 1);
});

test('data: every reference points at something that exists', () => {
  const buildings = new Map(EE.data.sol.buildings.map((b) => [b.id, b]));
  const techs = new Map(EE.data.research.map((t) => [t.id, t]));
  assert.equal(buildings.size, EE.data.sol.buildings.length, 'building ids are unique');
  assert.equal(techs.size, EE.data.research.length, 'technology ids are unique');
  const resources = new Set(EE.data.resourceIds);
  for (const b of buildings.values()) {
    assert.ok(!b.requires || techs.has(b.requires), b.id + ' requires a real technology');
    assert.ok(!b.reveals || resources.has(b.reveals), b.id + ' reveals a real resource');
    for (const r of Object.keys(b.cost).concat(Object.keys(b.makes))) assert.ok(resources.has(r), b.id + ': ' + r);
    assert.ok(b.name && b.plural && b.where && b.about, b.id + ' has its texts');
  }
  for (const t of techs.values()) {
    for (const n of t.needs || []) assert.ok(techs.has(n), t.id + ' needs ' + n);
    for (const r of Object.keys(t.cost)) assert.ok(resources.has(r), t.id + ': ' + r);
    for (const e of t.effects) {
      const known = ['unlock', 'mult', 'mine', 'minePct', 'autoMine', 'flag', 'colony', 'hull', 'build', 'launch', 'queue', 'autoLaunch', 'autoBuild'];
      assert.ok(known.includes(e.type), t.id + ': ' + e.type);
      if (e.building) assert.ok(buildings.has(e.building), t.id + ' names ' + e.building);
      if (e.resource) assert.ok(resources.has(e.resource), t.id + ' names ' + e.resource);
    }
  }
  // Every technology can be reached, and anything that costs energy comes after Orbital Solar Power.
  const before = (id, path = []) => {
    const all = new Set();
    for (const n of techs.get(id).needs || []) {
      assert.ok(n !== id && !path.includes(n), 'no loop through ' + n);
      all.add(n);
      for (const m of before(n, path.concat(id))) all.add(m);
    }
    return all;
  };
  for (const t of techs.values()) {
    const all = before(t.id);
    if (t.cost.energy) assert.ok(t.id === 'orbital_solar' || all.has('orbital_solar'), t.id + ' costs energy before solar power');
  }
  assert.ok(before('ftl1').has('exotic_matter'));
  for (const t of techs.values()) {
    const fleetEffect = t.effects.some((e) => !['unlock', 'mult', 'mine', 'minePct', 'autoMine', 'flag'].includes(e.type));
    if (fleetEffect) assert.ok(before(t.id).has('ftl1'), t.id + ' changes colony ships, so it comes after FTL I');
  }

  // Colony sites: enough for the goal, nearest first, all within FTL I's reach, each with a real tier.
  const tiers = new Set(EE.data.tiers.map((t) => t.id));
  assert.equal(tiers.size, EE.data.tiers.length, 'tier ids are unique');
  const sites = EE.data.stars;
  const FL = EE.data.fleet;
  assert.ok(sites.length >= FL.goal, sites.length + ' sites for ' + FL.goal + ' colonies');
  assert.equal(new Set(sites.map((x) => x.name)).size, sites.length, 'site names are unique');
  sites.forEach((x, i) => {
    assert.ok(tiers.has(x.type), x.name + ': ' + x.type);
    assert.ok(x.ly > 4 && x.ly <= FL.reach, x.name + ' at ' + x.ly + ' ly');
    assert.ok(x.star && x.name, 'site ' + i + ' has its texts');
    if (i) assert.ok(x.ly >= sites[i - 1].ly, x.name + ' comes after ' + sites[i - 1].name);
  });
  assert.equal(sites[0].name, 'Proxima Centauri b');
  for (const r of Object.keys(FL.hull).concat(Object.keys(FL.colony))) assert.ok(resources.has(r), 'fleet: ' + r);
});

test('engine: costs grow per purchase, and Max buys exactly what is affordable', () => {
  const E = EE.engine;
  const drones = E.building('drones');
  const g = EE.data.sol.growth;
  assert.equal(E.costOf(drones, 0, 1).materials, 10);
  assert.ok(Math.abs(E.costOf(drones, 1, 1).materials - 10 * g) < 1e-9);
  const three = 10 + 10 * g + 10 * g * g;
  assert.ok(Math.abs(E.costOf(drones, 0, 3).materials - three) < 1e-9);
  assert.equal(E.maxAffordable(drones, 0, { materials: three }), 3);
  assert.equal(E.maxAffordable(drones, 0, { materials: three - 0.01 }), 2);
  assert.equal(E.maxAffordable(drones, 0, { materials: 9.99 }), 0);
  const huge = E.maxAffordable(drones, 40, { materials: 1e30 });
  assert.ok(huge > 0 && Number.isFinite(huge));
  assert.ok(E.canPay({ materials: 1e30 }, E.costOf(drones, 40, huge)));
  assert.ok(!E.canPay({ materials: 1e30 }, E.costOf(drones, 40, huge + 1)));

  const s = EE.state.create(0);
  s.resources.materials = 100;
  assert.deepEqual(E.plan(s, 'drones', '1'), { count: 1, cost: { materials: 10 }, ok: true });
  assert.equal(E.plan(s, 'drones', '10').ok, false);            // 10 drones cost about 203
  assert.equal(E.plan(s, 'drones', 'max').count, E.maxAffordable(drones, 0, s.resources));
  s.resources.materials = 5;
  assert.deepEqual(E.plan(s, 'drones', 'max'), { count: 1, cost: { materials: 10 }, ok: false });  // quotes one

  s.resources.materials = 100;
  const n = E.buy(s, 'drones', 'max', 0);
  assert.ok(n >= 5);
  assert.equal(s.buildings.drones, n);
  assert.equal(s.stats.built, n);
  assert.ok(s.resources.materials >= 0 && s.resources.materials < E.costOf(drones, n, 1).materials);
  assert.equal(s.seen.drones, true);
  assert.ok(/first drone swarm/.test(s.log[s.log.length - 1].msg));
  assert.equal(E.buy(s, 'drones', '10', 0), 0);                 // cannot afford ten more
  assert.equal(E.buy(s, 'solar', '1', 0), 0);                   // locked until Orbital Solar Power
  assert.equal(E.buy(s, 'nonsense', '1', 0), 0);

  s.resources.materials = 1000;
  assert.equal(s.unlocks.research, false);
  assert.equal(E.buy(s, 'institute', '1', 0), 1);
  assert.equal(s.unlocks.research, true, 'the first institute reveals research');
  assert.ok(E.production(s).research > 0);
});

test('engine: structures appear when nearly affordable and stay', () => {
  const E = EE.engine;
  const s = EE.state.create(0);
  const drones = E.building('drones');
  assert.equal(E.isVisible(s, drones), false);
  s.resources.materials = 5;                                    // half the price
  assert.equal(E.isVisible(s, drones), true);
  assert.equal(E.updateSeen(s), true);
  s.resources.materials = 0;
  assert.equal(E.isVisible(s, drones), true, 'seen once, shown for good');
  assert.equal(E.updateSeen(s), false);
  assert.equal(E.isVisible(s, E.building('solar')), false);
  s.techs.orbital_solar = true;
  assert.equal(E.isVisible(s, E.building('solar')), true, 'unlocked by research: shown at once');
});

test('engine: research effects, prerequisites and the FTL I flag', () => {
  const E = EE.engine;
  const s = EE.state.create(0);
  assert.equal(E.canResearch(s, 'drill_heads'), false);         // no research yet
  s.resources.research = 1e9;
  s.resources.energy = 1e9;
  s.resources.materials = 1e9;
  assert.equal(E.canResearch(s, 'lunar_return'), false, 'needs Orbital Solar Power first');
  assert.equal(E.rates(s).press, 1);
  assert.equal(E.research(s, 'drill_heads', 0), true);
  assert.equal(E.rates(s).press, 3, 'Composite Drill Heads triple each press');
  assert.equal(E.research(s, 'drill_heads', 0), false, 'only once');
  assert.equal(s.resources.research, 1e9 - 10);

  s.buildings.drones = 4;
  const base = E.production(s).materials;                       // Earth 1 + 4 × 0.5
  assert.equal(base, 3);
  E.research(s, 'swarm', 0);
  assert.equal(E.production(s).materials, 5, 'Swarm Robotics doubles drones');
  E.research(s, 'auto_mining', 0);
  assert.equal(E.rates(s).auto, 5 * 3, 'Autonomous Mining presses 5 times a second');
  assert.equal(E.production(s).materials, 5 + 15);
  E.research(s, 'orbital_solar', 0);
  E.research(s, 'plasma', 0);
  const r = E.rates(s);
  assert.ok(Math.abs(r.press - (3 + 0.05 * 5)) < 1e-9, 'Plasma Cutting adds 5% of the income before auto-mining');

  s.buildings.institute = 10;
  const research = E.production(s).research;
  E.research(s, 'open_data', 0);
  E.research(s, 'quantum', 0);
  assert.ok(Math.abs(E.production(s).research - research * 6) < 1e-9);

  for (const t of EE.data.research.slice(0, EE.data.research.findIndex((x) => x.id === 'ftl1'))) s.techs[t.id] = true;
  s.time.cycle = 1234;
  assert.equal(s.flags.ftl1, false);
  assert.equal(E.research(s, 'ftl1', 0), true);
  assert.equal(s.flags.ftl1, true);
  assert.equal(s.stats.ftl1At, 1234);
  assert.ok(/FTL I is complete/.test(s.log[s.log.length - 1].msg));
});

// A game just past FTL I with plenty of everything.
function atFtl1() {
  const s = EE.state.create(0);
  for (const t of EE.data.research.slice(0, EE.data.research.findIndex((x) => x.id === 'ftl1') + 1)) s.techs[t.id] = true;
  s.flags.ftl1 = true;
  for (const r of EE.data.resourceIds) s.resources[r] = 1e12;
  return s;
}

test('engine: colony ships are ordered, built, launched and found colonies', () => {
  const E = EE.engine;
  const FL = EE.data.fleet;
  const closed = EE.state.create(0);
  closed.resources.materials = closed.resources.energy = 1e12;
  assert.equal(E.fleetOpen(closed), false);
  assert.equal(E.orderShip(closed), false, 'no colony ships before FTL I');

  const s = atFtl1();
  const sol = E.production(s);
  assert.deepEqual(E.hullCost(s), FL.hull);
  assert.equal(E.orderShip(s), true);
  assert.equal(s.resources.materials, 1e12 - FL.hull.materials);
  assert.equal(s.fleet.queue, 1);
  assert.equal(E.orderBlock(s), 'full', 'the yard takes one order before research');
  assert.equal(E.orderShip(s), false);
  assert.ok(Math.abs(E.hullCost(s).materials - FL.hull.materials * FL.growth) < 1e-6, 'each ship costs more');
  assert.equal(E.canLaunch(s), false, 'nothing ready yet');

  E.tick(s, FL.buildSeconds - 1);
  assert.equal(s.fleet.ready, 0);
  assert.equal(s.fleet.progress, FL.buildSeconds - 1);
  E.tick(s, 1);
  assert.equal(s.fleet.ready, 1);
  assert.equal(s.fleet.queue, 0);
  assert.equal(s.stats.shipsBuilt, 1);

  const energy = s.resources.energy;
  const site = E.launch(s, 7);
  assert.equal(site.name, 'Proxima Centauri b');
  assert.equal(s.fleet.founded, 1);
  assert.equal(s.fleet.ready, 0);
  assert.ok(Math.abs(energy - s.resources.energy - FL.launchPerLy * site.ly) < 1e-3, 'launch energy grows with distance');
  assert.equal(s.stats.lyFlown, site.ly);
  assert.equal(s.log[s.log.length - 1].msg, 'Colony established: Proxima Centauri b, a twilight world 4.25 ly from Sol.');
  assert.equal(s.log[s.log.length - 1].t, 7);
  const now = E.production(s);
  const each = E.colonyOutput(E.mods(s));
  assert.equal(each.research, FL.colony.research * 2, 'Quantum Computing doubles colony research too');
  for (const r of ['energy', 'research']) assert.ok(Math.abs(now[r] - sol[r] - each[r]) < 1e-6, 'one colony adds its output: ' + r);
  // Plasma Cutting pays 5% of materials income per press and Autonomous Mining presses 5 times a second.
  assert.ok(Math.abs(now.materials - sol.materials - each.materials * 1.25) < 1e-6, 'colony materials feed the Mine');
  assert.equal(E.nextSite(s).name, EE.data.stars[1].name);
  assert.equal(E.launch(s), null, 'no ship left to launch');
});

test('engine: colony-ship research and automation', () => {
  const E = EE.engine;
  const FL = EE.data.fleet;
  const s = atFtl1();
  for (const id of ['modular_hulls', 'drydocks', 'fleet_logistics', 'thin_shell', 'seed_factories']) assert.equal(E.research(s, id, 0), true, id);
  const m = E.mods(s);
  assert.equal(E.hullCost(s, m).materials, FL.hull.materials * 0.5);
  assert.equal(E.buildTime(s, m), FL.buildSeconds * 0.5);
  assert.equal(m.queue, FL.queue + 4);
  assert.equal(E.launchCost(s, m).energy, FL.launchPerLy * EE.data.stars[0].ly * 0.5);
  assert.equal(E.colonyOutput(m).materials, FL.colony.materials * 2);
  for (let i = 0; i < 5; i++) assert.equal(E.orderShip(s), true);
  assert.equal(E.orderBlock(s, m), 'full');

  // Research that shortens building finishes a ship that is already past the new time.
  const t = atFtl1();
  E.orderShip(t);
  E.tick(t, 15);
  E.research(t, 'drydocks', 0);
  E.tick(t, 0.05);
  assert.equal(t.fleet.ready, 1, 'a 15 s old build finishes once ships take 10 s');

  // Automation runs inside the tick, also over long catch-up steps.
  const a = atFtl1();
  for (const id of ['drydocks', 'fleet_logistics', 'autonav', 'standing_orders']) E.research(a, id, 0);
  a.fleet.autoBuild = false;
  E.tick(a, 1);
  assert.equal(a.fleet.queue, 0, 'switched off: no orders');
  a.fleet.autoBuild = true;
  E.tick(a, 0.05);
  assert.equal(a.fleet.queue, 5, 'switched on: the queue fills');
  E.advance(a, 3600, 50);
  assert.equal(a.fleet.founded, FL.goal, 'automation founds every colony');
  assert.equal(a.flags.selfSustaining, true);
  assert.ok(a.stats.colony100At > 0);
  assert.equal(a.fleet.queue + a.fleet.ready, 0, 'no ship is left over');
  assert.equal(a.stats.shipsBuilt, FL.goal);
  assert.equal(a.log[a.log.length - 1].msg, FL.milestoneLog);
  assert.equal(E.fleetOpen(a), false, 'the fleet stands down');
  assert.equal(E.orderShip(a), false);
  const after = E.production(a).research;
  assert.ok(after >= FL.goal * FL.colony.research, 'the colonies keep producing');
});

test('engine: the yard never builds more ships than colonies remain', () => {
  const E = EE.engine;
  const s = atFtl1();
  s.fleet.founded = EE.data.fleet.goal - 2;
  s.fleet.ready = 1;
  assert.equal(E.orderShip(s), true);
  assert.equal(E.orderBlock(s), 'enough');
  E.tick(s, EE.data.fleet.buildSeconds);
  assert.equal(s.fleet.ready, 2);
  assert.ok(E.launch(s, 0));
  assert.equal(s.flags.selfSustaining, false);
  assert.ok(E.launch(s, 0));
  assert.equal(s.fleet.founded, EE.data.fleet.goal);
  assert.equal(s.flags.selfSustaining, true);
  assert.equal(E.nextSite(s), null);
});

test('engine: Max all spends greedily and never overspends', () => {
  const E = EE.engine;
  const s = EE.state.create(0);
  s.techs.orbital_solar = true;
  s.techs.lunar_return = true;
  s.resources.materials = 50000;
  s.resources.energy = 3000;
  const n = E.buyAll(s, 0);
  assert.ok(n > 20);
  assert.equal(s.stats.built, n);
  for (const r of EE.data.resourceIds) assert.ok(s.resources[r] >= 0);
  for (const def of EE.data.sol.buildings) {
    if (!E.isVisible(s, def)) continue;
    assert.equal(E.canPay(s.resources, E.costOf(def, s.buildings[def.id] || 0, 1)), false, def.id + ' is still affordable');
  }
  assert.equal(E.buyAll(s, 0), 0);
});

test('state: version 2 saves upgrade, and fleet data is repaired', () => {
  const v2 = {
    version: 2, created: 5, lastTick: 10, resources: { materials: 50, energy: 7, research: 3 },
    buildings: { drones: 4 }, techs: { drill_heads: true }, flags: { ftl1: true }, stats: { ftl1At: 1300 },
  };
  const s = EE.state.normalize(JSON.parse(JSON.stringify(v2)), 99);
  assert.equal(s.version, EE.state.VERSION);
  assert.deepEqual(s.fleet, EE.state.create(0).fleet);
  assert.equal(s.flags.ftl1, true);
  assert.equal(s.flags.selfSustaining, false);
  assert.equal(s.stats.ftl1At, 1300);
  assert.equal(s.stats.shipsBuilt, 0);

  const goal = EE.data.fleet.goal;
  const fix = (fleet) => EE.state.normalize(Object.assign(EE.state.create(0), { fleet }), 0).fleet;
  assert.deepEqual(fix({ founded: 150, ready: 3, queue: 2, progress: 5 }), { founded: goal, ready: 0, queue: 0, progress: 0, autoLaunch: true, autoBuild: true });
  assert.deepEqual(fix({ founded: 97, ready: 2, queue: 4, progress: 3 }), { founded: 97, ready: 2, queue: 1, progress: 3, autoLaunch: true, autoBuild: true });
  assert.deepEqual(fix({ founded: -4, ready: 1.5, queue: 'x', progress: 8, autoLaunch: false }),
    { founded: 0, ready: 0, queue: 0, progress: 0, autoLaunch: false, autoBuild: true });
  const done = EE.state.normalize(Object.assign(EE.state.create(0), { fleet: { founded: goal } }), 0);
  assert.equal(done.flags.selfSustaining, true);
  assert.equal(done.flags.ftl1, true);
});

test('state: version 1 saves upgrade, and bad structure data is dropped', () => {
  const v1 = {
    version: 1, created: 5, lastTick: 10, resources: { materials: 50, energy: 0, research: 0 },
    settings: { notation: 'scientific', autosave: 30 }, ui: { tab: 'earth' },
  };
  const s = EE.state.normalize(JSON.parse(JSON.stringify(v1)), 99);
  assert.equal(s.version, EE.state.VERSION);
  assert.equal(s.ui.tab, 'sol');
  assert.equal(s.resources.materials, 50);
  assert.deepEqual(s.buildings, {});
  assert.equal(s.settings.buy, '1');
  assert.equal(s.settings.notation, 'scientific');
  assert.equal(s.flags.ftl1, false);

  const bad = EE.state.create(0);
  bad.buildings = { drones: 3, institute: 2.5, solar: -1, lunar: 'x', ghost: 4 };
  bad.techs = { drill_heads: true, swarm: 1, ghost: true };
  bad.seen = { drones: true, ghost: true };
  bad.settings.buy = '100';
  const t = EE.state.normalize(JSON.parse(JSON.stringify(bad)), 0);
  assert.deepEqual(t.buildings, { drones: 3 });
  assert.deepEqual(t.techs, { drill_heads: true });
  assert.deepEqual(t.seen, { drones: true });
  assert.equal(t.settings.buy, '1');
});

test('sim: FTL I takes 10 to 30 minutes of active play, 100 colonies about an hour', () => {
  const sim = require('./sim.js');
  const active = sim.run({ cps: 4, every: 1, hours: 2 });
  assert.ok(active.ftl1At >= 600 && active.ftl1At <= 1800, 'active FTL I: ' + active.ftl1At + ' s');
  assert.ok(active.colony100At >= 45 * 60 && active.colony100At <= 75 * 60, 'active 100 colonies: ' + active.colony100At + ' s');
  assert.equal(active.colonyAt.length, EE.data.fleet.goal);
  const idle = sim.run({ cps: 0, every: 300, hours: 3 });
  assert.ok(idle.ftl1At > active.ftl1At && idle.ftl1At <= 3600, 'idle FTL I: ' + idle.ftl1At + ' s');
  assert.ok(idle.colony100At > active.colony100At && idle.colony100At <= 2 * 3600, 'idle 100 colonies: ' + idle.colony100At + ' s');
});

test('save: export strings round trip, including non-ASCII text', () => {
  const s = EE.state.create(1234);
  s.resources.materials = 98765.4321;
  EE.state.log(s, 'Colony established: Tau Ceti e → “Second Earth” ✓', 1300);
  const text = EE.save.encode(s);
  assert.ok(text.startsWith(EE.config.EXPORT_PREFIX));
  assert.deepEqual(EE.save.decode(text), s);
  assert.deepEqual(EE.save.decode('  ' + text.slice(0, 20) + '\n' + text.slice(20) + ' \n'), s);  // pasted line breaks
  assert.deepEqual(EE.save.decode(JSON.stringify(s)), s);  // raw JSON works too
  assert.throws(() => EE.save.decode('hello'), /not an Exodus Engine save/);
  assert.throws(() => EE.save.decode(EE.config.EXPORT_PREFIX + 'AAAA'), /not an Exodus Engine save/);
  assert.throws(() => EE.save.decode('   '), /Paste/);
  assert.throws(() => EE.save.decode(EE.config.EXPORT_PREFIX + EE.save.toBase64('{"version":7}')), /newer version/);
});

test('save: local storage, backups, damage, no storage', () => {
  const store = memoryStore();
  EE.save.useStore(store);
  const s = EE.state.create(0);
  s.resources.materials = 42;
  assert.equal(EE.save.writeLocal(s, 777), true);
  assert.equal(s.lastSave, 777);
  assert.equal(EE.save.readLocal().state.resources.materials, 42);

  assert.equal(EE.save.hasBackup(), false);
  assert.throws(() => EE.save.readBackup(), /no backup/);
  assert.equal(EE.save.backupLocal(), true);
  assert.equal(EE.save.readBackup().resources.materials, 42);

  store.setItem(EE.config.SAVE_KEY, '{broken');
  const bad = EE.save.readLocal();
  assert.equal(bad.state, null);
  assert.match(bad.error, /backup/);
  assert.equal(store.getItem(EE.config.BACKUP_KEY), '{broken');  // damaged data is kept, not lost

  const full = memoryStore();
  full.setItem = () => { throw new Error('QuotaExceededError'); };
  EE.save.useStore(full);
  const t = EE.state.create(0);
  assert.equal(EE.save.writeLocal(t, 999), false);
  assert.equal(t.lastSave, 0);  // a failed save is not reported as saved

  EE.save.useStore(null);
  assert.equal(EE.save.available(), false);
  assert.equal(EE.save.writeLocal(t), false);
  assert.deepEqual(EE.save.readLocal(), { state: null, error: null });
});
